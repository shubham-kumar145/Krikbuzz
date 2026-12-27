import { useMemo, useState } from 'react';
import { ballLabel, type Card } from '../../../shared/scoring.ts';
import { lastName, nameOf } from '../../../shared/teams.ts';
import { overEnds, type Moment, type OverEnd as End } from '../../../shared/insights.ts';
import type { Ball, Summary } from '../../../shared/types.ts';
import { lineIn, saveSettings, useSettings } from '../lib/hooks.tsx';
import { Icon } from '../ui/art.tsx';
import { Chip, Empty } from '../ui/ui.tsx';

type Filter = 'all' | 'boundaries' | 'wickets' | 'overs';
const FILTERS: [Filter, string][] = [
  ['all', 'All'],
  ['boundaries', 'Fours & sixes'],
  ['wickets', 'Wickets'],
  ['overs', 'Over summaries'],
];
const keep: Record<Filter, (b: Ball) => boolean> = {
  all: () => true,
  boundaries: (b) => b.batRuns >= 4,
  wickets: (b) => !!b.wicket,
  overs: () => false,
};

export function Feed({
  balls,
  card,
  summaries,
  replay,
  moments = [],
}: {
  balls: Ball[];
  card: Card;
  summaries: Summary[];
  replay(b: Ball[]): void;
  moments?: Moment[];
}) {
  const { lang } = useSettings(),
    [count, setCount] = useState(5),
    [filter, setFilter] = useState<Filter>('all');
  const ends = useMemo(() => overEnds(balls), [balls]);
  const marks = useMemo(() => {
    const m = new Map<number, Moment[]>();
    for (const x of moments) m.set(x.seq, [...(m.get(x.seq) ?? []), x]);
    return m;
  }, [moments]);
  const groups = useMemo(() => {
    const g = new Map<string, Ball[]>();
    for (const b of balls) {
      const k = `${b.innings}.${b.over}`;
      const l = g.get(k);
      if (l) l.push(b);
      else g.set(k, [b]);
    }
    // With a filter, overs with nothing to show are left out (except "over summaries", which shows every over).
    return [...g.values()].reverse().filter((l) => filter === 'all' || filter === 'overs' || l.some(keep[filter]));
  }, [balls, filter]);
  const shown = filter === 'overs' ? 20 : count;
  return (
    <div>
      <div className="flex items-center justify-between gap-3 px-4 pt-3 pb-1">
        <p className="text-soft max-sm:hidden">Tap a ball to watch it again.</p>
        <div
          className="flex rounded-full bg-plate ring-1 ring-edge p-0.5 max-sm:mx-auto"
          role="group"
          aria-label="Commentary language"
        >
          {(
            [
              ['en', 'English'],
              ['hg', 'Hinglish'],
              ['hi', 'हिन्दी'],
            ] as const
          ).map(([k, t]) => (
            <button
              key={k}
              type="button"
              lang={k === 'hi' ? 'hi' : 'en'}
              aria-pressed={lang === k}
              onClick={() => saveSettings({ lang: k })}
              className={`min-h-10 px-3.5 rounded-full font-semibold transition-colors ${lang === k ? 'mint shadow' : 'text-soft hover:text-chalk'}`}
            >
              {t}
            </button>
          ))}
        </div>
      </div>
      <div className="flex gap-1.5 px-4 pb-2 scroll-x" role="group" aria-label="Show">
        {FILTERS.map(([k, t]) => (
          <button
            key={k}
            type="button"
            aria-pressed={filter === k}
            onClick={() => setFilter(k)}
            className={`min-h-9 px-3 rounded-full whitespace-nowrap text-[0.95rem] font-semibold ${filter === k ? 'bg-leaf text-white' : 'bg-white ring-1 ring-edge text-soft hover:text-chalk hover:bg-raised'}`}
          >
            {t}
          </button>
        ))}
      </div>
      {!balls.length && <Empty>No balls yet. They will show here as soon as play starts.</Empty>}
      {balls.length > 0 && !groups.length && <Empty>Nothing like that yet in this match.</Empty>}
      {groups.slice(0, shown).map((g, i) => {
        const b0 = g[0],
          inn = card.innings[b0.innings - 1],
          row = inn?.overs[b0.over - 1],
          end = g.at(-1)!,
          last = i === 0 || groups[i - 1][0].innings !== b0.innings;
        const s = last && inn?.done ? summaries.find((x) => x.innings === b0.innings) : null;
        return (
          <section key={`${b0.innings}.${b0.over}`} aria-label={`Innings ${b0.innings}, over ${b0.over}`}>
            {s && <SummaryCard s={s} balls={balls} replay={replay} />}
            <div className="flex items-baseline gap-3 px-4 py-2 bg-raised/70 num">
              <h3>Over {b0.over}</h3>
              <span className="text-soft truncate">{nameOf(b0.bowler)}</span>
              <span className="ml-auto whitespace-nowrap">
                <b>{row?.runs ?? 0}</b> run{row?.runs === 1 ? '' : 's'}
                {row?.wickets ? `, ${row.wickets} wkt` : ''}
                <span className="text-soft">
                  {' '}
                  ({end.score.runs}/{end.score.wickets})
                </span>
              </span>
            </div>
            <OverEnd e={ends.get(`${b0.innings}.${b0.over}`)} g={g} />
            {filter !== 'overs' && (
              <ol>
                {[...g]
                  .reverse()
                  .filter(keep[filter])
                  .map((b) => (
                    <li key={b.seq}>
                      {marks.get(b.seq)?.map((m) => (
                        <p
                          key={m.kind}
                          className={`flex items-center gap-2 px-4 py-1.5 font-semibold ${m.big ? 'bg-ball text-white' : 'bg-leaf/20 text-chalk'}`}
                        >
                          <span aria-hidden="true">★</span>
                          {m.title}
                          <span className="font-normal opacity-90 max-sm:hidden">{m.text}</span>
                        </p>
                      ))}
                      <button
                        type="button"
                        onClick={() => replay([b])}
                        className="group w-full text-left grid grid-cols-[2.6rem_2.2rem_1fr_auto] items-center gap-3 px-4 py-2.5 border-t border-edge/40 hover:bg-raised/50 focus-visible:-outline-offset-3"
                      >
                        <span className="num text-soft">{ballLabel(b)}</span>
                        <Chip b={b} className="justify-self-start" />
                        <span
                          lang={lang === 'hi' ? 'hi' : 'en'}
                          className={b.wicket || b.batRuns >= 4 ? 'font-semibold' : ''}
                        >
                          {lineIn(b.line, lang)}
                          {b.freeHit && <span className="text-soft font-normal"> Free hit.</span>}
                        </span>
                        <Icon name="play" className="size-4 text-soft opacity-50 group-hover:opacity-100" />
                        <span className="sr-only">Watch again</span>
                      </button>
                    </li>
                  ))}
              </ol>
            )}
          </section>
        );
      })}
      {filter !== 'overs' && groups.length > count && (
        <div className="p-4 text-center border-t border-edge/40">
          <button type="button" className="btn" onClick={() => setCount(count + 10)}>
            Show older overs
          </button>
        </div>
      )}
    </div>
  );
}
/** The card at the end of an over: the score, run rate, the two batters and the bowler's figures. */
function OverEnd({ e, g }: { e?: End; g: Ball[] }) {
  if (!e) return null;
  return (
    <div
      className="flex flex-wrap items-center gap-x-5 gap-y-1 px-4 py-2 border-t border-edge/40 text-[0.95rem] num"
      aria-label={`End of over ${e.over}`}
    >
      <span className="font-semibold">End of over {e.over}</span>
      <span className="flex gap-1" aria-hidden="true">
        {g.map((b) => (
          <Chip key={b.seq} b={b} className="!min-w-6 !h-6 text-xs" />
        ))}
      </span>
      <span>
        {e.score} <span className="text-soft">· RR {e.rate}</span>
      </span>
      {e.batters.map((x) => (
        <span key={x.id} className="text-soft">
          {lastName(x.id)} <b className="text-chalk">{x.runs}</b> ({x.balls})
        </span>
      ))}
      <span className="text-soft">
        {lastName(e.bowler.id)} {e.bowler.figures}
      </span>
      {e.need && <span className="font-semibold">{e.need}</span>}
    </div>
  );
}
export function SummaryCard({ s, balls, replay }: { s: Summary; balls: Ball[]; replay(b: Ball[]): void }) {
  const list = s.highlights.map((h) => ({ ...h, ball: balls.find((b) => b.seq === h.seq) })).filter((h) => h.ball);
  return (
    <div className="px-4 py-4 bg-gradient-to-br from-raised to-board border-y border-edge">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="!text-2xl">Innings {s.innings} summary</h3>
        {list.length > 0 && (
          <button type="button" className="btn btn-main" onClick={() => replay(list.map((h) => h.ball!))}>
            <Icon name="play" className="size-4" />
            Watch {list.length} highlights
          </button>
        )}
      </div>
      <p className="mt-2 max-w-[68ch]">{s.text}</p>
      <ol className="mt-3 flex flex-wrap gap-2">
        {list.map((h) => (
          <li key={h.seq}>
            <button
              type="button"
              onClick={() => replay([h.ball!])}
              className="min-h-11 px-3 rounded text-left bg-white ring-1 ring-edge hover:bg-raised font-medium"
            >
              <span className="num font-bold">{ballLabel(h.ball!)}</span> {h.title}
            </button>
          </li>
        ))}
      </ol>
      <p className="mt-2 text-sm text-soft">
        {s.by === 'ai' ? 'Written by AI. All numbers come from the saved balls.' : 'Made from the saved balls.'}
      </p>
    </div>
  );
}
