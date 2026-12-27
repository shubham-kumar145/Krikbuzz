// Series: the always-live matches and each league season, with playoffs and quick links.
import { isAlways, LEAGUE, team, TEAMS } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Icon } from '../../ui/art.tsx';
import { dayYear } from '../../ui/ui.tsx';
import { PageHead, type Season } from '../League.tsx';
import { SEASONS, href, playoff, Crest, FormatTag, scoreOf, useMatches, Wait, LiveNow } from './common.tsx';

function SeasonCard({ season, list }: { season: string; list: MatchInfo[] }) {
  const { data: s } = useData<Season>(`/seasons/${season}`);
  const done = list.filter((m) => m.status === 'completed').length,
    first = list[0],
    last = list.at(-1),
    offs = list.filter(playoff);
  return (
    <section className="panel overflow-hidden">
      <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5">
        <div>
          <h2>
            {LEAGUE.name} {season}
          </h2>
          <p className="text-soft text-[0.93rem] mt-1 flex items-center gap-2 flex-wrap">
            <FormatTag /> League · {TEAMS.length} teams · {list.length} matches
            {first && last ? ` · ${dayYear(first.startsAt)} to ${dayYear(last.startsAt)}` : ''}
          </p>
        </div>
        {s?.champion ? (
          <span className="flex items-center gap-2 rounded-full bg-[#fff4d1] text-[#6b4a00] px-3 py-1.5 font-semibold text-[0.92rem]">
            🏆 Champions: {team(s.champion).name}
          </span>
        ) : (
          <span className="rounded-full bg-raised text-leaf px-3 py-1.5 font-semibold text-[0.92rem]">
            {done < list.length ? 'In progress' : 'Finished'}
          </span>
        )}
      </div>
      <div className="px-5 mt-4">
        <div className="flex justify-between text-[0.85rem] text-soft num">
          <span>
            {done} of {list.length} played
          </span>
          <span>{list.length ? Math.round((done / list.length) * 100) : 0}%</span>
        </div>
        <div className="h-2 mt-1 rounded-full bg-edge overflow-hidden">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[#22c97c] to-leaf"
            style={{ width: `${list.length ? (done / list.length) * 100 : 0}%` }}
          />
        </div>
      </div>
      {offs.length > 0 && (
        <div className="px-5 mt-5">
          <h3 className="text-[1.05rem]">Playoffs</h3>
          <ul className="grid gap-2 mt-2 sm:grid-cols-2">
            {offs.map((m) => (
              <li key={m.id}>
                <A href={href(m)} className="block rounded-xl ring-1 ring-edge px-3 py-2.5 hover:bg-raised/60 h-full">
                  <span className="text-soft text-[0.82rem] font-bold uppercase tracking-wide">{m.stage}</span>
                  {m.teams.map((t, i) => {
                    const sc = scoreOf(m, t);
                    return (
                      <span
                        key={i}
                        className={`flex items-center gap-2 mt-1 ${m.winner && m.winner !== t ? 'text-soft' : 'font-semibold'}`}
                      >
                        <Crest id={t} size="size-6" />
                        <span className="truncate">{t ? team(t).short : m.slots?.[i]}</span>
                        {t && m.winner === t && <span className="text-leaf text-sm">✓</span>}
                        {sc && (
                          <span className="ml-auto num">
                            {sc.runs}/{sc.wickets}
                          </span>
                        )}
                      </span>
                    );
                  })}
                </A>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-3 p-5 pt-6">
        {(
          [
            ['Points table', 'Standings, net run rate and form', '/points', 'table', '#22c97c'],
            ['Schedule', 'Every fixture and result, by month', '/schedule', 'calendar', '#60a5fa'],
            ['Stats and records', 'Top scorers, wicket takers, records', '/league', 'stats', '#f59e0b'],
          ] as const
        ).map(([t, d, h, ic, c]) => (
          <A
            key={h}
            href={h}
            className="card-hover group flex items-center gap-3 rounded-2xl ring-1 ring-edge bg-board/60 p-3.5"
          >
            <span
              className="grid place-items-center size-11 shrink-0 rounded-xl text-white shadow"
              style={{ background: `linear-gradient(135deg, ${c}, color-mix(in srgb, ${c} 60%, #000))` }}
            >
              <Icon name={ic} className="size-5.5" />
            </span>
            <span className="min-w-0 grow">
              <b className="block">{t}</b>
              <span className="block text-soft text-[0.85rem] leading-snug">{d}</span>
            </span>
            <span aria-hidden="true" className="text-soft text-xl transition-transform group-hover:translate-x-1">
              →
            </span>
          </A>
        ))}
      </div>
    </section>
  );
}
export function SeriesPage() {
  useTitle('Series');
  const { data, error, reload } = useMatches();
  return (
    <div className="grid gap-5">
      <PageHead title="Series" text="The always-live match and every league season, with playoffs and champions." />
      {!data ? (
        <Wait error={error} reload={reload} />
      ) : (
        <>
          <LiveNow list={data.matches.filter((m) => isAlways(m.id))} />
          {SEASONS.map((s) => (
            <SeasonCard
              key={s}
              season={s}
              list={data.matches.filter((m) => m.season === s).sort((a, b) => a.startsAt - b.startsAt)}
            />
          ))}
        </>
      )}
    </div>
  );
}
