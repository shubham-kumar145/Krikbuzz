// The ball simulator. It decides what happens on each ball, using player skill and the match situation.
import { choose, pick, seeded, type Rng } from '../../shared/rng.ts';
import { addBall, MAX_BALLS, newInnings, targetOf, type Card, type Innings } from '../../shared/scoring.ts';
import { keeperOf, player, squad } from '../../shared/teams.ts';
import type { Ball, ExtraKind, Length, LineKind, Pitch, WicketKind } from '../../shared/types.ts';
import { codeLine } from './lines.ts';

export type Force = 'wicket' | 'six' | 'four' | 'dot' | 'wide';
type Outcome = '0' | '1' | '2' | '3' | '4' | '6' | 'W' | ExtraKind;
export interface Setup {
  matchId: string;
  loop: number;
  batFirst: string;
  bowlFirst: string;
}

// name, field position, angle. 0 = straight past the bowler, plus = off side for a right-hander.
const SHOTS: Record<'ground' | 'four' | 'six' | 'stop', [string, string, number][]> = {
  ground: [
    ['push', 'covers', 48],
    ['drive', 'long-off', 16],
    ['clip', 'midwicket', -48],
    ['drive', 'long-on', -14],
    ['dab', 'third man', 142],
    ['steer', 'point', 88],
    ['tuck', 'square leg', -86],
    ['glance', 'fine leg', -140],
  ],
  four: [
    ['cover drive', 'covers', 44],
    ['straight drive', 'long-off', 9],
    ['pull shot', 'midwicket', -58],
    ['square cut', 'point', 84],
    ['flick', 'midwicket', -42],
    ['leg glance', 'fine leg', -138],
    ['sweep', 'square leg', -96],
    ['late cut', 'third man', 132],
    ['on drive', 'long-on', -13],
  ],
  six: [
    ['lofted drive', 'long-off', 12],
    ['slog sweep', 'midwicket', -55],
    ['pull shot', 'square leg', -82],
    ['big hit', 'long-on', -16],
    ['upper cut', 'third man', 128],
    ['inside-out drive', 'covers', 46],
  ],
  stop: [
    ['block', 'the pitch', 6],
    ['drive', 'the bowler', 0],
    ['push', 'covers', 40],
    ['swing and a miss', 'the keeper', 180],
    ['cut', 'point', 80],
    ['clip', 'midwicket', -40],
  ],
};

export function weights(card: Card, inn: Innings, batSkill: number, bowlSkill: number): Record<Outcome, number> {
  const over = Math.floor(inn.legal / 6) + 1;
  let attack = over <= 6 ? 1.08 : over <= 15 ? 0.92 : 1.32; // hitting out at the start and the end
  const target = inn.no === 2 ? targetOf(card) : null;
  if (target !== null) {
    const need = ((target - inn.runs) * 6) / Math.max(1, MAX_BALLS - inn.legal);
    attack *= Math.min(1.3, Math.max(0.8, 0.52 + need / 20)); // chase harder when the needed rate is high
  }
  if (inn.wickets >= 6) attack *= 0.92;
  const edge = 0.62 + batSkill * 0.72 - (bowlSkill - 0.65) * 0.55; // above 1 = the batter is on top
  return {
    '0': 37 / (attack * edge),
    '1': 37,
    '2': 7,
    '3': 0.5,
    '4': 10.4 * attack * edge,
    '6': 4.3 * attack * attack * edge,
    W: (6 * Math.sqrt(attack)) / Math.max(0.35, edge),
    wide: 3.4,
    noball: 0.5,
    bye: 0.4,
    legbye: 1.1,
  };
}

export function currentInnings(card: Card, s: Setup): Innings {
  const last = card.innings.at(-1);
  if (last && !last.done) return last;
  return last ? newInnings(2, s.bowlFirst, s.batFirst) : newInnings(1, s.batFirst, s.bowlFirst);
}

function chooseBowler(inn: Innings, rng: Rng): string {
  const over = Math.floor(inn.legal / 6) + 1;
  const free = squad(inn.bowling).filter(
    (p) => p.bowl > 0 && p.id !== inn.lastBowler && (inn.bowlers.find((b) => b.id === p.id)?.legal ?? 0) < 24,
  );
  // Fast bowlers start and finish; slower bowlers do more in the middle.
  const fits = (style: string | null) =>
    style === 'Fast' ? (over <= 5 || over >= 17 ? 2.2 : 0.8) : over > 6 && over < 16 ? 1.7 : 0.7;
  return pick(rng, Object.fromEntries(free.map((p) => [p.id, p.bowl ** 3 * fits(p.bowls)])));
}

/** Makes the next ball. It does not change the card. */
export function bowl(card: Card, s: Setup, seq: number, rng: Rng, force?: Force): Ball {
  const inn = currentInnings(card, s);
  const row = inn.overs.at(-1);
  const newOver = !row || row.legal === 6;
  const bowler = newOver ? chooseBowler(inn, rng) : row.bowler;
  const bat = player(inn.striker);

  const w = weights(card, inn, bat.bat, player(bowler).bowl);
  let out: Outcome = force
    ? ({ wicket: 'W', six: '6', four: '4', dot: '0', wide: 'wide' } as const)[force]
    : pick(rng, w);

  let runs = 0,
    batRuns = 0;
  let extra: Ball['extra'] = null,
    wicket: Ball['wicket'] = null;
  let list = SHOTS.ground,
    air = false;
  if (out === 'W') {
    const kind: WicketKind = inn.freeHit
      ? 'runout'
      : pick(rng, {
          caught: 60,
          bowled: 19,
          lbw: 9,
          runout: 6,
          stumped: player(bowler).bowls?.includes('spin') ? 9 : 0,
        });
    const keeper = keeperOf(inn.bowling).id;
    const fielder =
      kind === 'bowled' || kind === 'lbw'
        ? null
        : kind === 'stumped'
          ? keeper
          : kind === 'caught' && rng() < 0.18
            ? keeper
            : choose(rng, squad(inn.bowling)).id;
    wicket = { kind, out: inn.striker, fielder };
    if (kind === 'caught') {
      list = fielder === keeper ? [['edge', 'the keeper', 176]] : SHOTS.six;
      air = true;
    } else if (kind !== 'runout') list = [['swing and a miss', 'the keeper', 180]];
  } else if (out === 'wide') {
    const more = rng() < 0.06 ? 4 : rng() < 0.08 ? 1 : 0;
    runs = 1 + more;
    extra = { kind: 'wide', runs };
    list = [['no shot', 'the keeper', 180]];
  } else if (out === 'noball') {
    batRuns = choose(rng, [0, 0, 1, 1, 4, 6]);
    runs = 1 + batRuns;
    extra = { kind: 'noball', runs: 1 };
    list = batRuns === 6 ? SHOTS.six : batRuns === 4 ? SHOTS.four : SHOTS.ground;
    air = batRuns === 6;
  } else if (out === 'bye' || out === 'legbye') {
    runs = rng() < 0.12 ? 4 : 1;
    extra = { kind: out, runs };
    list =
      out === 'bye'
        ? [['swing and a miss', 'fine leg', -165]]
        : [
            ['off the pads', 'fine leg', -130],
            ['off the pads', 'square leg', -80],
          ];
  } else {
    runs = batRuns = Number(out);
    list = out === '6' ? SHOTS.six : out === '4' ? SHOTS.four : out === '0' ? SHOTS.stop : SHOTS.ground;
    air = out === '6';
  }

  const legal = extra?.kind !== 'wide' && extra?.kind !== 'noball';
  const [name, region, angle] = choose(rng, list);
  const side = bat.hand === 'Left' ? -1 : 1;
  const ball: Ball = {
    type: 'ball',
    matchId: s.matchId,
    seq,
    loop: s.loop,
    innings: inn.no,
    over: newOver ? inn.overs.length + 1 : row.over,
    ball: (newOver ? 0 : row.legal) + 1,
    legal,
    batting: inn.batting,
    bowling: inn.bowling,
    striker: inn.striker,
    nonStriker: inn.nonStriker,
    bowler,
    runs,
    batRuns,
    extra,
    wicket,
    freeHit: inn.freeHit,
    shot: { name, region, angle: Math.round(side * angle + (rng() - 0.5) * 14), air },
    score: { runs: inn.runs + runs, wickets: inn.wickets + (wicket ? 1 : 0), legal: inn.legal + (legal ? 1 : 0) },
    line: { en: '', hi: '', by: 'code' },
    at: 0,
  };
  ball.pitch = pitchOf(ball);
  ball.line = codeLine(ball, rng);
  return ball;
}

// ---- Where the ball pitched ----
// It follows what happened (a yorker for bowled, short or full for a six). It uses its own random numbers from the
// match id and seq, so adding it did not change a single run in any match.
const LENGTHS: Record<Length, [number, number]> = {
  yorker: [0.6, 1.8],
  full: [1.8, 4],
  good: [4, 7],
  short: [7, 9.5],
  bouncer: [9.5, 11.5],
};
const LINES: Record<LineKind, [number, number]> = {
  wide: [1.0, 1.4],
  off: [0.18, 0.6],
  stumps: [-0.11, 0.11],
  leg: [-0.55, -0.15],
};
export function pitchOf(b: Ball): Pitch {
  const r = seeded(`${b.matchId}:${b.loop}:${b.seq}:pitch`),
    w = b.wicket?.kind,
    x = b.extra?.kind;
  let length: Length, line: LineKind;
  if (w === 'bowled' || w === 'lbw') {
    length = pick(r, { yorker: 3, full: 5, good: 2 });
    line = 'stumps';
  } else if (x === 'wide') {
    length = pick(r, { good: 5, short: 3, full: 2 });
    line = 'wide';
  } else if (w === 'caught' || w === 'stumped') {
    length = pick(r, { full: 3, good: 4, short: 3 });
    line = pick(r, { off: 6, stumps: 3, leg: 1 });
  } else if (b.batRuns >= 4) {
    length = pick(r, { full: 4, short: 3, good: 2, bouncer: 1 });
    line = pick(r, { off: 3, stumps: 3, leg: 4 });
  } else if (b.runs === 0) {
    length = pick(r, { good: 6, short: 2, full: 1, yorker: 1 });
    line = pick(r, { off: 6, stumps: 3, leg: 1 });
  } else {
    length = pick(r, { good: 5, full: 3, short: 2 });
    line = pick(r, { off: 4, stumps: 3, leg: 3 });
  }
  const span = ([a, z]: [number, number]) => Math.round((a + (z - a) * r()) * 100) / 100;
  return { line, length, x: span(LINES[line]), z: span(LENGTHS[length]) };
}

/** Plays a whole match at once. Used for past matches. */
export function playMatch(s: Setup, rng: Rng, startsAt: number, gap = 35_000): { balls: Ball[]; card: Card } {
  const card: Card = { innings: [], done: false };
  const balls: Ball[] = [];
  while (!card.done) {
    const b = bowl(card, s, balls.length + 1, rng);
    b.at = startsAt + balls.length * gap;
    addBall(card, b);
    balls.push(b);
  }
  return { balls, card };
}
