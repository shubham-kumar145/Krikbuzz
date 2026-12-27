// Matches: every match with filters, a search box and groups by month.
import { useMemo, useState } from 'react';
import { isAlways, LEAGUE, team, TEAMS } from '../../../../shared/teams.ts';
import { useMatches } from '../hub/common.tsx';
import type { MatchInfo } from '../../../../shared/types.ts';
import { A, useData, useSession, useTitle } from '../../lib/hooks.tsx';
import { Empty, Loading, MatchCard, Problem } from '../../ui/ui.tsx';
import { SEASONS } from './common.tsx';

export function MatchesPage() {
  useTitle('Matches');
  const { data, error, reload } = useMatches(),
    { config } = useSession();
  const [status, setStatus] = useState(''),
    [teamId, setTeam] = useState(''),
    [season, setSeason] = useState(''),
    [stage, setStage] = useState(''),
    [q, setQ] = useState(''),
    [count, setCount] = useState(24);
  const all = data?.matches ?? [];
  const list = useMemo(() => {
    const words = q.trim().toLowerCase();
    return all.filter(
      (m) =>
        (!status || m.status === status) &&
        (!teamId || m.teams.includes(teamId)) &&
        (!season || (season === 'live' ? isAlways(m.id) : m.season === season)) &&
        (!stage ||
          (stage === 'playoffs' ? !m.stage.startsWith('Match') && !isAlways(m.id) : m.stage.startsWith('Match'))) &&
        (!words ||
          [
            m.venue,
            m.stage,
            m.season ?? 'krikbuzz t20 live',
            ...m.teams.flatMap((t) => (t ? [team(t).name, team(t).short] : [])),
          ]
            .join(' ')
            .toLowerCase()
            .includes(words)),
    );
  }, [all, status, teamId, season, stage, q]);
  const groups: { day: string; list: MatchInfo[] }[] = [];
  for (const m of list.slice(0, count)) {
    const d =
      m.status === 'live'
        ? 'Live now'
        : `${m.status === 'upcoming' ? 'Coming up' : 'Results'} · ${new Date(m.startsAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}`;
    if (groups.at(-1)?.day === d) groups.at(-1)!.list.push(m);
    else groups.push({ day: d, list: [m] });
  }
  const live = all.filter((m) => m.status === 'live').length,
    up = all.filter((m) => m.status === 'upcoming').length,
    busy = status || teamId || season || stage || q;
  const Pick = ({
    label,
    value,
    set,
    items,
  }: {
    label: string;
    value: string;
    set(v: string): void;
    items: [string, string][];
  }) => (
    <label className="grid gap-1">
      <span className="text-[0.78rem] font-bold uppercase tracking-wide text-soft">{label}</span>
      <select
        className="field !min-h-10 !py-1.5"
        value={value}
        onChange={(e) => {
          set(e.target.value);
          setCount(24);
        }}
      >
        <option value="">All</option>
        {items.map(([k, t]) => (
          <option key={k} value={k}>
            {t}
          </option>
        ))}
      </select>
    </label>
  );
  return (
    <div className="grid gap-5">
      <section className="panel px-5 sm:px-7 py-6 bg-[linear-gradient(120deg,color-mix(in_srgb,var(--color-leaf)_12%,transparent),transparent_60%)]">
        <p className="text-leaf text-[0.78rem] font-bold uppercase tracking-[0.2em]">Krikbuzz Live · match centre</p>
        <h1 className="mt-1">Every match. Every season. Live.</h1>
        <p className="text-soft mt-2 max-w-[62ch]">
          {all.length} matches: {live} live now{up ? `, ${up} coming up` : ''}, and every result from the {LEAGUE.name}.
          Watch any of them in the 3D stadium.
        </p>
      </section>
      <div className="grid gap-5 lg:grid-cols-[15.5rem_1fr] items-start">
        <aside className="panel p-4 grid gap-3 lg:sticky lg:top-24" aria-label="Filters">
          <h2 className="!text-xl">Filters</h2>
          <Pick
            label="Status"
            value={status}
            set={setStatus}
            items={[
              ['live', 'Live'],
              ['upcoming', 'Coming up'],
              ['completed', 'Results'],
            ]}
          />
          <Pick
            label="Series"
            value={season}
            set={setSeason}
            items={[
              ['live', 'Krikbuzz T20 Live'],
              ...SEASONS.map((x): [string, string] => [x, `${LEAGUE.short} ${x}`]),
            ]}
          />
          <Pick label="Team" value={teamId} set={setTeam} items={TEAMS.map((t): [string, string] => [t.id, t.name])} />
          <Pick
            label="Stage"
            value={stage}
            set={setStage}
            items={[
              ['league', 'League games'],
              ['playoffs', 'Playoffs'],
            ]}
          />
          <button
            type="button"
            className="btn btn-line"
            disabled={!busy}
            onClick={() => {
              setStatus('');
              setTeam('');
              setSeason('');
              setStage('');
              setQ('');
              setCount(24);
            }}
          >
            Clear filters
          </button>
          <A
            href="/"
            className="mt-1 block rounded-xl p-4 text-white bg-[linear-gradient(135deg,#0b5c88,#0a3d5c)] shadow-md hover:brightness-110"
          >
            <span className="text-[0.72rem] font-bold uppercase tracking-[0.15em] text-white/70">Always live</span>
            <b className="block font-board text-2xl leading-tight mt-1">Never miss a ball.</b>
            <span className="text-[0.88rem] text-white/80">The live match plays all day, with the 3D stadium.</span>
          </A>
        </aside>
        <div className="grid gap-4 min-w-0">
          <label className="relative">
            <span className="sr-only">Search matches</span>
            <input
              type="search"
              className="field !rounded-xl !pl-10 !min-h-12"
              placeholder="Search teams, grounds, stages…"
              value={q}
              onChange={(e) => {
                setQ(e.target.value);
                setCount(24);
              }}
            />
            <svg
              viewBox="0 0 24 24"
              className="size-5 absolute left-3 top-1/2 -translate-y-1/2 text-soft"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <circle cx="11" cy="11" r="7" />
              <path d="m20 20-4-4" />
            </svg>
          </label>
          {error && !data ? (
            <div className="panel">
              <Problem text={error} retry={reload} />
            </div>
          ) : !data ? (
            <div className="panel">
              <Loading />
            </div>
          ) : !list.length ? (
            <div className="panel">
              <Empty>
                {config && !config.seasonsReady
                  ? 'The league is being set up. This takes a few seconds after the first start.'
                  : 'No matches fit these filters.'}
              </Empty>
            </div>
          ) : (
            groups.map((g) => (
              <section key={g.day + g.list[0].id} aria-label={g.day}>
                <h2 className="!text-xl mb-2.5 flex items-baseline gap-2">
                  {g.day === 'Live now' && (
                    <span className="size-2.5 rounded-full bg-ball pulse self-center" aria-hidden="true" />
                  )}
                  {g.day}{' '}
                  <span className="font-sans font-normal text-soft text-[0.9rem]">
                    {g.list.length} match{g.list.length === 1 ? '' : 'es'}
                  </span>
                </h2>
                <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                  {g.list.map((m) => (
                    <li key={m.id}>
                      <MatchCard m={m} />
                    </li>
                  ))}
                </ul>
              </section>
            ))
          )}
          {list.length > count && (
            <div className="text-center">
              <button type="button" className="btn btn-line !rounded-full !px-6" onClick={() => setCount(count + 24)}>
                Show more
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
