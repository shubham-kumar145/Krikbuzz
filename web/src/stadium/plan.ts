// Works out where the ball goes for a delivery. The 3D stadium and the 2D view both use this,
// so they always show the same shot. Nothing here decides runs: it only draws what the server already decided.
import type { Ball } from '../../../shared/types.ts';

export const ROPE = 62; // metres from the middle of the ground to the rope
export const CENTRE = 10; // the striker's stumps are at z = 0, the bowler's at z = 20
export type P = [x: number, y: number, z: number];
export interface Play {
  hit: boolean; // the bat touched the ball
  end: P;
  peak: number; // where the ball stops, and how high it goes
  runs: number; // how many times the batters run
  catcher: boolean;
  bowled: boolean;
  keeper: boolean;
  rope: boolean;
}
/** Direction 0 = back past the bowler. Plus = the right-hander's off side. */
export function toward(angle: number, dist: number): [number, number] {
  const a = (angle * Math.PI) / 180;
  return [-Math.sin(a) * dist, Math.cos(a) * dist];
}
/** Distance from the bat to the rope in this direction. */
function ropeFrom(angle: number): number {
  const a = (angle * Math.PI) / 180,
    cz = CENTRE - 1,
    along = Math.cos(a) * cz;
  return along + Math.sqrt(ROPE * ROPE - (cz * cz - along * along));
}
export function playOf(b: Ball): Play {
  const w = b.wicket?.kind,
    x = b.extra?.kind,
    toKeeper = b.shot.region === 'the keeper';
  const rope = ropeFrom(b.shot.angle);
  const at = (d: number, y = 0.1): P => {
    const [px, pz] = toward(b.shot.angle, d);
    return [px, y, 1 + pz];
  };
  const base: Play = {
    hit: false,
    end: [0.2, 0.7, -5.5],
    peak: 0,
    runs: 0,
    catcher: false,
    bowled: false,
    keeper: false,
    rope: false,
  };
  if (w === 'bowled') return { ...base, end: [0.6, 0.3, -2.4], bowled: true };
  if (w === 'lbw') return { ...base, end: [-0.7, 0.1, 2.6] };
  if (w === 'stumped') return { ...base, keeper: true, end: [0.1, 0.8, -1.6] };
  if (w === 'caught')
    return toKeeper
      ? { ...base, hit: true, keeper: true, catcher: true, end: [0.5, 1.1, -5.5] }
      : { ...base, hit: true, catcher: true, peak: 15, end: at(rope * 0.68, 1.6) };
  if (x === 'wide')
    return { ...base, keeper: b.runs === 1, rope: b.runs > 4, end: b.runs > 1 ? [9, 0.1, -50] : [1.2, 0.8, -5.5] };
  if (x === 'bye' || x === 'legbye')
    return { ...base, runs: b.runs === 4 ? 0 : b.runs, rope: b.runs === 4, end: at(b.runs === 4 ? rope + 1 : 26) };
  if (b.batRuns === 6) return { ...base, hit: true, rope: true, peak: 27, end: at(rope + 15, 7) };
  if (b.batRuns === 4) return { ...base, hit: true, rope: true, peak: 1.5, end: at(rope + 1.5) };
  if (toKeeper) return { ...base, keeper: true };
  const dist = w === 'runout' ? 22 : ([9, rope * 0.55, rope * 0.8, rope * 0.93][b.batRuns] ?? 9);
  return { ...base, hit: true, peak: b.batRuns ? 0.8 : 0.3, runs: w === 'runout' ? 1 : b.batRuns, end: at(dist) };
}
/** Fielders in a normal T20 field: [direction, distance]. */
export const FIELD: [number, number][] = [
  [20, 50],
  [-22, 52],
  [50, 30],
  [-52, 46],
  [88, 32],
  [-90, 34],
  [135, 40],
  [-140, 44],
  [66, 53],
];
/** Camera angles in the 3D stadium. tv follows the ball like a TV broadcast; the others stay in one place. */
export type Cam = 'tv' | 'bowler' | 'side' | 'stump' | 'top';
export type Party = 'fifty' | 'hundred' | null;
export interface View {
  camera?(c: Cam): void;
  /** How fast the picture runs: 1 normal, 2 or 4 for fast replays, 0 to pause. */
  speed?(rate: number): void;
  /** Floodlights on: a night match. */
  night?(on: boolean): void;
  /** Called right after play() when the ball brings up a fifty or a hundred, so the batter can celebrate. */
  celebrate?(kind: Party): void;
  /** The match is won: the winners celebrate on the field until the next ball. */
  victory?(winners: 'batting' | 'bowling'): void;
  play(b: Ball, interval: number): void;
  /** interval 0 means the match is not moving. */
  wait(colors: { batting: string[]; bowling: string[] }, interval: number): void;
  cheer(level: number): void;
  resize(): void;
  run(on: boolean): void;
  dispose(): void;
}
