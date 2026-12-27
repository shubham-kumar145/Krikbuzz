import { existsSync } from 'node:fs';
import path from 'node:path';
import compression from 'compression';
import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import { z } from 'zod';
import { answer, askStats, REFUSE } from './ai/ask.ts';
import { commentaryStats } from './ai/commentary.ts';
import { buildFacts } from './ai/facts.ts';
import { llmStatus } from './ai/llm.ts';
import { modStats } from './ai/moderate.ts';
import * as auth from './auth.ts';
import { busMode, publish } from './bus.ts';
import { listChat, postChat } from './chat.ts';
import { config, PROD, ROOT } from './config.ts';
import { balls, matches, matchInfo, pingDb, summaries, type MatchDoc } from './db.ts';
import { HttpError, parse } from './http.ts';
import * as hub from './hub.ts';
import { limitIp } from './limits.ts';
import * as pred from './predictions.ts';
import * as push from './push.ts';
import * as league from './season.ts';
import * as fanVotes from './votes.ts';
import { ALWAYS, hasTeam, PLAYERS, squad, TEAMS } from '../../shared/teams.ts';

const MIN = 60_000;
export function makeApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.disable('x-powered-by');
  // In production, everything must use HTTPS. The host stays the same, so this can't send people to another site.
  if (PROD)
    app.use((req, res, next) =>
      req.secure || req.path === '/api/health' || req.hostname === 'localhost'
        ? next()
        : req.method === 'GET' || req.method === 'HEAD'
          ? res.redirect(308, `https://${req.hostname}${req.originalUrl}`)
          : res.status(403).json({ error: 'Use HTTPS', code: 'HTTPS' }),
    );
  const GSI = 'https://accounts.google.com'; // Google sign-in button and pop-up
  app.use(
    helmet({
      contentSecurityPolicy: {
        directives: {
          defaultSrc: ["'self'"],
          scriptSrc: ["'self'", GSI],
          styleSrc: ["'self'", "'unsafe-inline'", GSI],
          frameSrc: [GSI],
          imgSrc: ["'self'", 'data:', 'blob:'],
          fontSrc: ["'self'"],
          connectSrc: ["'self'", 'ws:', 'wss:', GSI],
          workerSrc: ["'self'"],
          objectSrc: ["'none'"],
          baseUri: ["'self'"],
          formAction: ["'self'"],
          frameAncestors: ["'none'"],
          upgradeInsecureRequests: PROD ? [] : null,
        },
      },
      strictTransportSecurity: PROD ? { maxAge: 31_536_000, includeSubDomains: true } : false,
      referrerPolicy: { policy: 'strict-origin-when-cross-origin' },
      crossOriginEmbedderPolicy: false,
      crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' }, // the Google sign-in pop-up needs this
    }),
  );
  app.use((_q, res, next) => {
    res.setHeader('Permissions-Policy', 'camera=(), geolocation=(), payment=(), microphone=(self)');
    next();
  });
  app.use(compression());
  app.use(express.json({ limit: '16kb' }));

  const api = express.Router();
  api.use((_q, res, next) => {
    res.setHeader('Cache-Control', 'no-store');
    next();
  });
  api.get('/health', (_q, res) => {
    res.json({ status: 'ok' });
  });
  api.get('/config', (_q, res) => {
    res.json({
      contactEmail: config.contactEmail,
      googleClientId: config.googleClientId || null,
      pushKey: push.pushKey(),
      seasonsReady: league.seasonsReady(),
      seasons: league.SEASONS,
    });
  });

  // ---- Accounts ----
  api.post('/auth/signup', limitIp('signup', 100, 10 * MIN), async (q, res) => {
    res.status(201).json(await auth.signup(q.body));
  });
  api.post('/auth/login', limitIp('login', 200, 10 * MIN), async (q, res) => {
    res.json(await auth.login(q.body, q.ip));
  });
  api.post('/auth/google', limitIp('google', 100, 10 * MIN), async (q, res) => {
    res.json(await auth.google(q.body));
  });
  api.get('/me', auth.needUser, (q, res) => {
    res.json({ user: auth.publicUser(q.user!) });
  });
  api.patch('/me', auth.needUser, async (q, res) => {
    res.json({ user: await auth.rename(q.user!, q.body) });
  });
  api.get('/me/stats', auth.needUser, async (q, res) => {
    res.json(await auth.myStats(q.user!));
  });
  api.get('/me/export', auth.needUser, async (q, res) => {
    res.json(await auth.exportData(q.user!));
  });
  api.post('/me/logout-everywhere', auth.needUser, async (q, res) => {
    await auth.logoutEverywhere(q.user!);
    res.json({ ok: true });
  });
  api.delete('/me', auth.needUser, async (q, res) => {
    await auth.deleteAccount(q.user!, q.body?.password);
    res.json({ ok: true });
  });

  // ---- Matches ----
  const match = async (q: Request): Promise<MatchDoc> => {
    const m = await matches.findOne({ _id: String(q.params.id) }, { projection: { card: 0 } });
    if (!m) throw new HttpError(404, 'This match does not exist.', 'NOT_FOUND');
    return m;
  };
  // Only the matches being played: small, so score lists can ask every few seconds.
  api.get('/matches/live', async (_q, res) => {
    const list = await matches.find({ status: 'live' }, { projection: { card: 0 } }).toArray();
    res.setHeader('Cache-Control', 'no-store').json({ matches: list.map(matchInfo) });
  });
  api.get('/matches', async (_q, res) => {
    const list = await matches
      .find({}, { projection: { card: 0 } })
      .sort({ startsAt: 1 })
      .toArray();
    const rank = { live: 0, upcoming: 1, completed: 2 };
    const al = (id: string) => ALWAYS.findIndex((x) => x.id === id);
    list.sort((a, b) =>
      al(a.id) >= 0 || al(b.id) >= 0
        ? (al(a.id) < 0 ? 99 : al(a.id)) - (al(b.id) < 0 ? 99 : al(b.id))
        : rank[a.status] - rank[b.status] ||
          (a.status === 'completed' ? b.startsAt - a.startsAt : a.startsAt - b.startsAt),
    );
    res.json({ matches: list.map(matchInfo) });
  });
  api.get('/matches/:id', async (q, res) => {
    const m = await match(q);
    res.json({
      match: matchInfo(m),
      summaries: await summaries
        .find({ matchId: m.id, loop: m.loop }, { projection: { _id: 0 } })
        .sort({ innings: 1 })
        .toArray(),
      fans: hub.fansOf(m.id),
    });
  });
  api.get('/matches/:id/balls', async (q, res) => {
    const m = await match(q);
    const { since } = parse(z.object({ since: z.coerce.number().int().min(0).default(0) }), q.query);
    res.json({
      balls: await balls
        .find({ matchId: m.id, seq: { $gt: since } }, { projection: { _id: 0 } })
        .sort({ seq: 1 })
        .toArray(),
    });
  });
  api.post('/matches/:id/simulate', auth.needAdmin, async (q, res) => {
    const m = await match(q);
    const c = parse(
      z.discriminatedUnion('action', [
        z.object({ action: z.literal('ball') }),
        z.object({ action: z.literal('start') }),
        z.object({ action: z.literal('pause') }),
        z.object({ action: z.literal('speed'), value: z.coerce.number().min(600).max(3000) }),
        z.object({ action: z.literal('force'), value: z.enum(['wicket', 'six', 'four', 'dot', 'wide']) }),
      ]),
      { action: 'ball', ...q.body },
    );
    if (m.status !== 'live') throw new HttpError(409, 'This match is not live.', 'NOT_LIVE');
    publish('command', { matchId: m.id, ...c });
    res.json({ ok: true, matchId: m.id, ...c });
  });

  api.get('/matches/:id/preview', async (q, res) => {
    res.json({ preview: await league.preview(await match(q)) });
  });
  api.get('/records', async (_q, res) => {
    res.json({ records: await league.records() });
  });

  // ---- Fan votes ----
  api.get('/matches/:id/votes', auth.maybeUser, async (q, res) => {
    const m = await match(q),
      device = typeof q.query.device === 'string' ? q.query.device : undefined;
    res.json({ counts: await fanVotes.counts(m), mine: await fanVotes.mine(m, q.user, device) });
  });
  api.post('/matches/:id/votes', auth.maybeUser, limitIp('vote', 40, 10 * MIN), async (q, res) => {
    res.status(201).json({ vote: await fanVotes.vote(await match(q), q.user, q.body) });
  });

  // ---- Predictions ----
  api.post('/matches/:id/predictions', auth.needUser, async (q, res) => {
    res.status(201).json({ prediction: await pred.predict(await match(q), q.user!, q.body) });
  });
  api.get('/matches/:id/predictions/mine', auth.needUser, async (q, res) => {
    const m = await match(q);
    res.json({ predictions: await pred.mine(m.id, m.loop, q.user!._id) });
  });
  api.get('/matches/:id/predictions/shares', async (q, res) => {
    const m = await match(q);
    const { innings, over } = parse(
      z.object({ innings: z.coerce.number().int(), over: z.coerce.number().int() }),
      q.query,
    );
    res.json({ shares: await pred.shares(m.id, m.loop, innings, over) });
  });
  api.get('/matches/:id/leaderboard', auth.maybeUser, async (q, res) => {
    const m = await match(q);
    const code = typeof q.query.league === 'string' ? q.query.league : '';
    res.json({
      leaderboard: code
        ? await pred.leagueBoard(m.id, q.user, code)
        : await pred.leaderboard(m.id, q.query.scope === 'match' ? { loop: m.loop } : {}),
    });
  });
  api.get('/leagues', auth.needUser, async (q, res) => {
    res.json({ leagues: await pred.myLeagues(q.user!) });
  });
  api.post('/leagues', auth.needUser, async (q, res) => {
    res.status(201).json({ league: await pred.createLeague(q.user!, q.body) });
  });
  api.post('/leagues/join', auth.needUser, limitIp('join', 20, 10 * MIN), async (q, res) => {
    res.json({ league: await pred.joinLeague(q.user!, q.body) });
  });

  // ---- Chat ----
  api.get('/matches/:id/chat', async (q, res) => {
    res.json({ messages: await listChat(await match(q)) });
  });
  api.post('/matches/:id/chat', auth.needUser, async (q, res) => {
    res.status(201).json({ message: await postChat(await match(q), q.user!, q.body) });
  });

  // ---- Ask the match ----
  const saved = new Map<string, unknown>(); // the same question about the same ball needs only one AI call
  api.post('/matches/:id/ask', auth.maybeUser, limitIp('ask', 20, MIN), async (q, res) => {
    const m = await match(q);
    const { question } = parse(
      z.object({ question: z.string().trim().min(2, 'Write a question first').max(300) }),
      q.body,
    );
    if (!m.lastSeq || m.status === 'upcoming')
      return void res.json({
        answer: 'This match has not started yet, so there is no data to answer from.',
        refused: true,
        by: 'code',
        proof: [],
      });
    const key = `${m.id}:${m.lastSeq}:${question.toLowerCase()}`;
    if (saved.has(key)) return void res.json(saved.get(key));
    const list = await balls
      .find({ matchId: m.id, loop: m.loop }, { projection: { _id: 0 } })
      .sort({ seq: 1 })
      .toArray();
    if (!list.length) return void res.json({ answer: REFUSE, refused: true, by: 'code', proof: [] });
    const out = await answer(question, matchInfo(m), buildFacts(m, list));
    if (saved.size > 500) saved.clear();
    saved.set(key, out);
    res.json(out);
  });

  // ---- League ----
  api.get('/seasons/:season', async (q, res) => {
    if (!league.SEASONS.includes(String(q.params.season)))
      throw new HttpError(404, 'This season does not exist.', 'NOT_FOUND');
    res.json(await league.season(String(q.params.season)));
  });
  api.get('/teams', (_q, res) => {
    res.json({ teams: TEAMS });
  });
  api.get('/teams/:id', async (q, res) => {
    const id = String(q.params.id);
    if (!hasTeam(id)) throw new HttpError(404, 'This team does not exist.', 'NOT_FOUND');
    const list = await matches
      .find({ teams: id, season: { $ne: null } }, { projection: { card: 0 } })
      .sort({ startsAt: 1 })
      .toArray();
    const seasons = await Promise.all(league.SEASONS.map(league.season));
    res.json({
      team: TEAMS.find((t) => t.id === id),
      players: squad(id),
      titles: seasons.filter((s) => s.champion === id).map((s) => s.season),
      seasons: seasons.map((s) => ({
        season: s.season,
        place: s.table.findIndex((r) => r.team === id) + 1,
        row: s.table.find((r) => r.team === id),
      })),
      next: list
        .filter((m) => m.status !== 'completed')
        .slice(0, 5)
        .map(matchInfo),
      recent: list
        .filter((m) => m.status === 'completed')
        .slice(-6)
        .reverse()
        .map(matchInfo),
    });
  });
  api.get('/players/:id', async (q, res) => {
    if (!PLAYERS.some((p) => p.id === q.params.id))
      throw new HttpError(404, 'This player does not exist.', 'NOT_FOUND');
    res.json(await league.playerPage(String(q.params.id)));
  });

  // ---- Alerts and status ----
  api.post('/push/subscribe', auth.needUser, async (q, res) => {
    await push.subscribe(q.user!, q.body);
    res.status(201).json({ ok: true });
  });
  api.post('/push/unsubscribe', auth.needUser, async (q, res) => {
    await push.unsubscribe(q.user!, q.body);
    res.json({ ok: true });
  });
  api.get('/status', async (_q, res) => {
    const d = [...hub.delays].sort((a, b) => a - b),
      at = (p: number) => d[Math.min(d.length - 1, Math.floor(d.length * p))] ?? 0;
    const t = performance.now();
    let db = true;
    try {
      await pingDb();
    } catch {
      db = false;
    }
    res.json({
      upSeconds: Math.round(process.uptime()),
      servers: Math.max(1, hub.instances()),
      bus: busMode(),
      database: { ok: db, ms: Math.round(performance.now() - t) },
      fans: hub.fansOf('demo'),
      delayMs: { typical: at(0.5), slowest5percent: at(0.95), balls: d.length },
      hub: hub.stats,
      ai: { providers: llmStatus(), commentary: commentaryStats, ask: askStats, chat: modStats },
    });
  });
  api.use((_q, _r, next) => next(new HttpError(404, 'This address does not exist.', 'NOT_FOUND')));
  app.use('/api', api);

  // ---- The website ----
  const dist = path.join(ROOT, 'web/dist');
  if (existsSync(dist)) {
    app.use(
      express.static(dist, {
        index: false,
        setHeaders: (res, f) => {
          res.setHeader(
            'Cache-Control',
            f.includes(`${path.sep}assets${path.sep}`) ? 'public, max-age=31536000, immutable' : 'no-cache',
          );
        },
      }),
    );
    app.get('/{*any}', (q, res, next) =>
      path.extname(q.path)
        ? next(new HttpError(404, 'Not found', 'NOT_FOUND'))
        : res.setHeader('Cache-Control', 'no-cache').sendFile(path.join(dist, 'index.html')),
    );
  }
  app.use((e: any, _q: Request, res: Response, _n: NextFunction) => {
    if (res.headersSent) return;
    const status = e instanceof HttpError ? e.status : e?.status >= 400 && e?.status < 500 ? e.status : 500;
    if (status === 500) console.error('[error]', e); // the details stay in our log and are never sent to the user
    res.status(status).json({
      error:
        status === 500
          ? 'Something went wrong on our side. Please try again.'
          : e instanceof HttpError
            ? e.message
            : 'The request is not valid.',
      code: e instanceof HttpError ? e.code : status === 500 ? 'SERVER' : 'BAD_INPUT',
    });
  });
  return app;
}
