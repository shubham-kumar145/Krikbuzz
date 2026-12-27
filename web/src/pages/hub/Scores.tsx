// Live Scores: every live match, recent results and what is coming up, grouped by series.
import { useState } from 'react';
import { overs, runRate } from '../../../../shared/scoring.ts';
import { ALWAYS, isAlways, team } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { A, useTitle } from '../../lib/hooks.tsx';
import { Icon } from '../../ui/art.tsx';
import { clock, day, Empty } from '../../ui/ui.tsx';
import { href, seriesOf, Crest, FormatTag, scoreOf, useMatches, Panel, Wait } from './common.tsx';

/** One match in a series box: teams with scores, what is happening, and quick links. */
function ScoreRow({ m }: { m: MatchInfo }) {
  const live = m.status === 'live',
    cur = m.scores.at(-1);
  return (
    <div className="px-4 sm:px-5 py-4 border-t border-edge/70 first:border-t-0">
      <p className="flex items-center gap-2 text-[0.88rem] text-soft">
        <FormatTag />
        <span className="truncate">
          {isAlways(m.id) ? ALWAYS.find((a) => a.id === m.id)!.name : m.stage} · {m.venue}
        </span>
      </p>
      <div className="grid gap-2 mt-2.5 max-w-xl">
        {m.teams.map((t, i) => {
          const s = scoreOf(m, t),
            lost = m.winner && m.winner !== t;
          return (
            <p key={i} className="flex items-center gap-3">
              <Crest id={t} />
              <span className={`min-w-0 truncate ${lost ? 'text-soft' : 'font-semibold'}`}>
                {t ? team(t).name : m.slots?.[i]}
              </span>
              <span className="ml-auto num whitespace-nowrap">
                {s ? (
                  <>
                    <b className={lost ? 'text-soft' : ''}>
                      {s.runs}/{s.wickets}
                    </b>{' '}
                    <span className="text-soft text-[0.88rem]">({overs(s.legal)})</span>
                  </>
                ) : live ? (
                  <span className="text-soft text-[0.9rem]">Yet to bat</span>
                ) : null}
              </span>
            </p>
          );
        })}
      </div>
      <p className="mt-2.5 text-[0.93rem]">
        {live && m.result ? (
          <span className="text-leaf font-semibold">{m.result} · next match in a moment</span>
        ) : live ? (
          <span className="text-live font-semibold">
            <span className="pulse">●</span>{' '}
            {cur ? `${team(cur.team).short} batting · CRR ${runRate(cur.runs, cur.legal).toFixed(2)}` : 'Starting now'}
          </span>
        ) : m.status === 'completed' ? (
          <span className="text-leaf font-semibold">{m.result}</span>
        ) : (
          <span className="text-soft">
            Starts {day(m.startsAt)}, {clock(m.startsAt)}
          </span>
        )}
      </p>
      <p className="mt-2 flex flex-wrap text-[0.92rem] font-semibold">
        {(isAlways(m.id)
          ? [['Watch in the stadium', href(m)]]
          : [
              [live ? 'Live score' : 'Match centre', href(m)],
              ['Scorecard', href(m)],
              ['Commentary', href(m)],
            ]
        ).map(([t, h], i) => (
          <A
            key={t}
            href={h}
            className={`text-info hover:underline underline-offset-3 py-1 ${i ? 'pl-3 ml-3 border-l border-edge' : ''}`}
          >
            {t}
          </A>
        ))}
      </p>
    </div>
  );
}
function SeriesBox({ name, list, to }: { name: string; list: MatchInfo[]; to: string }) {
  return (
    <section className="panel overflow-hidden">
      <A
        href={to}
        className="flex items-center justify-between gap-3 px-4 sm:px-5 py-3 bg-[color-mix(in_srgb,var(--color-leaf)_14%,transparent)] hover:bg-[color-mix(in_srgb,var(--color-leaf)_20%,transparent)]"
      >
        <h2 className="!text-[1.15rem] font-sans uppercase tracking-wide">{name}</h2>
        <span aria-hidden="true" className="text-xl leading-none">
          ›
        </span>
      </A>
      {list.map((m) => (
        <ScoreRow key={m.id} m={m} />
      ))}
    </section>
  );
}
export function ScoresPage() {
  useTitle('Live cricket scores');
  const { data, error, reload } = useMatches(),
    [tab, setTab] = useState<'live' | 'completed' | 'upcoming'>('live'),
    [count, setCount] = useState(10);
  const all = data?.matches ?? [];
  const lists = {
    live: all.filter((m) => m.status === 'live'),
    completed: all.filter((m) => m.status === 'completed').sort((a, b) => b.startsAt - a.startsAt),
    upcoming: all.filter((m) => m.status === 'upcoming').sort((a, b) => a.startsAt - b.startsAt),
  };
  const shown = lists[tab].slice(0, tab === 'live' ? 99 : count),
    groups: { name: string; list: MatchInfo[] }[] = [];
  for (const m of shown) {
    const n = seriesOf(m),
      g = groups.find((x) => x.name === n);
    if (g) g.list.push(m);
    else groups.push({ name: n, list: [m] });
  }
  const recent = lists.completed.slice(0, 5);
  return (
    <div className="grid gap-5">
      <h1>Live Cricket Scores</h1>
      <div
        role="tablist"
        aria-label="Matches"
        className="flex gap-6 border-b border-edge overflow-x-auto overflow-y-hidden"
      >
        {(
          [
            ['live', 'Live'],
            ['completed', 'Recent'],
            ['upcoming', 'Upcoming'],
          ] as const
        ).map(([k, t]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => {
              setTab(k);
              setCount(10);
            }}
            className={`pb-2.5 -mb-px border-b-[3px] font-semibold text-[1.05rem] whitespace-nowrap ${tab === k ? 'border-leaf text-leaf' : 'border-transparent text-soft hover:text-chalk'}`}
          >
            {t} <span className="text-soft font-normal text-[0.85rem] num">{lists[k].length}</span>
          </button>
        ))}
      </div>
      <div className="grid gap-5 lg:grid-cols-[1fr_20rem] items-start">
        <div className="grid gap-5" role="tabpanel">
          {!data ? (
            <Wait error={error} reload={reload} />
          ) : groups.length ? (
            groups.map((g) => (
              <SeriesBox
                key={g.name}
                name={g.name}
                list={g.list}
                to={g.name.startsWith('Krikbuzz') ? '/' : '/series'}
              />
            ))
          ) : (
            <Panel>
              <Empty>
                {tab === 'upcoming'
                  ? 'No matches are coming up right now. The league seasons have finished; the live match never stops.'
                  : 'Nothing here yet.'}
              </Empty>
            </Panel>
          )}
          {tab !== 'live' && lists[tab].length > count && (
            <div className="text-center">
              <button type="button" className="btn btn-line !rounded-full !px-6" onClick={() => setCount(count + 10)}>
                Show more
              </button>
            </div>
          )}
        </div>
        <aside className="grid gap-5">
          <A
            href="/"
            className="panel card-hover block p-5 bg-[linear-gradient(135deg,color-mix(in_srgb,var(--color-leaf)_16%,transparent),transparent_70%)]"
          >
            <p className="text-live text-[0.8rem] font-bold tracking-[0.15em] uppercase">
              <span className="pulse">●</span> Always live
            </p>
            <h2 className="mt-1">Krikbuzz T20 Live</h2>
            <p className="text-soft mt-1 text-[0.95rem]">
              The main match, with predictions, fan chat and the 3D stadium.
            </p>
          </A>
          <section className="panel overflow-hidden">
            <h2 className="px-4 pt-4 pb-2">Highlights</h2>
            {recent.length ? (
              recent.map((m) => (
                <A
                  key={m.id}
                  href={href(m)}
                  className="flex items-center gap-3 px-4 py-3 border-t border-edge/70 hover:bg-raised/60"
                >
                  <span className="size-10 shrink-0 rounded-full grid place-items-center bg-raised text-leaf">
                    <Icon name="play" className="size-4" />
                  </span>
                  <span className="min-w-0">
                    <b className="block truncate">
                      {team(m.teams[0]!).name} vs {team(m.teams[1]!).name}
                    </b>
                    <span className="block text-soft text-[0.9rem] truncate">{m.result}</span>
                  </span>
                </A>
              ))
            ) : (
              <Empty>No results yet.</Empty>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
