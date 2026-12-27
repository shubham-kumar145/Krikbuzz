// Compare two players side by side.
import { useState } from 'react';
import { nameOf, player as playerOf, PLAYERS, team, TEAMS } from '../../../../shared/teams.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Flag, Jersey } from '../../ui/art.tsx';
import { Loading, Section } from '../../ui/ui.tsx';
import { type Bat, type Bowl } from './common.tsx';
import { career, type PlayerData } from './Player.tsx';

// ---- Compare two players ----
type CmpRow = [label: string, a: number | null, b: number | null, more: 'high' | 'low', digits?: number];
export function ComparePage() {
  const q = new URLSearchParams(location.search),
    [a, setA] = useState(q.get('a') ?? PLAYERS[0].id),
    [b, setB] = useState(q.get('b') ?? PLAYERS.find((p) => p.team !== playerOf(q.get('a') ?? PLAYERS[0].id)?.team)!.id);
  useTitle(`${nameOf(a)} vs ${nameOf(b)}`);
  const pa = useData<PlayerData>(`/players/${a}`).data,
    pb = useData<PlayerData>(`/players/${b}`).data;
  const set = (k: 'a' | 'b', id: string) => {
    (k === 'a' ? setA : setB)(id);
    const n = new URLSearchParams({ a, b, [k]: id });
    history.replaceState(null, '', `/compare?${n}`);
  };
  // Two steps for each player: choose the team, then a player from that team.
  const pickers = (['a', 'b'] as const).map((k) => {
    const id = k === 'a' ? a : b,
      tm = playerOf(id).team;
    return (
      <fieldset key={k} className="rounded-xl ring-1 ring-edge bg-plate/60 p-3 grid gap-2">
        <legend className="px-1 font-semibold">Player {k === 'a' ? 1 : 2}</legend>
        <label className="grid gap-1">
          <span className="text-soft text-sm">Team</span>
          <span className="flex items-center gap-2">
            <Flag id={tm} className="w-9 rounded-sm" />
            <select
              className="field"
              value={tm}
              onChange={(e) => set(k, PLAYERS.find((x) => x.team === e.target.value)!.id)}
            >
              {TEAMS.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
          </span>
        </label>
        <label className="grid gap-1">
          <span className="text-soft text-sm">Player</span>
          <select className="field" value={id} onChange={(e) => set(k, e.target.value)}>
            {PLAYERS.filter((x) => x.team === tm).map((x) => (
              <option key={x.id} value={x.id}>
                {x.name} ({x.role}
                {x.keeper ? ', WK' : ''})
              </option>
            ))}
          </select>
        </label>
      </fieldset>
    );
  });
  const ca = pa && career(pa),
    cb = pb && career(pb);
  const bat: CmpRow[] =
    ca && cb
      ? [
          ['Innings', ca.bat.innings, cb.bat.innings, 'high'],
          ['Runs', ca.bat.runs, cb.bat.runs, 'high'],
          ['Highest', ca.bat.high, cb.bat.high, 'high'],
          ['Average', ca.bat.average, cb.bat.average, 'high', 2],
          ['Strike rate', ca.bat.strikeRate, cb.bat.strikeRate, 'high', 1],
          ['50s', ca.bat.fifties, cb.bat.fifties, 'high'],
          ['100s', ca.bat.hundreds, cb.bat.hundreds, 'high'],
          ['Sixes', ca.bat.sixes, cb.bat.sixes, 'high'],
        ]
      : [];
  const bowl: CmpRow[] =
    ca && cb
      ? [
          ['Innings', ca.bowl.innings, cb.bowl.innings, 'high'],
          ['Wickets', ca.bowl.wickets, cb.bowl.wickets, 'high'],
          ['Average', ca.bowl.average, cb.bowl.average, 'low', 2],
          ['Economy', ca.bowl.economy, cb.bowl.economy, 'low', 2],
        ]
      : [];
  const Table = ({ rows, extra }: { rows: CmpRow[]; extra?: React.ReactNode }) => (
    <table className="grid-table">
      <thead>
        <tr>
          <th scope="col">All seasons</th>
          <th scope="col">{nameOf(a)}</th>
          <th scope="col">{nameOf(b)}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(([k, x, y, more, d = 0]) => {
          const win = x === null || y === null || x === y ? 0 : (more === 'high' ? x > y : x < y) ? 1 : 2;
          return (
            <tr key={k}>
              <td>{k}</td>
              {[x, y].map((v, i) => (
                <td key={i} className={win === i + 1 ? 'font-bold text-leaf' : ''}>
                  {v === null ? '-' : v.toFixed(d)}
                </td>
              ))}
            </tr>
          );
        })}
        {extra}
      </tbody>
    </table>
  );
  return (
    <div className="grid gap-5">
      <section className="panel p-5">
        <h1>Compare players</h1>
        <p className="text-soft mt-1">Numbers from every league season. The better number is green.</p>
        <div className="grid gap-4 sm:grid-cols-2 mt-4">{pickers}</div>
      </section>
      {!ca || !cb ? (
        <div className="panel">
          <Loading rows={6} />
        </div>
      ) : (
        <>
          <section className="panel overflow-hidden grid grid-cols-2">
            {[pa!, pb!].map((d) => (
              <A
                key={d.player.id}
                href={`/player/${d.player.id}`}
                className="p-4 flex flex-col items-center gap-2 hover:bg-raised/50"
              >
                <Jersey player={d.player} teamId={d.player.team} className="w-24" />
                <b className="text-center">{d.player.name}</b>
                <span className="text-soft text-sm">
                  {team(d.player.team).name}, {d.player.role}
                </span>
              </A>
            ))}
          </section>
          <Section title="Batting">
            <div className="scroll-x" tabIndex={0} role="group" aria-label="Batting">
              <Table rows={bat} />
            </div>
          </Section>
          <Section title="Bowling">
            <div className="scroll-x" tabIndex={0} role="group" aria-label="Bowling">
              <Table
                rows={bowl}
                extra={
                  <tr>
                    <td>Best</td>
                    <td>{ca.bowl.best ?? '-'}</td>
                    <td>{cb.bowl.best ?? '-'}</td>
                  </tr>
                }
              />
            </div>
          </Section>
        </>
      )}
    </div>
  );
}
