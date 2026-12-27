import { useEffect, useMemo, useRef, useState } from 'react';
import { momentsOf, watchOf, type Moment, type Records } from '../../../shared/insights.ts';
import type { Card } from '../../../shared/scoring.ts';
import type { Ball } from '../../../shared/types.ts';
import { useData } from '../lib/hooks.tsx';

/** League records, loaded once. Live numbers are compared with these. */
export function useRecords() {
  return useData<{ records: Records }>('/records').data?.records ?? null;
}

const SHOW_MS = 7000;
const ICON: Record<Moment['kind'], string> = {
  fifty: '50',
  hundred: '100',
  partnership: '🤝',
  team: '📈',
  wickets: '🎯',
  hattrick: '🎩',
  record: '🏆',
};

/**
 * A banner when a milestone happens on a live ball (a fifty, a hat-trick, a new league record...),
 * and under it short notes about what to watch next.
 */
export function Moments({
  balls,
  card,
  live,
  records,
  replay,
}: {
  balls: Ball[];
  card: Card;
  live: boolean;
  records: Records | null;
  replay(b: Ball[]): void;
}) {
  const all = useMemo(() => momentsOf(balls, records), [balls, records]);
  const watch = useMemo(() => (live ? watchOf(card, balls, records) : []), [card, balls, live, records]);
  // Only a milestone on one of the last few balls is news. Older ones stay in the commentary.
  const last = balls.at(-1)?.seq ?? 0,
    fresh = all.filter((m) => m.seq > last - 3).at(-1);
  // Each milestone pops up once. A bar runs across it, and when the bar reaches the end the pop-up closes by itself.
  // Nothing is saved anywhere: milestones are worked out in the browser from the balls.
  const [shown, setShown] = useState<Moment | null>(null),
    seen = useRef(0);
  useEffect(() => {
    if (!live || !fresh || fresh.seq <= seen.current) return;
    seen.current = fresh.seq;
    setShown(fresh);
  }, [fresh?.seq, live]);
  useEffect(() => {
    if (!live) setShown(null);
  }, [live]);
  if (!shown && !watch.length) return null;
  const ball = shown && balls.find((b) => b.seq === shown.seq);
  return (
    <div className="grid gap-2">
      {shown && (
        <div
          key={`${shown.seq}${shown.kind}`}
          role="status"
          className={`moment-in group relative overflow-hidden flex items-center gap-4 rounded-lg px-4 py-3 ${shown.big ? 'bg-gradient-to-r from-ball to-[#b32a22] text-white shadow-lg' : 'band shadow-lg'}`}
        >
          <span
            aria-hidden="true"
            className={`grid place-items-center shrink-0 size-12 rounded-full font-board font-extrabold text-xl bg-white/20`}
          >
            {ICON[shown.kind]}
          </span>
          <p className="grow min-w-0">
            <b className="block font-board text-2xl leading-tight">{shown.title}</b>
            <span>{shown.text}</span>
          </p>
          {ball && (
            <button
              type="button"
              className={`btn shrink-0 ${shown.big ? '!bg-white !text-ball' : '!bg-white !text-deep'}`}
              onClick={() => replay([ball])}
            >
              Watch
            </button>
          )}
          <button
            type="button"
            aria-label="Close"
            className="shrink-0 px-2 text-2xl leading-none opacity-80 hover:opacity-100"
            onClick={() => setShown(null)}
          >
            ×
          </button>
          <span
            aria-hidden="true"
            className="moment-timer absolute left-0 bottom-0 h-1 w-full bg-white/80 origin-left group-hover:[animation-play-state:paused]"
            style={{ animationDuration: `${SHOW_MS}ms` }}
            onAnimationEnd={() => setShown(null)}
          />
        </div>
      )}
      {watch.length > 0 && (
        <ul aria-label="What to watch" className="flex flex-wrap gap-2">
          {watch.map((w) => (
            <li
              key={w}
              className="inline-flex items-center gap-2 rounded-full bg-white ring-1 ring-edge shadow-sm px-3.5 py-1.5 text-[0.95rem]"
            >
              <span aria-hidden="true" className="size-2 rounded-full bg-leaf pulse" />
              {w}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Every milestone of the match so far, for the commentary. */
export function useMoments(balls: Ball[], records: Records | null) {
  return useMemo(() => momentsOf(balls, records), [balls, records]);
}
