// Things worked out from the balls for the match page and for alerts: milestones, what to watch, the biggest
// moments, partnerships, matchups and the state at the end of each over. Like scoring.ts, the server and the
// website both use this file, so a banner on the page and a push alert can never disagree.
import {
  addBall,
  MAX_BALLS,
  overs,
  projected,
  runRate,
  targetOf,
  winChance,
  type Card,
  type Innings,
} from './scoring.ts';
import { lastName, nameOf, team } from './teams.ts';
import type { Ball } from './types.ts';

/** The best numbers in league history. A live match is compared with these. */
export interface Records {
  total: { runs: number; team: string } | null;
  score: { runs: number; id: string } | null;
  figures: { wickets: number; runs: number; id: string } | null;
}
export type MomentKind = 'fifty' | 'hundred' | 'partnership' | 'team' | 'wickets' | 'hattrick' | 'record';
export interface Moment {
  seq: number;
  kind: MomentKind;
  title: string;
  text: string;
  big: boolean;
}

const TEAM_MARKS = [100, 150, 200, 250];
const crossed = (before: number, after: number, mark: number) => before < mark && after >= mark;

/**
 * Every milestone in these balls, in order: fifties, hundreds, 50 and 100 partnerships, team totals,
 * 3/4/5 wickets, hat-tricks and new league records. Balls must be one match (one loop), in order.
 */
export function momentsOf(balls: Ball[], rec?: Records | null): Moment[] {
  const card: Card = { innings: [], done: false },
    out: Moment[] = [];
  const streak = new Map<string, number>(); // bowler -> wickets in a row from his own balls
  const broke = { total: false, score: false, figures: false };
  for (const b of balls) {
    addBall(card, b);
    const inn = card.innings[b.innings - 1],
      T = team(b.batting),
      add = (kind: MomentKind, title: string, text: string, big = false) =>
        out.push({ seq: b.seq, kind, title, text, big });
    const bat = inn.batters.find((x) => x.id === b.striker)!,
      before = bat.runs - b.batRuns;
    if (crossed(before, bat.runs, 100))
      add(
        'hundred',
        `Hundred for ${nameOf(bat.id)}!`,
        `${bat.runs} from ${bat.balls} balls, with ${bat.fours} fours and ${bat.sixes} sixes.`,
        true,
      );
    else if (crossed(before, bat.runs, 50))
      add('fifty', `Fifty for ${nameOf(bat.id)}`, `${bat.runs} from ${bat.balls} balls.`);
    if (!b.wicket) {
      const p = inn.pair.runs;
      for (const mark of [100, 50])
        if (crossed(p - b.runs, p, mark)) {
          add(
            'partnership',
            `${mark} partnership`,
            `${lastName(b.striker)} and ${lastName(b.nonStriker)} have added ${p} from ${inn.pair.balls} balls.`,
            mark === 100,
          );
          break;
        }
    }
    for (const mark of TEAM_MARKS)
      if (crossed(inn.runs - b.runs, inn.runs, mark))
        add(
          'team',
          `${mark} up for ${T.short}`,
          `${T.name} reach ${inn.runs}/${inn.wickets} in ${overs(inn.legal)} overs.`,
        );
    // Hat-trick: three wickets in a row from the same bowler's balls. Wides and no-balls without a wicket don't break it.
    const mine = !!b.wicket && b.wicket.kind !== 'runout';
    if (mine) streak.set(b.bowler, (streak.get(b.bowler) ?? 0) + 1);
    else if (b.legal) streak.set(b.bowler, 0);
    if (mine) {
      const bw = inn.bowlers.find((x) => x.id === b.bowler)!;
      if (streak.get(b.bowler) === 3)
        add('hattrick', `HAT-TRICK for ${nameOf(b.bowler)}!`, 'Three wickets in three balls.', true);
      if (bw.wickets >= 3 && bw.wickets <= 5)
        add(
          'wickets',
          `${bw.wickets} wickets for ${nameOf(b.bowler)}`,
          `${bw.wickets}/${bw.runs} in ${overs(bw.legal)} overs.`,
          bw.wickets === 5,
        );
    }
    if (rec) {
      if (rec.total && !broke.total && inn.runs > rec.total.runs) {
        broke.total = true;
        add(
          'record',
          'New league record total!',
          `${T.name} have ${inn.runs}, more than the old best of ${rec.total.runs} by ${team(rec.total.team).name}.`,
          true,
        );
      }
      if (rec.score && !broke.score && bat.runs > rec.score.runs) {
        broke.score = true;
        add(
          'record',
          'Highest score in league history!',
          `${nameOf(bat.id)} has ${bat.runs}. The old record was ${rec.score.runs} by ${nameOf(rec.score.id)}.`,
          true,
        );
      }
      const bw = mine ? inn.bowlers.find((x) => x.id === b.bowler)! : null,
        f = rec.figures;
      if (
        bw &&
        f &&
        !broke.figures &&
        (bw.wickets > f.wickets || (bw.wickets === f.wickets && bw.runs < f.runs && bw.legal >= 24))
      ) {
        broke.figures = true;
        add(
          'record',
          'Best bowling in league history!',
          `${nameOf(bw.id)} has ${bw.wickets}/${bw.runs}. The old record was ${f.wickets}/${f.runs} by ${nameOf(f.id)}.`,
          true,
        );
      }
    }
  }
  return out;
}

/** Short notes about what could happen next: a batter close to 50 or 100, a hat-trick ball, a record in sight. */
export function watchOf(card: Card, balls: Ball[], rec?: Records | null): string[] {
  const inn = card.innings.at(-1),
    notes: string[] = [];
  if (!inn || inn.done || card.done) return notes;
  for (const id of [inn.striker, inn.nonStriker]) {
    const b = inn.batters.find((x) => x.id === id);
    if (!b) continue;
    if (b.runs >= 90 && b.runs < 100) notes.push(`${nameOf(id)} needs ${100 - b.runs} for a hundred`);
    else if (b.runs >= 42 && b.runs < 50) notes.push(`${nameOf(id)} needs ${50 - b.runs} for a fifty`);
    if (rec?.score && b.runs < rec.score.runs && b.runs >= rec.score.runs - 15)
      notes.push(
        `${nameOf(id)} is ${rec.score.runs - b.runs + 1} away from the league record score (${rec.score.runs})`,
      );
  }
  const mine = balls.filter(
    (b) => b.innings === inn.no && b.bowler === (inn.bowler ?? inn.lastBowler) && (b.legal || b.wicket),
  );
  const two = mine.slice(-2);
  if (two.length === 2 && two.every((b) => b.wicket && b.wicket.kind !== 'runout') && inn.bowler)
    notes.push(`${nameOf(inn.bowler)} is on a hat-trick!`);
  if (inn.pair.runs >= 40 && inn.pair.runs < 50) notes.push(`The partnership needs ${50 - inn.pair.runs} for 50`);
  const p = projected(inn);
  if (rec?.total && p && p.now > rec.total.runs && inn.runs <= rec.total.runs)
    notes.push(`On track for ${p.now}. The league record total is ${rec.total.runs}`);
  const target = targetOf(card);
  if (target !== null && inn.no === 2) {
    const need = target - inn.runs,
      left = MAX_BALLS - inn.legal,
      c = winChance(card);
    if (left <= 18 && need > 0 && c >= 20 && c <= 80) notes.push(`Close finish: ${need} needed from ${left} balls`);
  }
  return notes;
}

/** The balls that moved the win chance the most, biggest first. */
export function keyMoments(balls: Ball[], n = 3): { b: Ball; before: number; after: number }[] {
  const card: Card = { innings: [], done: false },
    list: { b: Ball; before: number; after: number }[] = [];
  let before = 50;
  for (const b of balls) {
    addBall(card, b);
    const after = winChance(card);
    list.push({ b, before, after });
    before = after;
  }
  return list.sort((a, z) => Math.abs(z.after - z.before) - Math.abs(a.after - a.before)).slice(0, n);
}

export interface Partnership {
  innings: number;
  wicket: number;
  a: string;
  b: string;
  runs: number;
  balls: number;
  aRuns: number;
  bRuns: number;
  seqs: number[];
}
/** Each partnership: the same two batters together. The ball a wicket falls on belongs to the old pair. */
export function partnershipsOf(balls: Ball[]): Partnership[] {
  const out: Partnership[] = [];
  let cur: Partnership | null = null;
  for (const b of balls) {
    const [a, z] = [b.striker, b.nonStriker].sort();
    if (!cur || cur.innings !== b.innings || cur.a !== a || cur.b !== z) {
      cur = {
        innings: b.innings,
        wicket: out.filter((p) => p.innings === b.innings).length + 1,
        a,
        b: z,
        runs: 0,
        balls: 0,
        aRuns: 0,
        bRuns: 0,
        seqs: [],
      };
      out.push(cur);
    }
    cur.runs += b.runs;
    cur.seqs.push(b.seq);
    if (b.extra?.kind !== 'wide') cur.balls++;
    if (b.striker === cur.a) cur.aRuns += b.batRuns;
    else cur.bRuns += b.batRuns;
  }
  return out;
}

export interface Matchup {
  balls: number;
  runs: number;
  outs: number;
  dots: number;
  fours: number;
  sixes: number;
  seqs: number[];
}
/** One batter against one bowler, in these balls. */
export function matchup(balls: Ball[], batter: string, bowler: string): Matchup {
  const m: Matchup = { balls: 0, runs: 0, outs: 0, dots: 0, fours: 0, sixes: 0, seqs: [] };
  for (const b of balls) {
    if (b.striker !== batter || b.bowler !== bowler) continue;
    m.seqs.push(b.seq);
    if (b.extra?.kind !== 'wide') m.balls++;
    m.runs += b.batRuns;
    if (b.batRuns === 0 && b.legal) m.dots++;
    if (b.batRuns === 4) m.fours++;
    if (b.batRuns === 6) m.sixes++;
    if (b.wicket && b.wicket.out === batter && b.wicket.kind !== 'runout') m.outs++;
  }
  return m;
}

export interface OverEnd {
  innings: number;
  over: number;
  score: string;
  rate: string;
  need: string | null;
  batters: { id: string; runs: number; balls: number }[];
  bowler: { id: string; figures: string };
}
/** The state after every finished over, keyed "innings.over". */
export function overEnds(balls: Ball[]): Map<string, OverEnd> {
  const card: Card = { innings: [], done: false },
    out = new Map<string, OverEnd>();
  for (const b of balls) {
    addBall(card, b);
    const inn: Innings = card.innings[b.innings - 1],
      row = inn.overs.at(-1)!;
    if (row.legal !== 6 && !inn.done) continue;
    const target = targetOf(card),
      left = MAX_BALLS - inn.legal;
    const need =
      inn.no === 2 && target !== null && !card.done ? `${target - inn.runs} needed from ${left} balls` : null;
    const bw = inn.bowlers.find((x) => x.id === row.bowler)!;
    out.set(`${b.innings}.${b.over}`, {
      innings: b.innings,
      over: b.over,
      score: `${team(inn.batting).short} ${inn.runs}/${inn.wickets}`,
      rate: runRate(inn.runs, inn.legal).toFixed(2),
      need,
      batters: [inn.striker, inn.nonStriker]
        .map((id) => inn.batters.find((x) => x.id === id))
        .filter((x) => x && !x.how)
        .map((x) => ({ id: x!.id, runs: x!.runs, balls: x!.balls })),
      bowler: { id: bw.id, figures: `${overs(bw.legal)}-${bw.maidens}-${bw.runs}-${bw.wickets}` },
    });
  }
  return out;
}

/**
 * Win chance from the short scores in a match list (no balls needed). Same formula as the scoreboard.
 * scores[0] is the side that batted first.
 */
export function chanceFromScores(
  scores: { team: string; runs: number; wickets: number; legal: number }[],
  teams: (string | null)[],
): number {
  const [a, b] = scores;
  if (!a) return 50;
  const inn = (s: typeof a, no: 1 | 2, done: boolean) =>
    ({
      no,
      batting: s.team,
      bowling: teams.find((t) => t && t !== s.team) ?? '',
      runs: s.runs,
      wickets: s.wickets,
      legal: s.legal,
      done,
    }) as unknown as Innings;
  const first = inn(a, 1, !!b || a.wickets === 10 || a.legal === MAX_BALLS);
  return winChance({ innings: b ? [first, inn(b, 2, false)] : [first], done: false });
}

// ---- Celebrations and breaks ----
// The server waits this much longer before the next ball, so players can celebrate. The website uses the same rule,
// so the stadium knows how long each ball's animation lasts.
export type Party = 'fifty' | 'hundred' | null;
/** Did this ball bring up the striker's fifty or hundred? `earlier` are balls of the match before it (more are ignored). */
export function partyOf(earlier: Ball[], b: Ball): Party {
  const before = earlier.reduce(
      (t, x) => t + (x.innings === b.innings && x.striker === b.striker && x.seq < b.seq ? x.batRuns : 0),
      0,
    ),
    after = before + b.batRuns;
  return before < 100 && after >= 100 ? 'hundred' : before < 50 && after >= 50 ? 'fifty' : null;
}
/** Extra milliseconds after a ball: fifties, hundreds and wickets 3.2 s, sixes 2.4 s, fours 1 s. */
export const holdAfter = (b: Ball, party: Party) =>
  party || (b.wicket && b.wicket.kind !== 'runout')
    ? 3200
    : b.wicket
      ? 1500
      : b.batRuns === 6
        ? 2400
        : b.batRuns === 4
          ? 1000
          : 0;
/** Between two demo matches: the winners celebrate, then a short break, then the next match. */
export const BREAK = { celebrate: 10_000, rest: 20_000 };
/**
 * The main match (demo) is the one the contract tests watch: a ball at least every 3 seconds.
 * So its balls come every 1.8 s, the pause after a big moment is at most 1.1 s,
 * and between two matches there is a 10 s celebration with no countdown.
 */
export const MAIN = { id: 'demo', ballMs: 1800, holdMax: 1100, gap: 10_000 };
/** The pause after a ball, for this match. */
export const holdFor = (matchId: string, b: Ball, party: Party) =>
  matchId === MAIN.id ? Math.min(MAIN.holdMax, holdAfter(b, party)) : holdAfter(b, party);
/** The break between two matches: the main match only celebrates, the others celebrate and then count down. */
export const breakFor = (matchId: string) => (matchId === MAIN.id ? { celebrate: MAIN.gap, rest: 0 } : BREAK);
