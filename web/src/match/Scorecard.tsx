import { useState } from 'react';
import { extrasTotal, overs, runRate, strikeRate, type Card, type Innings } from '../../../shared/scoring.ts';
import { nameOf, squad, tagOf, team } from '../../../shared/teams.ts';
import { Flag } from '../ui/art.tsx';
import { Empty, PlayerLink } from '../ui/ui.tsx';

export function Scorecard({ card }: { card: Card }) {
  const [pick, setPick] = useState<number | null>(null);
  if (!card.innings.length) return <Empty>The scorecard starts with the first ball.</Empty>;
  const i = Math.min(pick ?? card.innings.length - 1, card.innings.length - 1),
    inn = card.innings[i];
  return (
    <div>
      <div className="flex flex-wrap gap-2 p-4" role="group" aria-label="Innings">
        {card.innings.map((x, k) => (
          <button
            key={k}
            type="button"
            aria-pressed={k === i}
            onClick={() => setPick(k)}
            className={`flex items-center gap-2.5 min-h-12 px-3 rounded ${k === i ? 'bg-leaf text-white [&_.text-soft]:text-white/80' : 'bg-white ring-1 ring-edge hover:bg-raised'}`}
          >
            <Flag id={x.batting} className="w-8" />
            <span className="font-semibold">{team(x.batting).short}</span>
            <b className="font-board text-2xl num">
              {x.runs}/{x.wickets}
            </b>
            <span className="text-soft num">({overs(x.legal)})</span>
          </button>
        ))}
      </div>
      <Table inn={inn} />
    </div>
  );
}
function Table({ inn }: { inn: Innings }) {
  const rest = squad(inn.batting).filter((p) => !inn.batters.some((b) => b.id === p.id)),
    e = inn.extras;
  return (
    <>
      <div className="scroll-x" tabIndex={0} role="group" aria-label="Table">
        <table className="grid-table">
          <caption className="sr-only">{team(inn.batting).name} batting</caption>
          <thead>
            <tr>
              <th scope="col">Batter</th>
              <th scope="col">
                <abbr title="Runs">R</abbr>
              </th>
              <th scope="col">
                <abbr title="Balls">B</abbr>
              </th>
              <th scope="col">4s</th>
              <th scope="col">6s</th>
              <th scope="col">
                <abbr title="Strike rate">SR</abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            {inn.batters.map((b) => (
              <tr key={b.id}>
                <td>
                  <PlayerLink id={b.id} tag className="font-semibold" />
                  {!b.how && !inn.done && b.id === inn.striker && <span className="text-leaf"> on strike</span>}
                  <span className="block text-soft text-[0.92rem]">{b.how ?? 'not out'}</span>
                </td>
                <td>
                  <b className="font-board text-xl">{b.runs}</b>
                </td>
                <td>{b.balls}</td>
                <td>{b.fours}</td>
                <td>{b.sixes}</td>
                <td>{b.balls ? strikeRate(b.runs, b.balls).toFixed(1) : '-'}</td>
              </tr>
            ))}
            <tr>
              <td>
                Extras
                <span className="block text-soft text-[0.92rem]">
                  {e.wide} wide, {e.noball} no-ball, {e.bye} bye, {e.legbye} leg bye
                </span>
              </td>
              <td>
                <b className="font-board text-xl">{extrasTotal(inn)}</b>
              </td>
              <td colSpan={4} />
            </tr>
            <tr className="bg-raised">
              <td className="font-semibold">Total</td>
              <td>
                <b className="font-board text-xl">
                  {inn.runs}/{inn.wickets}
                </b>
              </td>
              <td colSpan={4}>
                {overs(inn.legal)} overs, {runRate(inn.runs, inn.legal).toFixed(2)} an over
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      {rest.length > 0 && (
        <p className="px-4 py-3 border-t border-edge/50">
          <span className="text-soft">{inn.done ? 'Did not bat: ' : 'Yet to bat: '}</span>
          {rest.map((p) => p.name + tagOf(p.id)).join(', ')}
        </p>
      )}
      <div className="scroll-x mt-3" tabIndex={0} role="group" aria-label="Table">
        <table className="grid-table">
          <caption className="sr-only">{team(inn.bowling).name} bowling</caption>
          <thead>
            <tr>
              <th scope="col">Bowler</th>
              <th scope="col">
                <abbr title="Overs">O</abbr>
              </th>
              <th scope="col">
                <abbr title="Maidens">M</abbr>
              </th>
              <th scope="col">
                <abbr title="Runs">R</abbr>
              </th>
              <th scope="col">
                <abbr title="Wickets">W</abbr>
              </th>
              <th scope="col">
                <abbr title="Economy, runs per over">Econ</abbr>
              </th>
            </tr>
          </thead>
          <tbody>
            {inn.bowlers.map((b) => (
              <tr key={b.id}>
                <td>
                  <PlayerLink id={b.id} tag className="font-semibold" />
                </td>
                <td>{overs(b.legal)}</td>
                <td>{b.maidens}</td>
                <td>{b.runs}</td>
                <td>
                  <b className="font-board text-xl">{b.wickets}</b>
                </td>
                <td>{b.legal ? runRate(b.runs, b.legal).toFixed(2) : '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {inn.falls.length > 0 && (
        <div className="p-4">
          <h3>Fall of wickets</h3>
          <ol className="mt-2 grid gap-x-6 gap-y-1 sm:grid-cols-2 num">
            {inn.falls.map((f) => (
              <li key={f.wicket} className="flex gap-3">
                <b className="w-16">
                  {f.runs}/{f.wicket}
                </b>
                <span>{nameOf(f.out)}</span>
                <span className="ml-auto text-soft">{overs(f.legal)} overs</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </>
  );
}
