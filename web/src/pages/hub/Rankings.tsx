// Rankings: teams, batters, bowlers and all-rounders across both seasons.
import { useMemo, useState } from 'react';
import { overs } from '../../../../shared/scoring.ts';
import { LEAGUE, nameOf, player as playerOf, team } from '../../../../shared/teams.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Icon, Jersey } from '../../ui/art.tsx';
import { Empty } from '../../ui/ui.tsx';
import { PageHead, type Bat, type Bowl, type Season } from '../League.tsx';
import { SEASONS, href, Crest, Panel, Wait } from './common.tsx';

type Rated = { id: string; rating: number; note: string };
function merge<T extends { id: string }>(lists: T[][], add: (a: T, b: T) => T) {
  const m = new Map<string, T>();
  for (const l of lists) for (const x of l) m.set(x.id, m.has(x.id) ? add(m.get(x.id)!, x) : { ...x });
  return [...m.values()];
}
function rate(seasons: Season[]) {
  const bat = merge<Bat>(
    seasons.map((s) => s.stats.batting),
    (a, b) => ({
      ...a,
      runs: a.runs + b.runs,
      balls: a.balls + b.balls,
      innings: a.innings + b.innings,
      fifties: a.fifties + b.fifties,
      hundreds: a.hundreds + b.hundreds,
      fours: a.fours + b.fours,
      sixes: a.sixes + b.sixes,
    }),
  );
  const bowl = merge<Bowl>(
    seasons.map((s) => s.stats.bowling),
    (a, b) => ({
      ...a,
      wickets: a.wickets + b.wickets,
      runs: a.runs + b.runs,
      legal: a.legal + b.legal,
      dots: a.dots + b.dots,
      innings: a.innings + b.innings,
    }),
  );
  const batting: Rated[] = bat
    .filter((b) => b.balls >= 30)
    .map((b) => ({
      id: b.id,
      rating: Math.round((b.runs * ((b.runs * 100) / b.balls)) / 100 + b.fifties * 25 + b.hundreds * 50),
      note: `${b.runs} runs · SR ${((b.runs * 100) / b.balls).toFixed(1)}`,
    }));
  const bowling: Rated[] = bowl
    .filter((b) => b.legal >= 36)
    .map((b) => {
      const econ = (b.runs * 6) / b.legal;
      return {
        id: b.id,
        rating: Math.max(0, Math.round(b.wickets * 20 + b.dots / 2 - Math.max(0, econ - 8) * 20)),
        note: `${b.wickets} wkts · econ ${econ.toFixed(2)}`,
      };
    });
  const bowlMap = new Map(bowling.map((b) => [b.id, b]));
  const all: Rated[] = batting.flatMap((b) => {
    const w = bowlMap.get(b.id);
    return w && w.rating > 0
      ? [
          {
            id: b.id,
            rating: Math.round(Math.sqrt(b.rating * w.rating)),
            note: `${b.note.split(' · ')[0]} · ${w.note.split(' · ')[0]}`,
          },
        ]
      : [];
  });
  const by = (l: Rated[]) => l.sort((a, b) => b.rating - a.rating).slice(0, 20);
  return { batting: by(batting), bowling: by(bowling), all: by(all) };
}
function teamRanks(seasons: Season[]) {
  // 2026 counts twice as much as 2025, so the newest form matters most.
  const w = (s: Season) => (s.season === SEASONS[0] ? 2 : 1),
    m = new Map<string, { pts: number; max: number; nrr: number; won: number; played: number }>();
  for (const s of seasons)
    for (const r of s.table) {
      const o = m.get(r.team) ?? { pts: 0, max: 0, nrr: 0, won: 0, played: 0 };
      o.pts += r.points * w(s);
      o.max += r.played * 2 * w(s);
      o.nrr += r.nrr * w(s);
      o.won += r.won;
      o.played += r.played;
      m.set(r.team, o);
    }
  return [...m.entries()]
    .map(([id, o]) => ({
      id,
      rating: o.max ? Math.round((o.pts / o.max) * 100) : 0,
      nrr: o.nrr,
      note: `${o.won} won of ${o.played}`,
    }))
    .sort((a, b) => b.rating - a.rating || b.nrr - a.nrr);
}
const TABS = [
  ['teams', 'Teams', 'teams', 'Points per match'],
  ['batting', 'Batters', 'stats', 'Runs and strike rate'],
  ['bowling', 'Bowlers', 'league', 'Wickets and economy'],
  ['all', 'All-rounders', 'rank', 'Bat and ball'],
] as const;
const MEDAL = ['#f5b301', '#b8c4cc', '#d08a4e'];
export function RankingsPage() {
  useTitle('Rankings');
  const a = useData<Season>(`/seasons/${SEASONS[0]}`),
    b = useData<Season>(`/seasons/${SEASONS[1]}`),
    [tab, setTab] = useState<'teams' | 'batting' | 'bowling' | 'all'>('teams');
  const seasons = [a.data, b.data].filter((x): x is Season => !!x),
    ready = !!a.data && !!b.data;
  const r = useMemo(() => (ready ? rate(seasons) : null), [ready, a.data, b.data]),
    t = useMemo(() => (ready ? teamRanks(seasons) : []), [ready, a.data, b.data]);
  const rows: Rated[] = tab === 'teams' ? t : r ? r[tab] : [],
    top = rows[0]?.rating || 1;
  const NOTE = {
    teams:
      'Rating = points won out of the most possible, across 2025 and 2026 (2026 counts double). Ties are split by net run rate.',
    batting:
      'Rating = runs × strike rate ÷ 100, plus 25 for each fifty and 50 for each hundred. At least 30 balls faced.',
    bowling:
      'Rating = 20 per wicket, plus half a point per dot ball, minus 20 for each run per over above 8. At least 6 overs bowled.',
    all: 'Rating = the middle point (geometric mean) of the batting and bowling ratings, so a player must do both.',
  };
  const who = (x: Rated) => {
    const p = tab === 'teams' ? null : playerOf(x.id);
    return {
      p,
      teamId: p ? p.team : x.id,
      name: p ? nameOf(x.id) : team(x.id).name,
      to: p ? `/player/${x.id}` : `/team/${x.id}`,
    };
  };
  const Pic = ({ x, big }: { x: Rated; big?: boolean }) => {
    const w = who(x);
    return w.p ? (
      <Jersey player={w.p} teamId={w.teamId} className={big ? 'w-20' : 'w-10'} />
    ) : (
      <Crest id={w.teamId} size={big ? 'size-20' : 'size-10'} />
    );
  };
  return (
    <div className="grid gap-5">
      <PageHead title="Rankings" text={`The best teams and players of the ${LEAGUE.name}, across both seasons.`} />
      <div role="tablist" aria-label="Rankings" className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {TABS.map(([k, l, ic, d]) => (
          <button
            key={k}
            type="button"
            role="tab"
            aria-selected={tab === k}
            onClick={() => setTab(k)}
            className={`flex items-center gap-3 rounded-2xl p-3.5 text-left transition-all ${tab === k ? 'mint shadow-lg -translate-y-0.5' : 'panel hover:-translate-y-0.5'}`}
          >
            <span
              className={`grid place-items-center size-11 shrink-0 rounded-xl ${tab === k ? 'bg-white/35' : 'bg-raised text-leaf'}`}
            >
              <Icon name={ic} className="size-5.5" />
            </span>
            <span className="min-w-0">
              <b className="block text-[1.05rem]">{l}</b>
              <span className={`block text-[0.82rem] truncate ${tab === k ? 'opacity-80' : 'text-soft'}`}>{d}</span>
            </span>
          </button>
        ))}
      </div>
      {!ready ? (
        <Wait
          error={a.error || b.error}
          reload={() => {
            void a.reload();
            void b.reload();
          }}
          rows={10}
        />
      ) : !rows.length ? (
        <Panel>
          <Empty>Not enough matches yet.</Empty>
        </Panel>
      ) : (
        <>
          <ol className="grid gap-3 sm:grid-cols-3 items-end" aria-label="Top three">
            {[1, 0, 2]
              .filter((i) => rows[i])
              .map((i) => {
                const x = rows[i],
                  w = who(x);
                return (
                  <li key={x.id} className={i === 0 ? 'sm:order-none' : ''}>
                    <A
                      href={w.to}
                      className={`panel card-hover relative flex flex-col items-center text-center px-4 pb-5 overflow-hidden ${i === 0 ? 'pt-8 sm:min-h-72' : 'pt-6 sm:min-h-60'}`}
                    >
                      <span
                        aria-hidden="true"
                        className="absolute inset-x-0 top-0 h-24 opacity-25"
                        style={{ background: `linear-gradient(${team(w.teamId).colors[0]}, transparent)` }}
                      />
                      <span
                        className="relative grid place-items-center size-9 rounded-full font-board font-extrabold text-xl text-[#2a1d00] shadow-md mb-3"
                        style={{ background: MEDAL[i] }}
                      >
                        {i + 1}
                      </span>
                      <span className="relative">
                        <Pic x={x} big />
                      </span>
                      <b className="relative mt-3 text-[1.1rem] leading-tight">{w.name}</b>
                      <span className="relative text-soft text-[0.85rem]">
                        {w.p ? `${team(w.teamId).short} · ` : ''}
                        {x.note}
                      </span>
                      <span
                        className="relative mt-2 font-board font-extrabold text-4xl num"
                        style={{ color: i === 0 ? MEDAL[0] : undefined }}
                      >
                        {x.rating}
                      </span>
                      <span className="relative text-soft text-[0.72rem] uppercase tracking-widest">rating</span>
                    </A>
                  </li>
                );
              })}
          </ol>
          <section className="panel overflow-hidden" role="tabpanel">
            <div className="grid grid-cols-[2.5rem_1fr_auto] sm:grid-cols-[3rem_1fr_14rem_5rem] gap-3 px-4 sm:px-5 py-2.5 text-[0.75rem] font-bold uppercase tracking-wider text-soft bg-plate/70 border-b border-edge">
              <span>Rank</span>
              <span>{tab === 'teams' ? 'Team' : 'Player'}</span>
              <span className="max-sm:hidden">Rating</span>
              <span className="text-right">Points</span>
            </div>
            <ol>
              {rows.slice(3).map((x, k) => {
                const i = k + 3,
                  w = who(x);
                return (
                  <li key={x.id}>
                    <A
                      href={w.to}
                      className="grid grid-cols-[2.5rem_1fr_auto] sm:grid-cols-[3rem_1fr_14rem_5rem] items-center gap-3 px-4 sm:px-5 py-2.5 border-t border-edge/60 first:border-t-0 hover:bg-raised/50"
                    >
                      <span className="font-board font-extrabold text-xl num text-soft">{i + 1}</span>
                      <span className="flex items-center gap-3 min-w-0">
                        <Pic x={x} />
                        <span className="min-w-0">
                          <b className="block truncate">{w.name}</b>
                          <span className="block text-soft text-[0.85rem] truncate">
                            {w.p ? `${team(w.teamId).short} · ` : ''}
                            {x.note}
                          </span>
                        </span>
                      </span>
                      <span className="max-sm:hidden h-2 rounded-full bg-edge overflow-hidden">
                        <span
                          className="block h-full rounded-full"
                          style={{
                            width: `${(x.rating / top) * 100}%`,
                            background: `linear-gradient(90deg, ${team(w.teamId).colors[0]}, color-mix(in srgb, ${team(w.teamId).colors[0]} 55%, #fff))`,
                          }}
                        />
                      </span>
                      <b className="font-board text-2xl num text-right">{x.rating}</b>
                    </A>
                  </li>
                );
              })}
            </ol>
            <p className="px-4 sm:px-5 py-3 text-soft text-[0.88rem] border-t border-edge">ℹ️ {NOTE[tab]}</p>
          </section>
        </>
      )}
    </div>
  );
}
