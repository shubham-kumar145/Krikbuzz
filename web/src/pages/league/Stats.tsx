// Stats leaders: top run scorer, top wicket taker and more.
import { useState } from 'react';
import { LEAGUE, player as playerOf, team } from '../../../../shared/teams.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Flag, Jersey } from '../../ui/art.tsx';
import { Empty, Loading, Problem } from '../../ui/ui.tsx';
import { SeasonPick, PageHead, type Season } from './common.tsx';

// ---- Stats leaders: top run scorer, top wicket taker and more ----
const minBalls = 60,
  minOvers = 8;
interface Leader {
  id: string;
  value: string;
  note: string;
}
function LeaderCard({ title, l, tone }: { title: string; l: Leader | undefined; tone: string }) {
  if (!l) return null;
  const p = playerOf(l.id);
  return (
    <A href={`/player/${l.id}`} className="panel card-hover overflow-hidden flex flex-col">
      <span className={`flex items-center justify-between gap-3 px-4 py-2.5 text-white font-semibold ${tone}`}>
        {title}
        <span aria-hidden="true">★</span>
      </span>
      <span className="flex items-center gap-4 p-4">
        <Jersey player={p} teamId={p.team} className="w-16" />
        <span className="min-w-0">
          <span className="block font-semibold truncate">{p.name}</span>
          <span className="flex items-center gap-1.5 text-soft text-sm">
            <Flag id={p.team} className="w-5" />
            {team(p.team).name}
          </span>
        </span>
        <span className="ml-auto text-right">
          <b className="block font-board text-4xl leading-none num">{l.value}</b>
          <span className="text-soft text-sm">{l.note}</span>
        </span>
      </span>
    </A>
  );
}
function TopList({
  title,
  rows,
  unit,
}: {
  title: string;
  rows: { id: string; v: number; shown?: string; sub: string }[];
  unit: string;
}) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <section className="panel overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 !text-2xl">{title}</h2>
      {!rows.length ? (
        <Empty>Nobody yet.</Empty>
      ) : (
        <ol>
          {rows.map((r, i) => {
            const p = playerOf(r.id);
            return (
              <li key={r.id}>
                <A
                  href={`/player/${r.id}`}
                  className={`grid grid-cols-[1.75rem_2.25rem_1fr_auto] items-center gap-3 px-4 py-2.5 border-t border-edge/70 hover:bg-raised/60 ${i === 0 ? 'bg-raised/50' : ''}`}
                >
                  <b
                    className={`grid place-items-center size-7 rounded-full text-sm ${i < 3 ? ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-950'][i] : 'text-soft'}`}
                  >
                    {i + 1}
                  </b>
                  <Jersey player={p} teamId={p.team} className="w-9" />
                  <span className="min-w-0">
                    <span className="block font-semibold truncate">{p.name}</span>
                    <span className="block h-1.5 mt-1 rounded-full bg-edge/60 overflow-hidden">
                      <span className="block h-full rounded-full bg-leaf" style={{ width: `${(r.v / max) * 100}%` }} />
                    </span>
                    <span className="block text-soft text-[0.85rem] truncate mt-0.5">
                      {team(p.team).short} · {r.sub}
                    </span>
                  </span>
                  <span className="text-right">
                    <b className="font-board text-2xl leading-none num">{r.shown ?? r.v}</b>
                    <span className="block text-soft text-[0.8rem]">{unit}</span>
                  </span>
                </A>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
export function StatsPage() {
  useTitle('Stats');
  const [season, setSeason] = useState('2026');
  const { data: s, error, reload } = useData<Season>(`/seasons/${season}`, 30_000);
  const st = s?.stats,
    bat = st?.batting ?? [],
    bowl = (st?.bowling ?? []).filter((b) => b.wickets);
  const top = <T,>(l: T[], by: (x: T) => number, n = 10) => [...l].sort((a, b) => by(b) - by(a)).slice(0, n);
  const legal = (o: string) => {
    const [a, b] = o.split('.').map(Number);
    return a * 6 + (b || 0);
  };
  const hs = st?.records.scores[0],
    bf = st?.records.figures[0];
  const sr = top(
      bat.filter((b) => b.balls >= minBalls),
      (b) => b.strikeRate,
    ),
    eco = top(
      bowl.filter((b) => legal(b.overs) >= minOvers * 6),
      (b) => -b.economy,
    );
  return (
    <div className="grid gap-6">
      <PageHead
        title="Stats"
        text={`The leading players of the ${LEAGUE.name}.`}
        side={<SeasonPick value={season} set={setSeason} />}
      />
      {error && !s ? (
        <div className="panel">
          <Problem text={error} retry={reload} />
        </div>
      ) : !s || !st ? (
        <div className="panel">
          <Loading rows={8} />
        </div>
      ) : !st.totals.matches ? (
        <div className="panel">
          <Empty>No matches have finished in this season yet.</Empty>
        </div>
      ) : (
        <>
          <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {(['matches', 'runs', 'wickets', 'fours', 'sixes'] as const).map((k) => (
              <div key={k} className="panel px-4 py-3 flex flex-col-reverse">
                <dt className="text-soft capitalize">{k}</dt>
                <dd className="font-board font-extrabold text-4xl leading-none num text-leaf">
                  {st.totals[k].toLocaleString('en-IN')}
                </dd>
              </div>
            ))}
          </dl>
          <section aria-label="Leaders" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            <LeaderCard
              title="Top run scorer"
              tone="bg-gradient-to-r from-orange-500 to-amber-500"
              l={bat[0] && { id: bat[0].id, value: String(bat[0].runs), note: `runs in ${bat[0].innings} innings` }}
            />
            <LeaderCard
              title="Top wicket taker"
              tone="bg-gradient-to-r from-violet-600 to-fuchsia-500"
              l={
                bowl[0] && {
                  id: bowl[0].id,
                  value: String(bowl[0].wickets),
                  note: `wickets, economy ${bowl[0].economy.toFixed(2)}`,
                }
              }
            />
            <LeaderCard
              title="Most sixes"
              tone="bg-gradient-to-r from-sky-600 to-cyan-500"
              l={(() => {
                const x = top(bat, (b) => b.sixes, 1)[0];
                return x && { id: x.id, value: String(x.sixes), note: 'sixes' };
              })()}
            />
            <LeaderCard
              title="Highest score"
              tone="band"
              l={hs && { id: hs.id, value: `${hs.runs}${hs.out ? '' : '*'}`, note: `from ${hs.balls} balls` }}
            />
            <LeaderCard
              title="Best bowling"
              tone="bg-gradient-to-r from-rose-600 to-red-500"
              l={bf && { id: bf.id, value: `${bf.wickets}/${bf.runs}`, note: `in ${bf.overs} overs` }}
            />
            <LeaderCard
              title="Best strike rate"
              tone="bg-gradient-to-r from-emerald-600 to-teal-500"
              l={sr[0] && { id: sr[0].id, value: sr[0].strikeRate.toFixed(1), note: `${minBalls}+ balls faced` }}
            />
          </section>
          <div className="grid gap-4 lg:grid-cols-2 items-start">
            <TopList
              title="Most runs"
              unit="runs"
              rows={bat.slice(0, 10).map((b) => ({
                id: b.id,
                v: b.runs,
                sub: `avg ${b.average?.toFixed(1) ?? '-'}, SR ${b.strikeRate.toFixed(0)}`,
              }))}
            />
            <TopList
              title="Most wickets"
              unit="wickets"
              rows={bowl
                .slice(0, 10)
                .map((b) => ({ id: b.id, v: b.wickets, sub: `econ ${b.economy.toFixed(2)}, best ${b.best}` }))}
            />
            <TopList
              title="Most sixes"
              unit="sixes"
              rows={top(bat, (b) => b.sixes).map((b) => ({ id: b.id, v: b.sixes, sub: `${b.fours} fours` }))}
            />
            <TopList
              title="Most fours"
              unit="fours"
              rows={top(bat, (b) => b.fours).map((b) => ({ id: b.id, v: b.fours, sub: `${b.sixes} sixes` }))}
            />
            <TopList
              title="Best strike rate"
              unit="per 100 balls"
              rows={sr.map((b) => ({
                id: b.id,
                v: b.strikeRate,
                shown: b.strikeRate.toFixed(1),
                sub: `${b.runs} runs, ${b.balls} balls`,
              }))}
            />
            <TopList
              title="Best economy"
              unit="runs an over"
              rows={eco.map((b) => ({
                id: b.id,
                v: 12 - b.economy,
                shown: b.economy.toFixed(2),
                sub: `${b.overs} overs, ${b.wickets} wickets`,
              }))}
            />
          </div>
          <p className="text-soft">
            Strike rate needs {minBalls} balls faced, economy needs {minOvers} overs bowled.{' '}
            <A href="/league" className="link">
              Full tables and records
            </A>{' '}
            ·{' '}
            <A href="/compare" className="link">
              Compare two players
            </A>
          </p>
        </>
      )}
    </div>
  );
}
