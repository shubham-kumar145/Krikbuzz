// Pieces shared by the menu pages: links, team badges, loading states and the live-now strip.
import { useMemo, type ReactNode } from 'react';
import { overs } from '../../../../shared/scoring.ts';
import { isAlways, LEAGUE, team } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { A, useData } from '../../lib/hooks.tsx';
import { Flag } from '../../ui/art.tsx';
import { day, Loading, Problem } from '../../ui/ui.tsx';

export const SEASONS = ['2026', '2025'];
export const href = (m: MatchInfo) => (m.id === 'demo' ? '/' : `/match/${m.id}`);
export const seriesOf = (m: MatchInfo) => (isAlways(m.id) ? 'Krikbuzz T20 Live' : `${LEAGUE.name} ${m.season}`);
export const playoff = (m: MatchInfo) => !m.stage.startsWith('Match') && !isAlways(m.id);
/** A team badge in a circle, like a logo. */
export const Crest = ({ id, size = 'size-8' }: { id: string | null; size?: string }) => (
  <span
    className={`${size} shrink-0 rounded-full overflow-hidden ring-2 ring-white shadow-sm grid place-items-center bg-plate`}
  >
    <Flag id={id} className="h-full w-auto max-w-none" />
  </span>
);
export const FormatTag = ({ text = 'T20' }: { text?: string }) => (
  <span className="rounded px-1.5 py-px text-[0.72rem] font-extrabold tracking-wide mint">{text}</span>
);
export const scoreOf = (m: MatchInfo, t: string | null) => m.scores.find((s) => s.team === t);
/**
 * All matches. The full list loads every 30 s; the live ones are asked for every 3 s
 * and laid over it, so scores move ball by ball without a refresh.
 */
export function useMatches() {
  const all = useData<{ matches: MatchInfo[] }>('/matches', 30_000),
    live = useData<{ matches: MatchInfo[] }>('/matches/live', 3_000);
  const data = useMemo(() => {
    if (!all.data) return null;
    const fresh = new Map((live.data?.matches ?? []).map((m) => [m.id, m]));
    return { matches: all.data.matches.map((m) => fresh.get(m.id) ?? m) };
  }, [all.data, live.data]);
  return { data, error: all.error, reload: all.reload };
}
export function dayName(t: number) {
  const d = new Date(t),
    today = new Date(),
    k = (x: Date) => x.toDateString(),
    y = new Date(Date.now() - 864e5),
    tm = new Date(Date.now() + 864e5);
  return k(d) === k(today)
    ? 'Today'
    : k(d) === k(y)
      ? 'Yesterday'
      : k(d) === k(tm)
        ? 'Tomorrow'
        : d.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}
/** Splits a list into runs of matches on the same day, keeping the order. */
export function byDay(list: MatchInfo[]) {
  const out: { day: string; list: MatchInfo[] }[] = [];
  for (const m of list) {
    const d = isAlways(m.id) ? 'Today' : dayName(m.startsAt);
    if (out.at(-1)?.day === d) out.at(-1)!.list.push(m);
    else out.push({ day: d, list: [m] });
  }
  return out;
}
export const Panel = ({ children, className = '' }: { children: ReactNode; className?: string }) => (
  <div className={`panel ${className}`}>{children}</div>
);
export const Wait = ({ error, reload, rows = 6 }: { error: string; reload(): void; rows?: number }) => (
  <Panel>{error ? <Problem text={error} retry={reload} /> : <Loading rows={rows} />}</Panel>
);

/** The always-live matches as a strip of small cards, for the top of Schedule and Series. */
export function LiveNow({ list }: { list: MatchInfo[] }) {
  if (!list.length) return null;
  return (
    <section className="panel p-4 sm:p-5 bg-[linear-gradient(120deg,color-mix(in_srgb,#e11d48_9%,transparent),transparent_55%)]">
      <div className="flex items-center gap-2 mb-3">
        <span className="size-2.5 rounded-full bg-live pulse" aria-hidden="true" />
        <h2 className="!text-xl">Live now</h2>
        <span className="text-soft text-[0.9rem]">Krikbuzz T20 Live · {list.length} matches, every day, all day</span>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((m) => {
          const cur = m.scores.at(-1);
          return (
            <li key={m.id}>
              <A
                href={href(m)}
                className="card-hover flex items-center gap-3 rounded-xl ring-1 ring-edge bg-board/60 px-3.5 py-3 h-full"
              >
                <span className="flex -space-x-2 shrink-0">
                  <Crest id={m.teams[0]} size="size-10" />
                  <Crest id={m.teams[1]} size="size-10" />
                </span>
                <span className="min-w-0 grow">
                  <b className="block truncate">
                    {team(m.teams[0]!).short} v {team(m.teams[1]!).short}
                  </b>
                  <span className="block text-[0.85rem] truncate">
                    {m.result ? (
                      <span className="text-leaf font-semibold">{m.result}</span>
                    ) : cur ? (
                      <span className="num">
                        <b>
                          {team(cur.team).short} {cur.runs}/{cur.wickets}
                        </b>{' '}
                        <span className="text-soft">({overs(cur.legal)})</span>
                      </span>
                    ) : (
                      <span className="text-soft">Starting now</span>
                    )}
                  </span>
                </span>
                <span className="text-live text-[0.72rem] font-extrabold tracking-wider shrink-0">● LIVE</span>
              </A>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
/** A calendar tile: the day number big, the weekday and month small. */
export const DateTile = ({ t, on }: { t: number; on?: boolean }) => {
  const d = new Date(t);
  return (
    <span
      className={`grid place-items-center w-16 shrink-0 rounded-xl py-1.5 text-center leading-none ${on ? 'mint shadow' : 'bg-plate ring-1 ring-edge'}`}
    >
      <span className="text-[0.7rem] font-bold uppercase tracking-wider opacity-80">
        {d.toLocaleDateString('en-IN', { weekday: 'short' })}
      </span>
      <span className="font-board font-extrabold text-[1.9rem] num">{d.getDate()}</span>
      <span className="text-[0.7rem] font-bold uppercase tracking-wider opacity-80">
        {d.toLocaleDateString('en-IN', { month: 'short' })}
      </span>
    </span>
  );
};
