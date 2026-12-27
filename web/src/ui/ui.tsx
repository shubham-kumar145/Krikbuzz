import { useEffect, useId, useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { Ball, MatchInfo } from '../../../shared/types.ts';
import { isCaptain, nameOf, player, team, isAlways } from '../../../shared/teams.ts';
import { overs } from '../../../shared/scoring.ts';
import { chanceFromScores } from '../../../shared/insights.ts';
import { A } from '../lib/hooks.tsx';
import { Flag, Icon } from './art.tsx';

/** A number shown on scoreboard plates. Each digit flips when it changes. */
export const Plates = ({
  value,
  className = '',
  label,
}: {
  value: string | number;
  className?: string;
  label?: string;
}) => (
  <span className={`inline-flex gap-[0.05em] ${className}`}>
    <span className="sr-only">{label ?? value}</span>
    {[...String(value)].map((c, i, l) =>
      /\d|-/.test(c) ? (
        <span key={l.length - i} className="plate" aria-hidden="true">
          <span key={c}>{c === '-' ? '\u00a0' : c}</span>
        </span>
      ) : (
        <span
          key={l.length - i}
          aria-hidden="true"
          className="self-end font-board font-extrabold leading-none px-[0.04em]"
        >
          {c}
        </span>
      ),
    )}
  </span>
);
export const chipText = (b: Ball) =>
  b.wicket
    ? 'W'
    : b.extra?.kind === 'wide'
      ? b.runs > 1
        ? `${b.runs}wd`
        : 'wd'
      : b.extra?.kind === 'noball'
        ? b.batRuns
          ? `${b.runs}nb`
          : 'nb'
        : b.extra
          ? `${b.runs}${b.extra.kind === 'bye' ? 'b' : 'lb'}`
          : String(b.runs);
export const ballWords = (b: Ball) =>
  b.wicket
    ? 'wicket'
    : b.extra
      ? `${{ wide: 'wide', noball: 'no-ball', bye: 'bye', legbye: 'leg bye' }[b.extra.kind]}, ${b.runs} run${b.runs === 1 ? '' : 's'}`
      : b.runs === 0
        ? 'no run'
        : `${b.runs} run${b.runs === 1 ? '' : 's'}`;
export function Chip({ b, className = '' }: { b: Ball; className?: string }) {
  const tone = b.wicket
    ? 'bg-ball text-white'
    : b.batRuns === 6
      ? 'bg-[#7a3fd1] text-white'
      : b.batRuns === 4
        ? 'bg-leaf text-white'
        : b.runs === 0 && !b.extra
          ? 'bg-white text-soft ring-1 ring-edge'
          : 'bg-plate text-chalk ring-1 ring-edge';
  return (
    <span
      className={`grid min-w-8 h-8 px-1 place-items-center rounded-plate font-bold leading-none num ${tone} ${className}`}
    >
      <span aria-hidden="true">{chipText(b)}</span>
      <span className="sr-only">{ballWords(b)}</span>
    </span>
  );
}
export function Tabs<T extends string>({
  items,
  value,
  onChange,
  label,
  idBase,
}: {
  items: [T, string][];
  value: T;
  onChange(v: T): void;
  label: string;
  idBase: string;
}) {
  const box = useRef<HTMLDivElement>(null);
  const key = (e: KeyboardEvent) => {
    const i = items.findIndex(([k]) => k === value),
      n = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: items.length - 1 }[e.key];
    if (n === undefined) return;
    e.preventDefault();
    const next = items[(n + items.length) % items.length][0];
    onChange(next);
    box.current?.querySelector<HTMLElement>(`[data-tab="${next}"]`)?.focus();
  };
  return (
    <div
      ref={box}
      role="tablist"
      aria-label={label}
      onKeyDown={key}
      className="flex flex-wrap gap-x-1 border-b border-edge"
    >
      {items.map(([k, text]) => (
        <button
          key={k}
          data-tab={k}
          id={`${idBase}-${k}`}
          role="tab"
          type="button"
          aria-selected={value === k}
          aria-controls={`${idBase}-panel`}
          tabIndex={value === k ? 0 : -1}
          onClick={() => onChange(k)}
          className={`min-h-11 whitespace-nowrap px-3.5 font-semibold border-b-3 -mb-px focus-visible:-outline-offset-3 ${value === k ? 'border-leaf text-leaf' : 'border-transparent text-soft hover:text-chalk'}`}
        >
          {text}
        </button>
      ))}
    </div>
  );
}
export function Dialog({
  open,
  onClose,
  title,
  children,
  wide,
}: {
  open: boolean;
  onClose(): void;
  title: string;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null),
    id = useId();
  useEffect(() => {
    const d = ref.current!;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onClose={onClose}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className={`panel w-[calc(100%-2rem)] ${wide ? 'max-w-2xl' : 'max-w-md'} max-h-[88dvh] text-chalk p-0`}
    >
      {open && (
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4 mb-4">
            <h2 id={id}>{title}</h2>
            <button type="button" className="btn btn-line !px-2.5 -mt-1" onClick={onClose} aria-label="Close">
              <Icon name="close" />
            </button>
          </div>
          {children}
        </div>
      )}
    </dialog>
  );
}
export const Loading = ({ rows = 5, label = 'Loading' }: { rows?: number; label?: string }) => (
  <div role="status" className="space-y-3 p-4">
    <span className="sr-only">{label}</span>
    {Array.from({ length: rows }, (_, i) => (
      <div key={i} className="h-11 rounded bg-raised pulse" style={{ width: `${100 - (i % 3) * 12}%` }} />
    ))}
  </div>
);
export const Problem = ({ text, retry }: { text: string; retry?(): void }) => (
  <div role="alert" className="p-6 text-center">
    <p>{text}</p>
    {retry && (
      <button type="button" className="btn btn-main mt-4" onClick={retry}>
        Try again
      </button>
    )}
  </div>
);
export const Empty = ({ children }: { children: ReactNode }) => <p className="p-6 text-center text-soft">{children}</p>;
export const Section = ({
  title,
  children,
  side,
  className = '',
}: {
  title: string;
  children: ReactNode;
  side?: ReactNode;
  className?: string;
}) => (
  <section className={`panel overflow-hidden ${className}`}>
    <div className="flex flex-wrap items-center justify-between gap-2 px-4 pt-4 pb-2">
      <h2>{title}</h2>
      {side}
    </div>
    {children}
  </section>
);
export const PlayerLink = ({ id, className = '', tag }: { id: string; className?: string; tag?: boolean }) => (
  <A href={`/player/${id}`} className={`hover:underline underline-offset-3 ${className}`}>
    {nameOf(id)}
    {tag && <Badges id={id} />}
  </A>
);
/** Small C and WK badges after a player's name. */
export const Badges = ({ id }: { id: string }) => {
  const c = isCaptain(id),
    k = !!player(id)?.keeper;
  if (!c && !k) return null;
  return (
    <span className="inline-flex gap-1 ml-1.5 align-middle">
      {c && (
        <b title="Captain" className="rounded bg-leaf text-white text-[0.68rem] leading-none px-1 py-0.5">
          C
        </b>
      )}
      {k && (
        <b
          title="Wicketkeeper"
          className="rounded bg-amber-100 text-amber-800 ring-1 ring-amber-300 text-[0.68rem] leading-none px-1 py-0.5"
        >
          WK
        </b>
      )}
    </span>
  );
};

export const day = (t: number) =>
  new Date(t).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
export const dayYear = (t: number) =>
  new Date(t).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' });
export const clock = (t: number) => new Date(t).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' });

/** One match in a list: two teams, their scores, and the result or start time. */
export function MatchRow({ m }: { m: MatchInfo }) {
  return (
    <A
      href={`/match/${m.id}`}
      className="grid grid-cols-[1fr_auto] sm:grid-cols-[8.5rem_1fr_13rem] gap-x-4 gap-y-1 items-center px-4 py-3.5 border-t border-edge/70 hover:bg-raised/60 focus-visible:-outline-offset-3"
    >
      <span className="text-soft text-[0.95rem] col-span-2 sm:col-span-1 flex sm:block gap-2">
        <span className="block">{isAlways(m.id) ? 'Always live' : m.stage}</span>
        <span className="block">{isAlways(m.id) ? '' : dayYear(m.startsAt)}</span>
      </span>
      <span className="space-y-1.5 col-span-2 sm:col-span-1">
        {m.teams.map((t, i) => {
          const s = m.scores.find((x) => x.team === t);
          return (
            <span key={i} className="flex items-center gap-3">
              <Flag id={t} className="w-8" />
              <span className={`min-w-0 truncate ${m.winner && m.winner !== t ? 'text-soft' : 'font-semibold'}`}>
                {t ? team(t).name : m.slots?.[i]}
              </span>
              {s && (
                <span className="ml-auto num whitespace-nowrap">
                  <b className="font-board text-xl">
                    {s.runs}/{s.wickets}
                  </b>{' '}
                  <span className="text-soft">({overs(s.legal)})</span>
                </span>
              )}
            </span>
          );
        })}
      </span>
      <span className="col-span-2 sm:col-span-1 sm:text-right text-[0.95rem]">
        {m.status === 'live' ? (
          <>
            <LiveTag />
            {m.scores.length > 0 && !m.result && <LiveChance m={m} />}
          </>
        ) : m.status === 'completed' ? (
          m.result
        ) : (
          <span className="text-soft">
            Starts {day(m.startsAt)}, {clock(m.startsAt)}
          </span>
        )}
      </span>
    </A>
  );
}
/** One match as a card, for the match lists: teams and scores up top, the result or start time below. */
export function MatchCard({ m }: { m: MatchInfo }) {
  const live = m.status === 'live';
  return (
    <A
      href={`/match/${m.id}`}
      className={`panel card-hover flex flex-col overflow-hidden h-full focus-visible:outline-offset-2 ${live ? '!border-leaf/60' : ''}`}
    >
      <span className="flex items-center justify-between gap-2 px-4 pt-3 text-[0.88rem] text-soft">
        <span className="font-semibold uppercase tracking-wide truncate">
          {isAlways(m.id) ? 'Always live' : m.stage}
        </span>
        {live ? <LiveTag text="Live" /> : <span className="whitespace-nowrap">{dayYear(m.startsAt)}</span>}
      </span>
      <span className="grid gap-2 px-4 py-3 grow">
        {m.teams.map((t, i) => {
          const s = m.scores.find((x) => x.team === t),
            lost = m.winner && m.winner !== t;
          return (
            <span key={i} className="flex items-center gap-3">
              <Flag id={t} className="w-9 rounded-sm shadow-sm" />
              <span className={`min-w-0 truncate ${lost ? 'text-soft' : 'font-semibold'}`}>
                {t ? team(t).name : m.slots?.[i]}
              </span>
              {m.winner === t && (
                <span className="text-leaf text-sm font-bold" aria-label="winner">
                  ✓
                </span>
              )}
              {s && (
                <span className="ml-auto num whitespace-nowrap">
                  <b className={`font-board text-2xl leading-none ${lost ? 'text-soft' : ''}`}>
                    {s.runs}/{s.wickets}
                  </b>{' '}
                  <span className="text-soft text-sm">({overs(s.legal)})</span>
                </span>
              )}
            </span>
          );
        })}
      </span>
      <span
        className={`px-4 py-2.5 border-t border-edge text-[0.95rem] ${m.status === 'completed' ? 'bg-raised/70 font-semibold text-leaf' : 'bg-plate'}`}
      >
        {live ? (
          m.scores.length > 0 && !m.result ? (
            <LiveChance m={m} />
          ) : (
            (m.result ?? 'Starting now')
          )
        ) : m.status === 'completed' ? (
          m.result
        ) : (
          <span className="text-soft">
            Starts {day(m.startsAt)}, {clock(m.startsAt)}
          </span>
        )}
      </span>
    </A>
  );
}
/** Win chance from the short scores in the list, with the same formula as the scoreboard. */
function LiveChance({ m }: { m: MatchInfo }) {
  const c = chanceFromScores(m.scores, m.teams),
    a = m.scores[0].team,
    b = m.teams.find((t) => t && t !== a)!;
  return (
    <span
      className="block"
      role="img"
      aria-label={`Win chance: ${team(a).name} ${c} percent, ${team(b).name} ${100 - c} percent`}
    >
      <span className="flex justify-between text-sm num">
        <span>
          {team(a).short} {c}%
        </span>
        <span>
          {100 - c}% {team(b).short}
        </span>
      </span>
      <span className="flex h-2 mt-0.5 rounded-full overflow-hidden">
        <span style={{ width: `${c}%`, background: team(a).colors[0] }} />
        <span className="w-0.5 bg-white" />
        <span className="grow" style={{ background: team(b).colors[0] }} />
      </span>
    </span>
  );
}
export const LiveTag = ({ text = 'Live now' }: { text?: string }) => (
  <span className="inline-flex items-center gap-2 font-semibold text-leaf">
    <span className="size-2.5 rounded-full bg-leaf pulse" aria-hidden="true" />
    {text}
  </span>
);
/** A bar along the bottom of a notice. It runs out over `ms`, then the notice closes. Hovering pauses it. Put it in a `group relative overflow-hidden` box. */
export const TimerBar = ({ ms, onDone, className = 'bg-leaf' }: { ms: number; onDone(): void; className?: string }) => (
  <span
    aria-hidden="true"
    className={`moment-timer absolute left-0 bottom-0 h-1 w-full origin-left group-hover:[animation-play-state:paused] ${className}`}
    style={{ animationDuration: `${ms}ms` }}
    onAnimationEnd={onDone}
  />
);
