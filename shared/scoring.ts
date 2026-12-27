// The scorebook. It takes balls in order and works out every number on the site.
// The server and the website both use this file, so they can never disagree.
import { OVERS, squad, team, nameOf } from './teams.ts';
import type { Ball, Bucket, ExtraKind } from './types.ts';

export interface Batter {
  id: string;
  runs: number;
  balls: number;
  fours: number;
  sixes: number;
  how: string | null;
  seqs: number[];
}
export interface Bowler {
  id: string;
  legal: number;
  runs: number;
  wickets: number;
  maidens: number;
  dots: number;
  seqs: number[];
}
export interface OverRow {
  over: number;
  runs: number;
  wickets: number;
  bowler: string;
  legal: number;
  conceded: number;
}
export interface Fall {
  wicket: number;
  runs: number;
  legal: number;
  out: string;
  seq: number;
}
export interface Innings {
  no: 1 | 2;
  batting: string;
  bowling: string;
  runs: number;
  wickets: number;
  legal: number;
  extras: Record<ExtraKind, number>;
  batters: Batter[];
  bowlers: Bowler[];
  overs: OverRow[];
  falls: Fall[];
  pair: { runs: number; balls: number };
  striker: string;
  nonStriker: string;
  bowler: string | null;
  lastBowler: string | null;
  freeHit: boolean;
  done: boolean;
}
export interface Card {
  innings: Innings[];
  done: boolean;
}

export const MAX_BALLS = OVERS * 6;

export function newInnings(no: 1 | 2, batting: string, bowling: string): Innings {
  const [a, b] = squad(batting);
  return {
    no,
    batting,
    bowling,
    runs: 0,
    wickets: 0,
    legal: 0,
    extras: { wide: 0, noball: 0, bye: 0, legbye: 0 },
    batters: [a, b].map((p) => newBatter(p.id)),
    bowlers: [],
    overs: [],
    falls: [],
    pair: { runs: 0, balls: 0 },
    striker: a.id,
    nonStriker: b.id,
    bowler: null,
    lastBowler: null,
    freeHit: false,
    done: false,
  };
}
const newBatter = (id: string): Batter => ({ id, runs: 0, balls: 0, fours: 0, sixes: 0, how: null, seqs: [] });

export const targetOf = (card: Card) => (card.innings[0]?.done ? card.innings[0].runs + 1 : null);

/** Adds one ball to the scorebook (changes the card in place). */
export function addBall(card: Card, b: Ball): Card {
  let inn = card.innings[b.innings - 1];
  if (!inn) {
    inn = newInnings(b.innings, b.batting, b.bowling);
    card.innings[b.innings - 1] = inn;
  }
  const bat = inn.batters.find((x) => x.id === b.striker)!;
  let bowl = inn.bowlers.find((x) => x.id === b.bowler);
  if (!bowl) {
    bowl = { id: b.bowler, legal: 0, runs: 0, wickets: 0, maidens: 0, dots: 0, seqs: [] };
    inn.bowlers.push(bowl);
  }
  let row = inn.overs.at(-1);
  if (!row || row.over !== b.over) {
    row = { over: b.over, runs: 0, wickets: 0, bowler: b.bowler, legal: 0, conceded: 0 };
    inn.overs.push(row);
  }
  inn.bowler = b.bowler;

  const kind = b.extra?.kind;
  // Byes and leg byes are not the bowler's fault, so they don't count against him.
  const conceded = kind === 'bye' || kind === 'legbye' ? 0 : b.runs;
  inn.runs += b.runs;
  row.runs += b.runs;
  row.conceded += conceded;
  bowl.runs += conceded;
  inn.pair.runs += b.runs;
  if (b.extra) inn.extras[b.extra.kind] += b.extra.runs;
  if (b.legal) {
    inn.legal++;
    row.legal++;
    bowl.legal++;
  }
  if (kind !== 'wide') {
    bat.balls++;
    inn.pair.balls++;
  } // a wide is not a ball faced
  bat.runs += b.batRuns;
  if (b.batRuns === 4) bat.fours++;
  if (b.batRuns === 6) bat.sixes++;
  if (b.legal && conceded === 0) bowl.dots++;
  bat.seqs.push(b.seq);
  bowl.seqs.push(b.seq);
  inn.freeHit = kind === 'noball' || (inn.freeHit && !b.legal);

  // Batters change ends when they run 1 or 3.
  const ran = kind === 'wide' ? b.runs - 1 : kind === 'bye' || kind === 'legbye' ? b.runs : b.batRuns;
  if (ran % 2 === 1) swap(inn);

  if (b.wicket) {
    inn.wickets++;
    row.wickets++;
    if (b.wicket.kind !== 'runout') bowl.wickets++;
    inn.batters.find((x) => x.id === b.wicket!.out)!.how = howOut(b);
    inn.falls.push({ wicket: inn.wickets, runs: inn.runs, legal: inn.legal, out: b.wicket.out, seq: b.seq });
    inn.pair = { runs: 0, balls: 0 };
    const next = squad(inn.batting)[inn.wickets + 1];
    if (next) {
      inn.batters.push(newBatter(next.id));
      if (inn.striker === b.wicket.out) inn.striker = next.id;
      else inn.nonStriker = next.id;
    }
  }
  if (b.legal && row.legal === 6) {
    if (row.conceded === 0) bowl.maidens++;
    inn.lastBowler = b.bowler;
    inn.bowler = null;
    swap(inn);
  }
  const target = b.innings === 2 ? targetOf(card) : null;
  inn.done = inn.wickets === 10 || inn.legal === MAX_BALLS || (target !== null && inn.runs >= target);
  card.done = b.innings === 2 && inn.done;
  return card;
}
const swap = (i: Innings) => {
  [i.striker, i.nonStriker] = [i.nonStriker, i.striker];
};

export const scorecard = (balls: Ball[]): Card => balls.reduce(addBall, { innings: [], done: false } as Card);

function howOut(b: Ball): string {
  const w = b.wicket!,
    f = w.fielder ? nameOf(w.fielder) : '',
    bw = nameOf(b.bowler);
  switch (w.kind) {
    case 'bowled':
      return `b ${bw}`;
    case 'lbw':
      return `lbw b ${bw}`;
    case 'caught':
      return w.fielder === b.bowler ? `c & b ${bw}` : `c ${f} b ${bw}`;
    case 'stumped':
      return `st ${f} b ${bw}`;
    case 'runout':
      return `run out (${f})`;
  }
}

/** Turns 37 legal balls into "6.1" overs. */
export const overs = (legal: number) => `${Math.floor(legal / 6)}.${legal % 6}`;
export const runRate = (runs: number, legal: number) => (legal ? (runs * 6) / legal : 0);
export const strikeRate = (runs: number, balls: number) => (balls ? (runs * 100) / balls : 0);
export const extrasTotal = (i: Innings) => i.extras.wide + i.extras.noball + i.extras.bye + i.extras.legbye;
/** "3.4" for the fourth ball of the fourth over. */
export const ballLabel = (b: Pick<Ball, 'over' | 'ball'>) => `${b.over - 1}.${b.ball}`;

export function resultOf(card: Card): { winner: string | null; text: string } | null {
  if (!card.done) return null;
  const [a, b] = card.innings;
  if (b.runs > a.runs) {
    const w = 10 - b.wickets;
    return { winner: b.batting, text: `${team(b.batting).name} won by ${w} wicket${w === 1 ? '' : 's'}` };
  }
  if (a.runs > b.runs) {
    const r = a.runs - b.runs;
    return { winner: a.batting, text: `${team(a.batting).name} won by ${r} run${r === 1 ? '' : 's'}` };
  }
  return { winner: null, text: 'Match tied' };
}

/** Player of the match: 1 point a run, 1 extra a six, 22 a wicket, and a bonus for the winning side. */
export function starOf(card: Card): string | null {
  const winner = resultOf(card)?.winner;
  const points = new Map<string, number>();
  const add = (id: string, p: number) => points.set(id, (points.get(id) ?? 0) + p);
  for (const i of card.innings) {
    for (const x of i.batters) add(x.id, x.runs + x.sixes + (i.batting === winner ? 8 : 0));
    for (const x of i.bowlers) add(x.id, x.wickets * 22 - x.runs * 0.3 + (i.bowling === winner ? 8 : 0));
  }
  return [...points].sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
}

// ---- Predictions ----
export const bucketOf = (runs: number): Bucket => (runs <= 5 ? '0-5' : runs <= 10 ? '6-10' : '11+');
/** 10 for the right bucket, 3 for the one next to it, 0 otherwise. */
export function pointsFor(guess: Bucket, runs: number): number {
  const order: Bucket[] = ['0-5', '6-10', '11+'];
  const gap = Math.abs(order.indexOf(guess) - order.indexOf(bucketOf(runs)));
  return gap === 0 ? 10 : gap === 1 ? 3 : 0;
}
/** The over fans can predict now, or null when no over is left in this match. */
export function nextOver(card: Card): { innings: 1 | 2; over: number } | null {
  const inn = card.innings.at(-1);
  if (!inn) return { innings: 1, over: 1 };
  if (inn.done) return inn.no === 1 ? { innings: 2, over: 1 } : null;
  const started = inn.overs.length;
  if (started < OVERS) return { innings: inn.no, over: started + 1 };
  return inn.no === 1 ? { innings: 2, over: 1 } : null;
}

// ---- Projected score ----
/**
 * Where the first innings would end if the batting side kept the current run rate, or scored at 8, 10 or 12 an over
 * from now on. Null in a chase, after the innings, or before the first over is done (one over says too little).
 */
export function projected(inn: Innings): { now: number; at: [rate: number, runs: number][] } | null {
  if (inn.no !== 1 || inn.done || inn.legal < 6) return null;
  const left = MAX_BALLS - inn.legal,
    end = (rate: number) => Math.round(inn.runs + (rate * left) / 6);
  return { now: end(runRate(inn.runs, inn.legal)), at: [8, 10, 12].map((r) => [r, end(r)]) };
}

// ---- Win chance ----
/**
 * Chance (0-100) that the team batting first wins. It is a plain formula, not an AI guess:
 * it compares the runs a side should still make with the runs it needs.
 */
export function winChance(card: Card): number {
  const [a, b] = card.innings;
  if (!a) return 50;
  const done = resultOf(card);
  if (done) return done.winner === null ? 50 : done.winner === a.batting ? 100 : 0;
  // Fewer wickets in hand means fewer runs from the balls that are left.
  const more = (left: number, out: number) => left * 1.42 * Math.pow(1 - out / 10.6, 0.55);
  const curve = (x: number) => 100 / (1 + Math.exp(-x));
  let chance: number;
  if (!b) {
    const left = a.done ? 0 : MAX_BALLS - a.legal;
    chance = curve((a.runs + more(left, a.wickets) - 166) / 24);
  } else {
    const left = MAX_BALLS - b.legal,
      need = a.runs + 1 - b.runs;
    chance = curve((need - more(left, b.wickets)) / (4 + Math.sqrt(left) * 2.1));
  }
  return Math.round(Math.min(99, Math.max(1, chance)));
}
