// Tests the running server in the same way the hackathon tests do. Start the server first.
// URL=https://your-site.com npm run test:contract   (default http://localhost:4000)
import assert from 'node:assert/strict';
import { before, test } from 'node:test';
import WebSocket from 'ws';
import { holdAfter } from '../../shared/insights.ts'; // a ball that brings up a fifty is held longer: allow it on any scoring ball

const URL_ = (process.env.URL || `http://localhost:${process.env.PORT || 4000}`).replace(/\/$/, '');
const id = Math.random().toString(36).slice(2, 8);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function api(method: string, path: string, body?: unknown, token?: string) {
  const r = await fetch(URL_ + path, {
    method,
    headers: {
      ...(body ? { 'content-type': 'application/json' } : {}),
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  return { status: r.status, body: (await r.json().catch(() => null)) as any };
}
function watch(since?: number, match = 'demo') {
  const ws = new WebSocket(
    `${URL_.replace('http', 'ws')}/ws?matchId=${match}${since === undefined ? '' : `&since=${since}`}`,
  );
  const all: any[] = [];
  ws.on('message', (m) => all.push({ ...JSON.parse(String(m)), got: Date.now() }));
  return { ws, all, balls: () => all.filter((m) => m.type === 'ball'), close: () => ws.close() };
}
async function until<T>(f: () => T | Promise<T>, ms = 20_000): Promise<NonNullable<T>> {
  const end = Date.now() + ms;
  for (;;) {
    const v = await f();
    if (v) return v as NonNullable<T>;
    if (Date.now() > end) throw new Error('waited too long');
    await sleep(50);
  }
}
let fan = '',
  fan2 = '';
const email = `Fan-${id}@example.com`;
before(async () => {
  const a = await api('POST', '/api/auth/signup', { email, password: 'password123', name: 'Test Fan' });
  assert.equal(a.status, 201, JSON.stringify(a.body));
  assert.equal(a.body.user.role, 'fan');
  fan = a.body.token;
  fan2 = (
    await api('POST', '/api/auth/signup', {
      email: `b-${id}@example.com`,
      password: 'password123',
      name: 'Second Fan',
      role: 'admin',
    })
  ).body.token;
});

test('health', async () => assert.deepEqual((await api('GET', '/api/health')).body, { status: 'ok' }));
test('login works, and wrong or repeated details are refused', async () => {
  const ok = await api('POST', '/api/auth/login', { email: email.toLowerCase(), password: 'password123' });
  assert.equal(ok.status, 200);
  assert.ok(ok.body.token && ok.body.user.email === email.toLowerCase());
  assert.ok(!JSON.stringify(ok.body).match(/hash|Enc/i), 'no secret fields');
  assert.equal((await api('POST', '/api/auth/login', { email, password: 'nope' })).status, 401);
  assert.equal((await api('POST', '/api/auth/signup', { email, password: 'password123', name: 'Again' })).status, 409);
  assert.equal(
    (await api('POST', '/api/auth/signup', { email: 'bad', password: 'password123', name: 'Bad' })).status,
    400,
  );
  assert.equal(
    (await api('POST', '/api/auth/login', { email: { $gt: '' }, password: { $gt: '' } })).status,
    400,
    'database tricks are refused',
  );
});
test('a fan can never become an admin', async () => {
  assert.equal((await api('GET', '/api/me', undefined, fan2)).body.user.role, 'fan');
  assert.equal((await api('POST', '/api/matches/demo/simulate', {}, fan2)).status, 403);
  assert.equal((await api('POST', '/api/matches/demo/simulate', {})).status, 401);
  assert.equal((await api('POST', '/api/matches/demo/simulate', {}, fan2.slice(0, -4) + 'AAAA')).status, 401);
});
test('matches and balls: demo is live, and since returns every later ball in order', async () => {
  const { matches } = (await api('GET', '/api/matches')).body;
  assert.equal(matches.find((m: any) => m.id === 'demo').status, 'live');
  const all = (await api('GET', '/api/matches/demo/balls?since=0')).body.balls;
  all.forEach((b: any, i: number) => {
    if (i) assert.equal(b.seq, all[i - 1].seq + 1);
  });
  const mid = all[Math.floor(all.length / 2)].seq;
  assert.equal((await api('GET', `/api/matches/demo/balls?since=${mid}`)).body.balls[0]?.seq ?? mid + 1, mid + 1);
  assert.equal((await api('GET', '/api/matches/nope/balls')).status, 404);
  assert.equal((await api('GET', '/api/matches/demo/balls?since=abc')).status, 400);
});
test('live balls arrive at least every 3 seconds (plus the pause after a big moment), and within 1 second of being made', async () => {
  const w = watch();
  await until(() => w.balls().length >= 4);
  w.close();
  const b = w.balls();
  b.slice(1).forEach((x, i) => {
    assert.equal(x.seq, b[i].seq + 1);
    assert.ok(
      x.at - b[i].at <= 3050 + Math.max(holdAfter(b[i], null), b[i].batRuns ? holdAfter(b[i], 'fifty') : 0),
      `gap ${x.at - b[i].at} ms`,
    );
  });
  if (URL_.includes('localhost')) b.forEach((x) => assert.ok(x.got - x.at < 1000, `delay ${x.got - x.at} ms`));
});
test('a returning fan gets every missed ball in order, then live balls, with no repeats', async () => {
  const w = watch();
  await until(() => w.balls().length >= 1);
  const last = w.balls().at(-1).seq;
  w.close();
  await sleep(6500);
  const again = watch(last);
  await until(() => again.balls().length >= 4);
  again.close();
  again.balls().forEach((b, i) => assert.equal(b.seq, last + 1 + i));
});
test('a socket for an unknown match is refused', async () => {
  const w = new WebSocket(`${URL_.replace('http', 'ws')}/ws?matchId=nope`);
  assert.match(await new Promise<string>((r) => w.on('error', (e) => r(e.message))), /404/);
});
test('predictions: one per over, locked when it starts, scored after it', async () => {
  const p = '/api/matches/demo/predictions',
    state = async () => (await api('GET', '/api/matches/demo')).body.match;
  assert.equal((await api('POST', p, { innings: 1, over: 3, bucket: '6-10' })).status, 401);
  assert.equal((await api('POST', p, { innings: 1, over: 3, bucket: '7' }, fan)).status, 400);
  // Skip the last over of an innings, so that the over we choose is really played.
  const m = await until(async () => {
    const s = await state();
    return s.now.over >= 1 && s.now.over < 17 && s.scores.at(-1)?.wickets < 8 && s;
  }, 60_000);
  const next = { innings: m.now.innings, over: m.now.over + 2 };
  assert.equal((await api('POST', p, { ...m.now, bucket: '6-10' }, fan)).body.code, 'LOCKED');
  const w = watch();
  const five = await Promise.all(Array.from({ length: 5 }, () => api('POST', p, { ...next, bucket: '6-10' }, fan)));
  assert.deepEqual(five.map((r) => r.status).sort(), [201, 409, 409, 409, 409], 'five at once: only one is saved');
  assert.equal((await api('POST', p, { ...next, bucket: '0-5' }, fan2)).status, 201);
  const done = await until(
    () => w.all.find((x) => x.type === 'over' && x.over === next.over && x.innings === next.innings),
    90_000,
  );
  w.close();
  assert.equal((await api('POST', p, { ...next, bucket: '11+' }, fan)).status, 409);
  const board = await until(async () => {
    const l = (await api('GET', '/api/matches/demo/leaderboard')).body.leaderboard;
    return l.some((r: any) => r.name === 'Test Fan') && l;
  });
  const mine = (await api('GET', `${p}/mine`, undefined, fan)).body.predictions[0];
  assert.equal(mine.runs, done.runs);
  assert.equal(mine.points, done.bucket === '6-10' ? 10 : 3);
  assert.ok(board.every((r: any, i: number) => !i || r.points <= board[i - 1].points));
});
test('chat: reaches other fans, blocks abuse with 422, and allows 5 messages in 10 seconds', async () => {
  const w = watch();
  (await until(() => w.all.length), await sleep(300));
  const c = '/api/matches/demo/chat';
  assert.equal((await api('POST', c, { text: 'hi' })).status, 401);
  assert.equal((await api('POST', c, { text: `What a shot ${id}` }, fan)).status, 201);
  await until(() => w.all.find((m) => m.type === 'chat' && m.message.text.includes(id)), 3000);
  w.close();
  assert.equal((await api('POST', c, { text: 'you are a stupid idiot' }, fan)).status, 422);
  const more = [];
  for (let i = 0; i < 4; i++) more.push((await api('POST', c, { text: `Nice ball number ${i}` }, fan)).status);
  assert.deepEqual(more, [201, 201, 201, 429]);
  assert.ok(!JSON.stringify((await api('GET', c)).body).includes('stupid idiot'));
});
test('ask: answers come from saved balls, and other questions are refused', async () => {
  const top = await api('POST', '/api/matches/demo/ask', { question: 'Who is the top scorer?' }, fan);
  assert.equal(top.status, 200);
  assert.equal(typeof top.body.answer, 'string');
  if (!top.body.refused)
    assert.ok(top.body.proof.length && top.body.proof.some((p: any) => top.body.answer.includes(p.value)));
  const no = (
    await api(
      'POST',
      '/api/matches/demo/ask',
      { question: 'How many runs did Virat Kohli score in the 2011 World Cup?' },
      fan,
    )
  ).body;
  assert.equal(no.refused, true);
  assert.ok(!/\d/.test(no.answer));
});
test('leagues: friends join with a code, and strangers cannot look inside', async () => {
  const { league } = (await api('POST', '/api/leagues', { name: 'Hostel Boys' }, fan)).body;
  assert.equal((await api('GET', `/api/matches/demo/leaderboard?league=${league.code}`, undefined, fan2)).status, 403);
  assert.equal(
    (await api('POST', '/api/leagues/join', { code: league.code.toLowerCase() }, fan2)).body.league.members,
    2,
  );
  assert.equal((await api('GET', `/api/matches/demo/leaderboard?league=${league.code}`, undefined, fan2)).status, 200);
});
test(
  'admin can force a wicket (needs ADMIN_EMAIL and ADMIN_PASSWORD)',
  { skip: !process.env.ADMIN_PASSWORD },
  async () => {
    const t = (
      await api('POST', '/api/auth/login', { email: process.env.ADMIN_EMAIL, password: process.env.ADMIN_PASSWORD })
    ).body.token;
    const w = watch();
    await until(() => w.balls().length);
    assert.equal((await api('POST', '/api/matches/demo/simulate', { action: 'force', value: 'six' }, t)).status, 200);
    await until(() => w.balls().find((b) => b.batRuns === 6 && b.got > Date.now() - 2000), 4000);
    w.close();
    assert.equal((await api('POST', '/api/matches/demo/simulate', {}, t)).status, 200);
  },
);
test('users can download and delete their own data', async () => {
  const x = (await api('GET', '/api/me/export', undefined, fan2)).body;
  assert.ok(x.account.email && Array.isArray(x.predictions));
  assert.equal((await api('DELETE', '/api/me', { password: 'wrong' }, fan2)).status, 401);
  assert.equal((await api('DELETE', '/api/me', { password: 'password123' }, fan2)).status, 200);
  assert.equal((await api('GET', '/api/me', undefined, fan2)).status, 401);
  assert.equal((await api('DELETE', '/api/me', { password: 'password123' }, fan)).status, 200);
});
