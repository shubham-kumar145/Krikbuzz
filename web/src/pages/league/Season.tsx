// One league season: the champion, totals, points table, top players and records.
import { useState } from 'react';
import { LEAGUE, nameOf, team } from '../../../../shared/teams.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Flag } from '../../ui/art.tsx';
import { Empty, Loading, Problem, Section, Tabs } from '../../ui/ui.tsx';
import { SeasonPick, type Row, type Season, BatTable, BowlTable } from './common.tsx';

export function LeaguePage() {
  useTitle(LEAGUE.name);
  const [season, setSeason] = useState('2026'),
    [tab, setTab] = useState<'bat' | 'bowl' | 'rec'>('bat'),
    [all, setAll] = useState(false);
  const { data: s, error, reload } = useData<Season>(`/seasons/${season}`, 30_000);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1>{LEAGUE.name}</h1>
        <SeasonPick value={season} set={setSeason} />
      </div>
      {error && !s ? (
        <div className="panel">
          <Problem text={error} retry={reload} />
        </div>
      ) : !s ? (
        <div className="panel">
          <Loading rows={9} />
        </div>
      ) : (
        <>
          {s.champion && s.final && (
            <A
              href={`/match/${s.final.id}`}
              className="block rounded-lg overflow-hidden"
              style={{
                background: team(s.champion).colors[0],
                color: s.champion === 'rnh' || s.champion === 'ssl' ? '#13231b' : '#fff',
              }}
            >
              <div className="flex flex-wrap items-center gap-5 p-5 sm:p-7">
                <Flag id={s.champion} className="w-24 sm:w-32 rounded ring-3 ring-white/70" />
                <div>
                  <p className="font-semibold">Champions of {s.season}</p>
                  <p className="font-board font-extrabold leading-none text-[clamp(2.2rem,1.5rem+3vw,4rem)] mt-1">
                    {team(s.champion).name}
                  </p>
                  <p className="mt-2">
                    Final: {s.final.title}. {s.final.result}.
                  </p>
                </div>
              </div>
            </A>
          )}
          <dl className="flex flex-wrap gap-x-10 gap-y-3">
            {(['matches', 'runs', 'wickets', 'fours', 'sixes'] as const).map((k) => (
              <div key={k} className="flex flex-col-reverse">
                <dt className="text-soft">{k === 'matches' ? 'matches played' : k}</dt>
                <dd className="font-board font-extrabold text-4xl leading-none num">
                  {s.stats.totals[k].toLocaleString('en-IN')}
                </dd>
              </div>
            ))}
          </dl>
          <Section title="Points table" side={<span className="text-soft">The top 4 go to the playoffs</span>}>
            <div className="scroll-x" tabIndex={0} role="group" aria-label="Table">
              <table className="grid-table">
                <thead>
                  <tr>
                    <th scope="col">Team</th>
                    <th scope="col">Played</th>
                    <th scope="col">Won</th>
                    <th scope="col">Lost</th>
                    <th scope="col">Tied</th>
                    <th scope="col">
                      <abbr title="Net run rate">NRR</abbr>
                    </th>
                    <th scope="col">Points</th>
                    <th scope="col">Last 5</th>
                  </tr>
                </thead>
                <tbody>
                  {s.table.map((r, i) => (
                    <tr key={r.team} className={i === 3 ? '[&>td]:border-b-2 [&>td]:border-b-leaf' : ''}>
                      <td>
                        <A
                          href={`/team/${r.team}`}
                          className="flex items-center gap-3 font-semibold hover:underline underline-offset-3"
                        >
                          <span className="w-4 text-soft font-normal">{i + 1}</span>
                          <Flag id={r.team} className="w-8" />
                          <span className="max-sm:hidden">{team(r.team).name}</span>
                          <span className="sm:hidden">{team(r.team).short}</span>
                        </A>
                      </td>
                      <td>{r.played}</td>
                      <td>{r.won}</td>
                      <td>{r.lost}</td>
                      <td>{r.tied}</td>
                      <td>
                        {r.nrr > 0 ? '+' : ''}
                        {r.nrr.toFixed(3)}
                      </td>
                      <td>
                        <b className="font-board text-xl">{r.points}</b>
                      </td>
                      <td>
                        <span className="inline-flex gap-1">
                          {r.form.map((f, k) => (
                            <span
                              key={k}
                              className={`grid place-items-center size-6 rounded-sm text-sm font-bold ${f === 'W' ? 'bg-leaf text-white' : f === 'L' ? 'bg-ball/90 text-white' : 'bg-plate text-chalk'}`}
                            >
                              <span aria-hidden="true">{f}</span>
                              <span className="sr-only">{{ W: 'won', L: 'lost', T: 'tied' }[f]}</span>
                            </span>
                          ))}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Section>
          <section className="panel overflow-hidden" aria-label="Player stats">
            <Tabs
              label="Stats"
              idBase="st"
              value={tab}
              onChange={(v) => {
                setTab(v);
                setAll(false);
              }}
              items={[
                ['bat', 'Most runs'],
                ['bowl', 'Most wickets'],
                ['rec', 'Records'],
              ]}
            />
            <div id="st-panel" role="tabpanel" aria-labelledby={`st-${tab}`}>
              {!s.stats.totals.matches ? (
                <Empty>No matches have finished yet.</Empty>
              ) : tab === 'bat' ? (
                <BatTable rows={s.stats.batting.slice(0, all ? 50 : 10)} />
              ) : tab === 'bowl' ? (
                <BowlTable rows={s.stats.bowling.filter((b) => b.wickets).slice(0, all ? 50 : 10)} />
              ) : (
                <Records s={s} />
              )}
              {tab !== 'rec' && !all && (
                <div className="p-3 text-center border-t border-edge/50">
                  <button type="button" className="btn" onClick={() => setAll(true)}>
                    Show the top 50
                  </button>
                </div>
              )}
            </div>
          </section>
        </>
      )}
    </div>
  );
}
function Records({ s }: { s: Season }) {
  const r = s.stats.records,
    Row = ({ href, a, b, c }: { href: string; a: string; b: string; c: string }) => (
      <li>
        <A href={href} className="flex items-baseline gap-3 py-2 border-t border-edge/50 hover:bg-raised/50">
          <b className="font-board text-2xl num w-24 whitespace-nowrap">{a}</b>
          <span className="font-semibold">{b}</span>
          <span className="ml-auto text-soft text-right">{c}</span>
        </A>
      </li>
    );
  return (
    <div className="grid gap-x-10 gap-y-6 p-4 md:grid-cols-2">
      <div>
        <h3 className="mb-2">Highest team scores</h3>
        <ul>
          {r.highest
            .map((t) =>
              Row({
                href: `/match/${t.match}`,
                a: `${t.runs}/${t.wickets}`,
                b: team(t.team).name,
                c: `against ${team(t.against).short}`,
              }),
            )
            .map((x, i) => (
              <span key={i} className="contents">
                {x}
              </span>
            ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2">Lowest scores, all out</h3>
        {r.lowest.length ? (
          <ul>
            {r.lowest.map((t, i) => (
              <span key={i} className="contents">
                {Row({
                  href: `/match/${t.match}`,
                  a: `${t.runs}`,
                  b: team(t.team).name,
                  c: `against ${team(t.against).short}`,
                })}
              </span>
            ))}
          </ul>
        ) : (
          <p className="text-soft">No team has been all out yet.</p>
        )}
      </div>
      <div>
        <h3 className="mb-2">Best batting in a match</h3>
        <ul>
          {r.scores.map((t, i) => (
            <span key={i} className="contents">
              {Row({
                href: `/match/${t.match}`,
                a: `${t.runs}${t.out ? '' : '*'}`,
                b: nameOf(t.id),
                c: `${t.balls} balls`,
              })}
            </span>
          ))}
        </ul>
      </div>
      <div>
        <h3 className="mb-2">Best bowling in a match</h3>
        <ul>
          {r.figures.map((t, i) => (
            <span key={i} className="contents">
              {Row({ href: `/match/${t.match}`, a: `${t.wickets}/${t.runs}`, b: nameOf(t.id), c: `${t.overs} overs` })}
            </span>
          ))}
        </ul>
      </div>
    </div>
  );
}
