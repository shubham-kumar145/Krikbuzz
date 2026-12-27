// Pieces shared by the league pages: the season picker, page titles, stat types and the batting and bowling tables.
import { player as playerOf, team } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { Jersey } from '../../ui/art.tsx';
import { PlayerLink } from '../../ui/ui.tsx';

export const SEASONS = ['2026', '2025'];
export const SeasonPick = ({ value, set }: { value: string; set(s: string): void }) => (
  <div role="group" aria-label="Season" className="flex gap-1">
    {SEASONS.map((s) => (
      <button
        key={s}
        type="button"
        aria-pressed={s === value}
        onClick={() => set(s)}
        className={`min-h-10 px-4 rounded-full font-board font-bold text-xl num ${s === value ? 'bg-leaf text-white' : 'bg-white ring-1 ring-edge hover:bg-raised'}`}
      >
        {s}
      </button>
    ))}
  </div>
);

/** The title block at the top of a page. */
export const PageHead = ({ title, text, side }: { title: string; text?: string; side?: React.ReactNode }) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1>{title}</h1>
      {text && <p className="text-soft mt-1 text-[1.05rem]">{text}</p>}
    </div>
    {side}
  </div>
);
export interface Row {
  team: string;
  played: number;
  won: number;
  lost: number;
  tied: number;
  points: number;
  nrr: number;
  form: string[];
}
export interface Bat {
  id: string;
  innings: number;
  runs: number;
  balls: number;
  outs: number;
  fours: number;
  sixes: number;
  high: number;
  highOut: boolean;
  fifties: number;
  hundreds: number;
  average: number | null;
  strikeRate: number;
}
export interface Bowl {
  id: string;
  innings: number;
  overs: string;
  legal: number;
  runs: number;
  wickets: number;
  dots: number;
  fours: number;
  fives?: number;
  average: number | null;
  economy: number;
  best: string;
}
export interface Season {
  season: string;
  name: string;
  champion: string | null;
  final: MatchInfo | null;
  table: Row[];
  stats: {
    totals: Record<'matches' | 'runs' | 'wickets' | 'fours' | 'sixes', number>;
    batting: Bat[];
    bowling: Bowl[];
    records: {
      highest: Total[];
      lowest: Total[];
      scores: { id: string; runs: number; balls: number; out: boolean; match: string }[];
      figures: { id: string; wickets: number; runs: number; overs: string; match: string }[];
    };
  };
}
export interface Total {
  team: string;
  against: string;
  runs: number;
  wickets: number;
  overs: string;
  match: string;
}

export const Who = ({ id, n }: { id: string; n?: number }) => (
  <span className="flex items-center gap-2.5">
    {n && <span className="w-5 text-soft">{n}</span>}
    <Jersey player={playerOf(id)} teamId={playerOf(id).team} className="w-9" />
    <span>
      <PlayerLink id={id} className="font-semibold" />
      <span className="block text-soft text-[0.92rem]">{team(playerOf(id).team).name}</span>
    </span>
  </span>
);
export const BatTable = ({ rows }: { rows: Bat[] }) => (
  <div className="scroll-x" tabIndex={0} role="group" aria-label="Table">
    <table className="grid-table">
      <thead>
        <tr>
          <th scope="col">Batter</th>
          <th scope="col">Runs</th>
          <th scope="col">Innings</th>
          <th scope="col">Highest</th>
          <th scope="col">Average</th>
          <th scope="col">Strike rate</th>
          <th scope="col">50s</th>
          <th scope="col">100s</th>
          <th scope="col">Fours</th>
          <th scope="col">Sixes</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b, i) => (
          <tr key={b.id}>
            <td>
              <Who id={b.id} n={i + 1} />
            </td>
            <td>
              <b className="font-board text-xl">{b.runs}</b>
            </td>
            <td>{b.innings}</td>
            <td>
              {b.high}
              {b.highOut ? '' : '*'}
            </td>
            <td>{b.average?.toFixed(2) ?? '-'}</td>
            <td>{b.strikeRate.toFixed(1)}</td>
            <td>{b.fifties}</td>
            <td>{b.hundreds}</td>
            <td>{b.fours}</td>
            <td>{b.sixes}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
export const BowlTable = ({ rows }: { rows: Bowl[] }) => (
  <div className="scroll-x" tabIndex={0} role="group" aria-label="Table">
    <table className="grid-table">
      <thead>
        <tr>
          <th scope="col">Bowler</th>
          <th scope="col">Wickets</th>
          <th scope="col">Innings</th>
          <th scope="col">Overs</th>
          <th scope="col">Runs</th>
          <th scope="col">Best</th>
          <th scope="col">Average</th>
          <th scope="col">Economy</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((b, i) => (
          <tr key={b.id}>
            <td>
              <Who id={b.id} n={i + 1} />
            </td>
            <td>
              <b className="font-board text-xl">{b.wickets}</b>
            </td>
            <td>{b.innings}</td>
            <td>{b.overs}</td>
            <td>{b.runs}</td>
            <td>{b.best}</td>
            <td>{b.average?.toFixed(2) ?? '-'}</td>
            <td>{b.economy.toFixed(2)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);
