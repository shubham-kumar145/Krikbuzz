// Types used by both the server and the website.
export type ExtraKind = 'wide' | 'noball' | 'bye' | 'legbye';
export type WicketKind = 'bowled' | 'caught' | 'lbw' | 'runout' | 'stumped';
export type Bucket = '0-5' | '6-10' | '11+';
export const BUCKETS: Bucket[] = ['0-5', '6-10', '11+'];

export type Length = 'yorker' | 'full' | 'good' | 'short' | 'bouncer';
export type LineKind = 'wide' | 'off' | 'stumps' | 'leg';
/** Where the ball bounced. x: metres from middle stump, plus = the batter's off side. z: metres in front of the batter's stumps. */
export interface Pitch { line: LineKind; length: Length; x: number; z: number }

export interface Line { en: string; hi: string; by: 'ai' | 'code' }

/** One delivery. This is exactly what is saved in MongoDB and sent to every fan. */
export interface Ball {
  type: 'ball';
  matchId: string;
  seq: number;            // goes up by 1 for every ball of this match, and never resets
  loop: number;           // the demo match repeats; each repeat is a new loop
  innings: 1 | 2;
  over: number;           // starts at 1
  ball: number;           // legal ball number in this over (a wide keeps the same number)
  legal: boolean;         // wides and no-balls are not legal balls
  batting: string;        // team id
  bowling: string;
  striker: string;        // player ids
  nonStriker: string;
  bowler: string;
  runs: number;           // total runs from this ball
  batRuns: number;        // runs that belong to the batter
  extra: { kind: ExtraKind; runs: number } | null;
  wicket: { kind: WicketKind; out: string; fielder: string | null } | null;
  freeHit: boolean;
  shot: { name: string; region: string; angle: number; air: boolean }; // drives the 3D stadium
  pitch?: Pitch;          // where the ball landed. Balls saved before this was added don't have it
  score: { runs: number; wickets: number; legal: number };             // team score after this ball
  line: Line;             // one line of commentary
  at: number;             // server time in ms
}

export type MatchStatus = 'live' | 'upcoming' | 'completed';

export interface MatchInfo {
  id: string;
  status: MatchStatus;
  title: string;
  season: string | null;
  stage: string;
  venue: string;
  startsAt: number;
  nextAt?: number | null;                  // demo only: when the next match starts, after the celebration and the break
  teams: [string | null, string | null];   // null = decided later (playoffs)
  slots?: [string, string];                 // text to show while a team is null
  batFirst: string | null;
  scores: { team: string; runs: number; wickets: number; legal: number }[];
  result: string | null;
  winner: string | null;
  star: string | null;                      // player of the match
  loop: number;
  loopStartSeq: number;                     // first seq of the current loop
  lastSeq: number;
  now: { innings: number; over: number };   // the over that has already started
  interval: number;                         // ms between balls
  paused: boolean;
}

export interface Summary {
  matchId: string; loop: number; innings: number; team: string;
  text: string; by: 'ai' | 'code';
  highlights: { seq: number; title: string }[];
}
