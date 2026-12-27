// Schedule: every league fixture by month, with the next match up top.
import { useMemo, useState, type ReactNode } from 'react';
import { overs } from '../../../../shared/scoring.ts';
import { isAlways, LEAGUE, team, TEAMS } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { A, useTitle } from '../../lib/hooks.tsx';
import { clock, Empty } from '../../ui/ui.tsx';
import { PageHead, SeasonPick } from '../League.tsx';
import { href, playoff, Crest, scoreOf, useMatches, dayName, Panel, Wait, LiveNow, DateTile } from './common.tsx';

export function SchedulePage() {
  useTitle('Schedule');
  const { data, error, reload } = useMatches(),
    [season, setSeason] = useState('2026'),
    [teamId, setTeam] = useState(''),
    [show, setShow] = useState<'all' | 'upcoming' | 'completed'>('all');
  const all = useMemo(
    () =>
      (data?.matches ?? [])
        .filter((m) => m.season === season && (!teamId || m.teams.includes(teamId)))
        .sort((a, b) => a.startsAt - b.startsAt),
    [data, season, teamId],
  );
  const list = all.filter((m) => show === 'all' || m.status === show),
    next = all.find((m) => m.status === 'upcoming');
  const months: { name: string; list: MatchInfo[] }[] = [];
  for (const m of list) {
    const n = new Date(m.startsAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' });
    if (months.at(-1)?.name === n) months.at(-1)!.list.push(m);
    else months.push({ name: n, list: [m] });
  }
  const played = all.filter((m) => m.status === 'completed').length;
  return (
    <div className="grid gap-5">
      <PageHead
        title="Schedule"
        text={`Every ${LEAGUE.name} fixture, with the time, ground and result.`}
        side={<SeasonPick value={season} set={setSeason} />}
      />
      {data && <LiveNow list={data.matches.filter((m) => isAlways(m.id))} />}
      {next && show !== 'completed' && (
        <A href={href(next)} className="panel card-hover overflow-hidden block">
          <div className="band px-5 sm:px-7 py-5 flex flex-wrap items-center gap-x-8 gap-y-4">
            <div>
              <p className="text-[0.75rem] font-bold uppercase tracking-[0.2em] text-white/70">
                Next up · {next.stage}
              </p>
              <p className="font-board font-extrabold text-3xl mt-1">
                {dayName(next.startsAt)}, {clock(next.startsAt)}
              </p>
              <p className="text-white/75 text-[0.92rem] mt-0.5">📍 {next.venue}</p>
            </div>
            <div className="flex items-center gap-4 sm:ml-auto">
              {next.teams
                .map((t, i) => (
                  <span key={i} className={`flex items-center gap-3 ${i ? 'flex-row-reverse text-right' : ''}`}>
                    <Crest id={t} size="size-14" />
                    <b className="font-board text-2xl leading-none">
                      {t ? team(t).short : '?'}
                      <span className="block font-sans font-normal text-[0.8rem] text-white/70 max-sm:hidden">
                        {t ? team(t).name : next.slots?.[i]}
                      </span>
                    </b>
                  </span>
                ))
                .reduce<ReactNode[]>(
                  (a, x, i) =>
                    i
                      ? [
                          ...a,
                          <span
                            key="v"
                            className="rounded-full bg-white/15 ring-1 ring-white/25 px-2.5 py-1 font-bold text-[0.85rem]"
                          >
                            VS
                          </span>,
                          x,
                        ]
                      : [x],
                  [],
                )}
            </div>
          </div>
        </A>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <div role="radiogroup" aria-label="Show" className="flex rounded-full bg-plate ring-1 ring-edge p-1">
          {(
            [
              ['all', 'All'],
              ['upcoming', 'Coming up'],
              ['completed', 'Results'],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              type="button"
              role="radio"
              aria-checked={show === k}
              onClick={() => setShow(k)}
              className={`min-h-9 px-4 rounded-full font-semibold text-[0.95rem] ${show === k ? 'mint shadow' : 'text-soft hover:text-chalk'}`}
            >
              {t}
            </button>
          ))}
        </div>
        <label>
          <span className="sr-only">Team</span>
          <select
            className="field !w-auto !rounded-full !min-h-11"
            value={teamId}
            onChange={(e) => setTeam(e.target.value)}
          >
            <option value="">All teams</option>
            {TEAMS.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </select>
        </label>
        <span className="ml-auto flex items-center gap-3 text-soft text-[0.9rem] num">
          <span>
            {played} of {all.length} played
          </span>
          <span className="w-28 h-2 rounded-full bg-edge overflow-hidden">
            <span
              className="block h-full rounded-full bg-gradient-to-r from-[#22c97c] to-leaf"
              style={{ width: `${all.length ? (played / all.length) * 100 : 0}%` }}
            />
          </span>
        </span>
      </div>
      {!data ? (
        <Wait error={error} reload={reload} rows={9} />
      ) : !list.length ? (
        <Panel>
          <Empty>No fixtures for this choice.</Empty>
        </Panel>
      ) : (
        months.map((g) => (
          <section key={g.name} aria-label={g.name}>
            <h2 className="!text-2xl mb-3 flex items-baseline gap-3">
              {g.name}
              <span className="font-sans font-normal text-soft text-[0.9rem]">{g.list.length} matches</span>
              <span className="grow h-px bg-edge self-center" aria-hidden="true" />
            </h2>
            <ul className="grid gap-2.5">
              {g.list.map((m) => {
                const done = m.status === 'completed',
                  isNext = m === next;
                return (
                  <li key={m.id}>
                    <A
                      href={href(m)}
                      className={`panel card-hover flex items-center gap-3 sm:gap-5 p-3 sm:pr-5 border-l-4 ${done ? '!border-l-leaf' : isNext ? '!border-l-live' : '!border-l-[#60a5fa]'}`}
                    >
                      <DateTile t={m.startsAt} on={isNext} />
                      <span className="min-w-0 grow grid gap-1.5">
                        <span className="flex items-center gap-2 text-[0.82rem] text-soft">
                          <span
                            className={`rounded px-1.5 py-px font-bold uppercase tracking-wide text-[0.7rem] ${playoff(m) ? 'bg-[#fff4d1] text-[#6b4a00]' : 'bg-plate ring-1 ring-edge'}`}
                          >
                            {m.stage}
                          </span>
                          <span>{clock(m.startsAt)}</span>
                          <span className="truncate max-sm:hidden">· 📍 {m.venue}</span>
                        </span>
                        <span className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 sm:gap-3 max-w-xl">
                          {[0, 1].map((i) => {
                            const t = m.teams[i],
                              sc = scoreOf(m, t),
                              lost = m.winner && m.winner !== t;
                            const side = (
                              <span
                                key={i}
                                className={`flex items-center gap-2 min-w-0 ${i ? 'flex-row-reverse text-right' : ''} ${lost ? 'opacity-60' : ''}`}
                              >
                                <Crest id={t} />
                                <span className="min-w-0">
                                  <b className="block truncate">{t ? team(t).short : m.slots?.[i]}</b>
                                  {sc && (
                                    <span className="block num text-[0.85rem] text-soft">
                                      {sc.runs}/{sc.wickets} <span className="text-[0.75rem]">({overs(sc.legal)})</span>
                                    </span>
                                  )}
                                </span>
                              </span>
                            );
                            return i
                              ? [
                                  <span key="v" className="text-soft text-[0.75rem] font-bold">
                                    VS
                                  </span>,
                                  side,
                                ]
                              : side;
                          })}
                        </span>
                      </span>
                      <span className="shrink-0 text-right text-[0.9rem] max-w-44 max-sm:hidden">
                        {done ? (
                          <span className="text-leaf font-semibold">{m.result}</span>
                        ) : (
                          <span className="rounded-full bg-[color-mix(in_srgb,#60a5fa_16%,transparent)] text-info px-3 py-1 font-semibold">
                            Coming up
                          </span>
                        )}
                      </span>
                    </A>
                  </li>
                );
              })}
            </ul>
          </section>
        ))
      )}
    </div>
  );
}
