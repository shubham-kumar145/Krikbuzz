// The Krik Super League: one finished season, and one season that is going on now.
import { listen } from './bus.ts';
import { balls, freeLock, matches, matchInfo, meta, summaries, takeLock, type MatchDoc } from './db.ts';
import { makeSummary } from './ai/summary.ts';
import { playMatch } from './engine.ts';
import { Runner, scoresOf } from './runner.ts';
import { config } from './config.ts';
import { MAX_BALLS, overs, resultOf, runRate, starOf, strikeRate } from '../../shared/scoring.ts';
import { LEAGUE, player, team, TEAMS, ALWAYS } from '../../shared/teams.ts';
import { seeded } from '../../shared/rng.ts';
import { MAIN, type Records } from '../../shared/insights.ts';

const DAY = 86_400_000;
export const SEASONS = ['2025', '2026'];
export const CURRENT = SEASONS.at(-1)!;
const startOfDay = (t: number) => Math.floor(t / DAY) * DAY;
const evening = (day: number) => day + 14 * 3_600_000; // 14:00 UTC = 7:30 pm in India

/** Every team plays every other team twice: 14 rounds of 4 matches. */
function schedule(): [string, string][] {
  const ids = TEAMS.map((t) => t.id),
    out: [string, string][] = [];
  for (let r = 0; r < 14; r++)
    for (let i = 0; i < 4; i++) {
      const at = (k: number) => (k === 7 ? ids[7] : ids[(k + r) % 7]);
      const a = at(i),
        b = at(7 - i);
      out.push(r < 7 === ((r + i) % 2 === 0) ? [a, b] : [b, a]);
    }
  return out;
}
const PLAYOFFS: { stage: string; slots: [string, string] }[] = [
  { stage: 'Qualifier 1', slots: ['1st in table', '2nd in table'] },
  { stage: 'Eliminator', slots: ['3rd in table', '4th in table'] },
  { stage: 'Qualifier 2', slots: ['Loser of Qualifier 1', 'Winner of Eliminator'] },
  { stage: 'Final', slots: ['Winner of Qualifier 1', 'Winner of Qualifier 2'] },
];
function blank(
  o: Partial<MatchDoc> & Pick<MatchDoc, 'id' | 'order' | 'stage' | 'startsAt' | 'teams' | 'venue' | 'season'>,
): MatchDoc {
  return {
    _id: o.id,
    status: 'upcoming',
    title: titleOf(o.teams),
    batFirst: null,
    scores: [],
    result: null,
    winner: null,
    star: null,
    loop: 1,
    loopStartSeq: 1,
    lastSeq: 0,
    now: { innings: 1, over: 0 },
    interval: config.ballMs,
    paused: false,
    ...o,
  };
}
const titleOf = (t: MatchDoc['teams']) => t.map((x) => (x ? team(x).name : 'To be decided')).join(' vs ');
const venueOf = (id: string) => `${team(id).ground}, ${team(id).city}`;

function fixtures(season: string, firstDay: number): MatchDoc[] {
  const league = schedule().map(([a, b], i) =>
    blank({
      id: `ksl${season}-m${String(i + 1).padStart(2, '0')}`,
      order: i + 1,
      season,
      stage: `Match ${i + 1}`,
      startsAt: evening(firstDay + i * DAY),
      teams: [a, b],
      venue: venueOf(a),
    }),
  );
  const last = PLAYOFFS.map((p, i) =>
    blank({
      id: `ksl${season}-p${i + 1}`,
      order: 57 + i,
      season,
      stage: p.stage,
      startsAt: evening(firstDay + (57 + i) * DAY),
      teams: [null, null],
      slots: p.slots,
      venue: venueOf('rnh'),
    }),
  );
  return [...league, ...last];
}

export async function ensureDemo() {
  for (const [i, a] of ALWAYS.entries()) {
    const demo = blank({
      id: a.id,
      order: -ALWAYS.length + i,
      season: null,
      stage: 'Always live',
      startsAt: Date.now(),
      teams: a.teams,
      venue: venueOf(a.teams[0]),
      status: 'live',
      batFirst: a.teams[0],
    });
    // The main match is faster (a ball every 1.8 s), so a ball always comes within 3 s, even after a wicket.
    const interval = a.id === MAIN.id ? Math.min(config.ballMs, MAIN.ballMs) : config.ballMs;
    await matches.updateOne({ _id: a.id }, { $setOnInsert: { ...demo, interval } }, { upsert: true });
    await matches.updateOne({ _id: a.id }, { $set: { paused: false, interval } });
  }
}

// ---- Points table and stats, always worked out from the saved scorecards ----
export interface TableRow {
  team: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
  form: string[];
}
export function tableOf(list: MatchDoc[]): TableRow[] {
  const t = new Map(
    TEAMS.map((x) => [
      x.id,
      {
        team: x.id,
        played: 0,
        won: 0,
        lost: 0,
        tied: 0,
        points: 0,
        nrr: 0,
        form: [] as string[],
        rf: 0,
        bf: 0,
        ra: 0,
        ba: 0,
      },
    ]),
  );
  for (const m of list) {
    if (!m.card || !m.stage.startsWith('Match')) continue;
    for (const i of m.card.innings) {
      const faced = i.wickets === 10 ? MAX_BALLS : i.legal; // all out counts as the full 20 overs
      const a = t.get(i.batting)!,
        b = t.get(i.bowling)!;
      a.rf += i.runs;
      a.bf += faced;
      b.ra += i.runs;
      b.ba += faced;
    }
    for (const id of m.teams as string[]) {
      const r = t.get(id)!;
      r.played++;
      if (m.winner === id) {
        r.won++;
        r.points += 2;
        r.form.push('W');
      } else if (m.winner) {
        r.lost++;
        r.form.push('L');
      } else {
        r.tied++;
        r.points++;
        r.form.push('T');
      }
    }
  }
  return [...t.values()]
    .map(({ rf, bf, ra, ba, ...r }) => ({
      ...r,
      form: r.form.slice(-5),
      nrr: Math.round((runRate(rf, bf) - runRate(ra, ba)) * 1000) / 1000,
    }))
    .sort((a, b) => b.points - a.points || b.won - a.won || b.nrr - a.nrr);
}
export function statsOf(list: MatchDoc[]) {
  const bat = new Map<string, any>(),
    bowl = new Map<string, any>();
  const totals: { team: string; against: string; runs: number; wickets: number; overs: string; match: string }[] = [];
  let runs = 0,
    wickets = 0,
    fours = 0,
    sixes = 0;
  const best: { id: string; runs: number; balls: number; out: boolean; match: string }[] = [],
    figures: { id: string; wickets: number; runs: number; overs: string; match: string }[] = [];
  for (const m of list)
    for (const i of m.card?.innings ?? []) {
      runs += i.runs;
      wickets += i.wickets;
      totals.push({
        team: i.batting,
        against: i.bowling,
        runs: i.runs,
        wickets: i.wickets,
        overs: overs(i.legal),
        match: m.id,
      });
      for (const b of i.batters) {
        const p = bat.get(b.id) ?? {
          id: b.id,
          innings: 0,
          runs: 0,
          balls: 0,
          outs: 0,
          fours: 0,
          sixes: 0,
          high: 0,
          highOut: true,
          fifties: 0,
          hundreds: 0,
        };
        p.innings++;
        p.runs += b.runs;
        p.balls += b.balls;
        p.outs += b.how ? 1 : 0;
        p.fours += b.fours;
        p.sixes += b.sixes;
        if (b.runs > p.high || (b.runs === p.high && !b.how)) {
          p.high = b.runs;
          p.highOut = !!b.how;
        }
        if (b.runs >= 100) p.hundreds++;
        else if (b.runs >= 50) p.fifties++;
        fours += b.fours;
        sixes += b.sixes;
        bat.set(b.id, p);
        best.push({ id: b.id, runs: b.runs, balls: b.balls, out: !!b.how, match: m.id });
      }
      for (const b of i.bowlers) {
        const p = bowl.get(b.id) ?? {
          id: b.id,
          innings: 0,
          legal: 0,
          runs: 0,
          wickets: 0,
          dots: 0,
          bestW: 0,
          bestR: 999,
          fours: 0,
          fives: 0,
        };
        p.innings++;
        p.legal += b.legal;
        p.runs += b.runs;
        p.wickets += b.wickets;
        p.dots += b.dots;
        if (b.wickets > p.bestW || (b.wickets === p.bestW && b.runs < p.bestR)) {
          p.bestW = b.wickets;
          p.bestR = b.runs;
        }
        if (b.wickets >= 4) p.fours++;
        if (b.wickets >= 5) p.fives++;
        bowl.set(b.id, p);
        figures.push({ id: b.id, wickets: b.wickets, runs: b.runs, overs: overs(b.legal), match: m.id });
      }
    }
  const r2 = (x: number) => Math.round(x * 100) / 100;
  const batting = [...bat.values()]
    .map((p) => ({ ...p, average: p.outs ? r2(p.runs / p.outs) : null, strikeRate: r2(strikeRate(p.runs, p.balls)) }))
    .sort((a, b) => b.runs - a.runs || b.strikeRate - a.strikeRate);
  const bowling = [...bowl.values()]
    .map((p) => ({
      ...p,
      overs: overs(p.legal),
      average: p.wickets ? r2(p.runs / p.wickets) : null,
      economy: r2(runRate(p.runs, p.legal)),
      best: `${p.bestW}/${p.bestR}`,
    }))
    .sort((a, b) => b.wickets - a.wickets || a.economy - b.economy);
  return {
    totals: { matches: list.filter((m) => m.card).length, runs, wickets, fours, sixes },
    batting,
    bowling,
    records: {
      highest: totals.sort((a, b) => b.runs - a.runs).slice(0, 5),
      lowest: [...totals]
        .filter((t) => t.wickets === 10)
        .sort((a, b) => a.runs - b.runs)
        .slice(0, 5),
      scores: best.sort((a, b) => b.runs - a.runs || a.balls - b.balls).slice(0, 5),
      figures: figures.sort((a, b) => b.wickets - a.wickets || a.runs - b.runs).slice(0, 5),
    },
  };
}
const cache = new Map<string, { at: number; data: Promise<Awaited<ReturnType<typeof build>>> }>();
async function build(season: string) {
  const list = await matches.find({ season }).sort({ order: 1 }).toArray();
  const final = list.find((m) => m.stage === 'Final');
  return {
    season,
    name: `${LEAGUE.name} ${season}`,
    champion: final?.winner ?? null,
    final: final ? matchInfo(final) : null,
    table: tableOf(list),
    stats: statsOf(list),
  };
}
export function season(s: string) {
  const hit = cache.get(s);
  if (hit && Date.now() - hit.at < 30_000) return hit.data;
  const data = build(s);
  data.catch(() => cache.delete(s));
  cache.set(s, { at: Date.now(), data });
  return data;
}
/** The best total, score and bowling figures in every season so far. A live match is compared with these. */
export async function records(): Promise<Records> {
  const all = await Promise.all(SEASONS.map(season)),
    r = all.map((s) => s.stats.records);
  const total = r.flatMap((x) => x.highest).sort((a, b) => b.runs - a.runs)[0],
    score = r.flatMap((x) => x.scores).sort((a, b) => b.runs - a.runs)[0];
  const figures = r.flatMap((x) => x.figures).sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  return {
    total: total ? { runs: total.runs, team: total.team } : null,
    score: score ? { runs: score.runs, id: score.id } : null,
    figures: figures ? { wickets: figures.wickets, runs: figures.runs, id: figures.id } : null,
  };
}
/** Facts before a match: games between these two teams, recent form, and how the ground plays. */
export async function preview(m: MatchDoc) {
  const [a, b] = m.teams;
  if (!a || !b) return null;
  const done = { status: 'completed' as const, season: { $ne: null } };
  const [h2h, formA, formB, ground] = await Promise.all([
    matches
      .find({ ...done, teams: { $all: [a, b] } }, { projection: { card: 0 } })
      .sort({ startsAt: -1 })
      .toArray(),
    matches
      .find({ ...done, teams: a }, { projection: { card: 0 } })
      .sort({ startsAt: -1 })
      .limit(5)
      .toArray(),
    matches
      .find({ ...done, teams: b }, { projection: { card: 0 } })
      .sort({ startsAt: -1 })
      .limit(5)
      .toArray(),
    matches
      .find(
        { ...done, venue: m.venue },
        { projection: { 'card.innings.runs': 1, 'card.innings.batting': 1, winner: 1, batFirst: 1 } },
      )
      .toArray(),
  ]);
  const form = (id: string, list: MatchDoc[]) =>
    list.map((x) => (x.winner === id ? 'W' : x.winner ? 'L' : 'T')).reverse();
  const firsts = ground.map((x) => x.card?.innings[0]?.runs).filter((x): x is number => typeof x === 'number');
  const batFirstWins = ground.filter((x) => x.winner && x.winner === x.card?.innings[0]?.batting).length;
  return {
    h2h: {
      played: h2h.length,
      wins: { [a]: h2h.filter((x) => x.winner === a).length, [b]: h2h.filter((x) => x.winner === b).length },
      last: h2h.slice(0, 3).map(matchInfo),
    },
    form: { [a]: form(a, formA), [b]: form(b, formB) },
    venue: {
      matches: ground.length,
      avgFirst: firsts.length ? Math.round(firsts.reduce((s, x) => s + x, 0) / firsts.length) : null,
      highest: firsts.length ? Math.max(...firsts) : null,
      batFirstWins,
    },
  };
}
export async function playerPage(id: string) {
  const p = player(id);
  const all = await Promise.all(SEASONS.map(season));
  const recent = await matches.find({ status: 'completed', teams: p.team }).sort({ startsAt: -1 }).limit(8).toArray();
  return {
    player: p,
    seasons: all.map((s) => ({
      season: s.season,
      matches: s.table.find((r) => r.team === p.team)?.played ?? 0,
      batting: s.stats.batting.find((b) => b.id === id) ?? null,
      bowling: s.stats.bowling.find((b) => b.id === id) ?? null,
    })),
    recent: recent.map((m) => {
      const bat = m.card?.innings.flatMap((i) => i.batters).find((b) => b.id === id),
        bowl = m.card?.innings.flatMap((i) => i.bowlers).find((b) => b.id === id);
      return {
        match: matchInfo(m),
        bat: bat ? { runs: bat.runs, balls: bat.balls, out: !!bat.how } : null,
        bowl: bowl ? { wickets: bowl.wickets, runs: bowl.runs, overs: overs(bowl.legal) } : null,
      };
    }),
  };
}

// ---- Playing matches ----
/** Plays a past match in one go and saves every ball. */
async function playNow(m: MatchDoc) {
  const [a, b] = m.teams as [string, string];
  let n = 0,
    game: ReturnType<typeof playMatch>;
  do {
    // a playoff can't end in a tie, so play it again
    const rng = seeded(`${m.id}#${n++}`);
    const first = rng() < 0.5 ? a : b;
    m.batFirst = first;
    game = playMatch({ matchId: m.id, loop: 1, batFirst: first, bowlFirst: first === a ? b : a }, rng, m.startsAt);
  } while (!m.stage.startsWith('Match') && !resultOf(game.card)!.winner);
  const r = resultOf(game.card)!,
    last = game.balls.at(-1)!;
  Object.assign(m, {
    status: 'completed',
    card: game.card,
    scores: scoresOf(game.card),
    result: r.text,
    winner: r.winner,
    star: starOf(game.card),
    lastSeq: last.seq,
    now: { innings: last.innings, over: last.over },
  });
  await balls.deleteMany({ matchId: m.id });
  await balls.insertMany(
    game.balls.map((x) => ({ ...x })),
    { ordered: false },
  );
  await summaries.deleteMany({ matchId: m.id });
  await summaries.insertMany(
    await Promise.all(([1, 2] as const).map((i) => makeSummary(matchInfo(m), game.balls, i, false))),
  );
  await matches.replaceOne({ _id: m._id }, m, { upsert: true });
}
/** Puts real teams into a playoff match as soon as they are known. */
function fillSlots(list: MatchDoc[]): MatchDoc[] {
  const by = (s: string) => list.find((m) => m.stage === s)!;
  if (list.some((m) => m.stage.startsWith('Match') && m.status !== 'completed')) return [];
  const t = tableOf(list),
    [q1, el, q2, fi] = PLAYOFFS.map((p) => by(p.stage));
  const loser = (m: MatchDoc) => m.teams.find((x) => x !== m.winner)!;
  const changed: MatchDoc[] = [];
  const put = (m: MatchDoc, a: string | null, b: string | null) => {
    if (!m.teams[0] && a && b) {
      m.teams = [a, b];
      m.title = titleOf(m.teams);
      m.venue = venueOf(a);
      changed.push(m);
    }
  };
  put(q1, t[0].team, t[1].team);
  put(el, t[2].team, t[3].team);
  if (q1.winner && el.winner) put(q2, loser(q1), el.winner);
  if (q1.winner && q2.winner) put(fi, q1.winner, q2.winner);
  return changed;
}

let ready = false;
export const seasonsReady = () => ready;
export async function ensureSeasons() {
  while (!(await takeLock('seed', 60_000))) await new Promise((r) => setTimeout(r, 2000)); // another server is doing it
  try {
    const today = startOfDay(Date.now());
    // Dates are fixed on the first start: last season is a year old, and 28 matches of this season are done.
    const m = (await meta.findOneAndUpdate(
      { _id: 'seasons' },
      { $setOnInsert: { first: today - 28 * DAY, old: today - 430 * DAY } },
      { upsert: true, returnDocument: 'after' },
    )) as unknown as { first: number; old: number };
    for (const s of SEASONS) {
      const have = new Set((await matches.find({ season: s }, { projection: { _id: 1 } }).toArray()).map((x) => x._id));
      const add = fixtures(s, s === CURRENT ? m.first : m.old).filter((f) => !have.has(f.id));
      if (add.length) await matches.insertMany(add);
    }
    await catchUp();
    ready = true;
    cache.clear();
  } finally {
    await freeLock('seed');
  }
}
const live = new Map<string, Runner>();
async function catchUp() {
  for (const s of SEASONS)
    for (;;) {
      const list = await matches.find({ season: s }).sort({ order: 1 }).toArray();
      for (const m of fillSlots(list))
        await matches.updateOne({ _id: m._id }, { $set: { teams: m.teams, title: m.title, venue: m.venue } });
      const due = list.filter((m) => m.status === 'upcoming' && m.teams[0] && m.startsAt < Date.now() - 20 * 60_000);
      if (!due.length) break;
      for (const m of due) {
        await playNow(m);
        await takeLock('seed', 60_000);
      }
    }
}
/** Every 20 seconds: start a league match at its time, or catch up if the server was off. */
export function startSeasonClock() {
  const tick = async () => {
    if (!ready) return;
    try {
      const due = await matches
        .find({
          season: CURRENT,
          $or: [{ status: 'live' }, { status: 'upcoming', startsAt: { $lte: Date.now() } }],
          'teams.0': { $ne: null },
        })
        .toArray();
      for (const m of due) {
        if (live.has(m.id)) continue;
        if (m.status === 'upcoming' && m.startsAt < Date.now() - 20 * 60_000) {
          if (await takeLock('seed', 60_000)) {
            await catchUp();
            cache.clear();
          }
          continue;
        }
        if (!m.batFirst)
          await matches.updateOne(
            { _id: m._id, batFirst: null },
            { $set: { batFirst: m.teams[Math.random() < 0.5 ? 0 : 1] } },
          );
        const r = new Runner(m.id, () => {
          live.delete(m.id);
          cache.clear();
          catchUp().catch(() => {});
        });
        live.set(m.id, r);
        r.start();
      }
    } catch (e) {
      console.error('[season]', (e as Error).message);
    }
  };
  const t = setInterval(tick, 20_000);
  void tick();
  listen('command', (c) => {
    live.get(c.matchId)?.command(c);
  });
  return async () => {
    clearInterval(t);
    await Promise.all([...live.values()].map((r) => r.stop()));
  };
}
