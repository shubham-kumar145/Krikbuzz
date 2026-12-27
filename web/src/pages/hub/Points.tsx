// Points table for a season.
import { useState } from 'react';
import { LEAGUE, team } from '../../../../shared/teams.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { PageHead, SeasonPick, type Row, type Season } from '../League.tsx';
import { href, Crest, Wait } from './common.tsx';

const FORM = { W: 'bg-leaf text-white', L: 'bg-ball text-white', T: 'bg-amber-200 text-chalk' } as Record<
  string,
  string
>;
export function PointsPage() {
  useTitle('Points table');
  const [season, setSeason] = useState('2026'),
    { data: s, error, reload } = useData<Season>(`/seasons/${season}`, 30_000);
  return (
    <div className="grid gap-5">
      <PageHead
        title="Points table"
        text={`${LEAGUE.name}: two points for a win, one for a tie. The top four go to the playoffs.`}
        side={<SeasonPick value={season} set={setSeason} />}
      />
      {!s ? (
        <Wait error={error} reload={reload} rows={9} />
      ) : (
        <section className="panel overflow-hidden">
          <div className="scroll-x" tabIndex={0} role="group" aria-label="Points table">
            <table className="grid-table">
              <thead>
                <tr>
                  <th scope="col" className="!text-left w-10">
                    #
                  </th>
                  <th scope="col" className="!text-left">
                    Team
                  </th>
                  <th scope="col">P</th>
                  <th scope="col">W</th>
                  <th scope="col">L</th>
                  <th scope="col">T</th>
                  <th scope="col">Pts</th>
                  <th scope="col">
                    <abbr title="Net run rate">NRR</abbr>
                  </th>
                  <th scope="col" className="!text-left max-sm:hidden">
                    Form
                  </th>
                </tr>
              </thead>
              <tbody>
                {s.table.map((r: Row, i) => (
                  <tr key={r.team} className={i < 4 ? 'bg-[color-mix(in_srgb,var(--color-leaf)_7%,transparent)]' : ''}>
                    <td className="!text-left text-soft">{i + 1}</td>
                    <td className="!text-left">
                      <A
                        href={`/team/${r.team}`}
                        className="flex items-center gap-3 font-semibold hover:underline underline-offset-3"
                      >
                        <Crest id={r.team} />
                        <span className="max-sm:hidden">{team(r.team).name}</span>
                        <span className="sm:hidden">{team(r.team).short}</span>
                        {s.champion === r.team && <span title="Champions">🏆</span>}
                      </A>
                    </td>
                    <td>{r.played}</td>
                    <td>{r.won}</td>
                    <td>{r.lost}</td>
                    <td>{r.tied}</td>
                    <td>
                      <b>{r.points}</b>
                    </td>
                    <td className={r.nrr >= 0 ? 'text-leaf' : 'text-alarm'}>
                      {r.nrr >= 0 ? '+' : ''}
                      {r.nrr.toFixed(3)}
                    </td>
                    <td className="!text-left max-sm:hidden">
                      <span className="flex gap-1">
                        {r.form.map((f, k) => (
                          <span
                            key={k}
                            className={`grid place-items-center size-6 rounded text-[0.72rem] font-bold ${FORM[f] ?? 'bg-plate'}`}
                          >
                            {f}
                          </span>
                        ))}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="px-4 py-3 text-soft text-[0.88rem] border-t border-edge">
            Top 4 (shaded) go to the playoffs. NRR = runs per over scored, minus runs per over given away. Form shows
            the last five games, newest on the right.
          </p>
        </section>
      )}
    </div>
  );
}
