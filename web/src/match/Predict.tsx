import { useCallback, useEffect, useState } from 'react';
import { nextOver } from '../../../shared/scoring.ts';
import { team } from '../../../shared/teams.ts';
import { BUCKETS, type Bucket } from '../../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useData, useSession } from '../lib/hooks.tsx';
import type { MatchState } from '../lib/useMatch.ts';
import { Icon } from '../ui/art.tsx';
import { Empty, Loading, Problem, Tabs } from '../ui/ui.tsx';

interface Mine {
  innings: number;
  over: number;
  bucket: Bucket;
  points: number | null;
  runs: number | null;
}
const WORDS: Record<Bucket, string> = { '0-5': 'A quiet over', '6-10': 'A normal over', '11+': 'A big over' };

export function Predict({ m }: { m: MatchState }) {
  const { user, ask, say } = useSession(),
    loop = m.match!.loop;
  const [mine, setMine] = useState<Mine[]>([]),
    [busy, setBusy] = useState<Bucket | null>(null),
    [error, setError] = useState('');
  const load = useCallback(() => {
    if (user)
      api<{ predictions: Mine[] }>(`/matches/${m.id}/predictions/mine`)
        .then((r) => setMine(r.predictions))
        .catch(() => {});
    else setMine([]);
  }, [user, m.id]);
  useEffect(load, [load, loop, m.scored]);
  const next = nextOver(m.card),
    inn = m.card.innings.at(-1),
    row = inn?.overs.at(-1),
    left = inn?.done || !row ? 0 : 6 - row.legal;
  const key = next ? `${next.innings}.${next.over}` : '';
  useEffect(() => setError(''), [key]);
  const pick = next && mine.find((p) => p.innings === next.innings && p.over === next.over);
  const same = next && m.shares?.innings === next.innings && m.shares.over === next.over ? m.shares.shares : null,
    total = same ? BUCKETS.reduce((s, b) => s + same[b], 0) : 0;
  const send = async (bucket: Bucket) => {
    if (!user) return ask('Log in to predict the next over.');
    if (!next) return;
    setBusy(bucket);
    setError('');
    try {
      await api(`/matches/${m.id}/predictions`, 'POST', { ...next, bucket });
      setMine((l) => [{ ...next, bucket, points: null, runs: null }, ...l]);
      say(`Saved: ${bucket} runs in over ${next.over}.`);
    } catch (e) {
      setError((e as Error).message);
      load();
    } finally {
      setBusy(null);
    }
  };
  const done = mine.filter((p) => p.points !== null),
    lastDone = done[0];
  const myPoints = done.reduce((t, p) => t + (p.points ?? 0), 0),
    hits = done.filter((p) => p.points === 10).length;
  const target = inn && inn.no === 2 ? m.card.innings[0].runs + 1 - inn.runs : null,
    ballsLeft = inn ? 120 - inn.legal : 0;
  return (
    <div>
      <div className="p-4">
        {next && inn ? (
          <>
            <div className="rounded-xl band p-4">
              <p className="flex items-center justify-between text-sm text-soft">
                <span>Innings {next.innings} · next over</span>
                <span className="rounded-full bg-white/15 px-2 py-0.5 text-white font-semibold">
                  {left ? `Locks in ${left} ball${left === 1 ? '' : 's'}` : 'Locks next ball'}
                </span>
              </p>
              <h2 className="text-white mt-1">How many runs in over {next.over}?</h2>
              <p className="text-soft text-[0.95rem]">
                {team(next.innings === inn.no ? inn.batting : inn.bowling).name} will bat
                {target !== null && next.innings === 2 && target > 0 ? `, needing ${target} from ${ballsLeft}` : ''}.
              </p>
              <span className="flex gap-1 mt-3" aria-hidden="true">
                {Array.from({ length: 6 }, (_, i) => (
                  <span key={i} className={`h-1.5 grow rounded-full ${i < 6 - left ? 'bg-white' : 'bg-white/25'}`} />
                ))}
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2 mt-3" role="group" aria-label="Runs in the next over">
              {BUCKETS.map((b) => {
                const on = pick?.bucket === b,
                  share = total ? Math.round((same![b] * 100) / total) : null;
                return (
                  <button
                    key={b}
                    type="button"
                    disabled={!!pick || !!busy || m.link !== 'live'}
                    aria-pressed={on}
                    onClick={() => send(b)}
                    className={`relative overflow-hidden rounded-xl py-3 px-1 text-center disabled:cursor-default transition ${on ? 'bg-leaf text-white !opacity-100 shadow-md' : 'bg-white ring-1 ring-edge hover:enabled:ring-2 hover:enabled:ring-leaf hover:enabled:-translate-y-0.5'}`}
                  >
                    <span className="block font-board font-extrabold text-4xl leading-none num">
                      {busy === b ? '...' : b}
                    </span>
                    <span className="sr-only"> runs</span>
                    <span className={`block mt-1.5 text-[0.9rem] leading-tight ${on ? '' : 'text-soft'}`}>
                      {WORDS[b]}
                    </span>
                    {share !== null && (
                      <span className="block mt-1.5 mx-2">
                        <span className={`block h-1.5 rounded-full overflow-hidden ${on ? 'bg-white/30' : 'bg-edge'}`}>
                          <span
                            className={`block h-full ${on ? 'bg-white' : 'bg-leaf'}`}
                            style={{ width: `${share}%` }}
                          />
                        </span>
                        <span className={`block text-[0.8rem] mt-0.5 ${on ? '' : 'text-soft'}`}>{share}% of fans</span>
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
            <p className="mt-3" aria-live="polite">
              {error ? (
                <span role="alert" className="text-alarm">
                  {error}
                </span>
              ) : pick ? (
                <span className="font-semibold text-leaf">✓ Your pick is in: {pick.bucket} runs. Good luck!</span>
              ) : (
                <span className="text-soft">
                  Right box: <b className="text-chalk">10 points</b>. The box next to it:{' '}
                  <b className="text-chalk">3 points</b>.
                </span>
              )}
            </p>
          </>
        ) : (
          <Empty>
            {m.match!.status === 'live'
              ? 'This is the last over. Predictions open again after the first ball of the next match.'
              : 'Predictions open when the match is live.'}
          </Empty>
        )}
      </div>
      {lastDone && (
        <div
          className={`mx-4 mb-3 rounded-xl px-4 py-3 flex items-center gap-3 ${lastDone.points === 10 ? 'bg-leaf/10 ring-1 ring-leaf/40' : lastDone.points ? 'bg-amber-50 ring-1 ring-amber-200' : 'bg-plate ring-1 ring-edge'}`}
        >
          <span className="text-2xl" aria-hidden="true">
            {lastDone.points === 10 ? '🎯' : lastDone.points ? '👏' : '🙈'}
          </span>
          <span className="grow">
            <b>
              Over {lastDone.over}: {lastDone.runs} runs
            </b>
            <span className="block text-soft text-[0.92rem]">
              You picked {lastDone.bucket}.{' '}
              {lastDone.points === 10 ? 'Spot on!' : lastDone.points ? 'Close one.' : 'Not this time.'}
            </span>
          </span>
          <b className={`font-board text-3xl ${lastDone.points ? 'text-leaf' : 'text-soft'}`}>+{lastDone.points}</b>
        </div>
      )}
      {done.length > 0 && (
        <div className="px-4 pb-4">
          <div className="flex items-baseline justify-between">
            <h3>This match</h3>
            <span className="text-soft num">
              {hits} right of {done.length} · <b className="text-leaf">{myPoints} points</b>
            </span>
          </div>
          <ul className="mt-2 flex flex-wrap gap-1.5">
            {done
              .slice(0, 12)
              .reverse()
              .map((p) => (
                <li
                  key={`${p.innings}.${p.over}`}
                  title={`Innings ${p.innings}, over ${p.over}: you ${p.bucket}, made ${p.runs}`}
                  className={`grid place-items-center min-w-9 h-9 px-1 rounded-lg text-sm font-bold num ${p.points === 10 ? 'bg-leaf text-white' : p.points ? 'bg-amber-100 text-amber-800' : 'bg-plate text-soft ring-1 ring-edge'}`}
                >
                  <span className="sr-only">Over {p.over}: </span>+{p.points}
                </li>
              ))}
          </ul>
        </div>
      )}
      <Board m={m} />
    </div>
  );
}
interface Row {
  rank: number;
  userId: string;
  name: string;
  points: number;
  right: number;
  played: number;
  streak: number;
}
interface League {
  code: string;
  name: string;
  members: number;
}
function Board({ m }: { m: MatchState }) {
  const { user, ask, say } = useSession(),
    [scope, setScope] = useState('all'),
    [form, setForm] = useState<'' | 'new' | 'join'>(''),
    [text, setText] = useState(''),
    [error, setError] = useState('');
  const leagues = useData<{ leagues: League[] }>(user ? '/leagues' : null),
    list = leagues.data?.leagues ?? [];
  const lg = list.find((l) => l.code === scope),
    at = lg || scope === 'match' ? scope : 'all';
  const board = useData<{ leaderboard: Row[] }>(
    `/matches/${m.id}/leaderboard${at === 'match' ? '?scope=match' : lg ? `?league=${lg.code}` : ''}`,
  );
  useEffect(() => {
    if (m.scored) void board.reload();
  }, [m.scored]);
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    try {
      const { league } = await api<{ league: League }>(
        form === 'new' ? '/leagues' : '/leagues/join',
        'POST',
        form === 'new' ? { name: text } : { code: text },
      );
      await leagues.reload();
      setScope(league.code);
      setForm('');
      setText('');
      say(form === 'new' ? `League made. The code is ${league.code}.` : `You joined ${league.name}.`);
    } catch (x) {
      setError((x as Error).message);
    }
  };
  const share = async () => {
    const t = `Join my league "${lg!.name}" on Krikbuzz Live. Code: ${lg!.code} ${location.origin}`;
    try {
      if (navigator.share) await navigator.share({ text: t });
      else {
        await navigator.clipboard.writeText(t);
        say('Invite copied.');
      }
    } catch {
      /* the user closed the share box */
    }
  };
  return (
    <div className="border-t border-edge">
      <h2 className="px-4 pt-4 pb-1">Leaderboard</h2>
      <Tabs
        label="Leaderboard"
        idBase="lb"
        value={at}
        onChange={setScope}
        items={[['all', 'All time'], ['match', 'This match'], ...list.map((l) => [l.code, l.name] as [string, string])]}
      />
      <div id="lb-panel" role="tabpanel" aria-labelledby={`lb-${at}`}>
        {lg && (
          <p className="flex flex-wrap items-center gap-2 px-4 py-2 bg-plate">
            Code <b className="font-board text-2xl tracking-wide">{lg.code}</b>
            <span className="text-soft">
              {lg.members} member{lg.members === 1 ? '' : 's'}
            </span>
            <button type="button" className="btn btn-line ml-auto" onClick={share}>
              <Icon name="share" />
              Invite
            </button>
          </p>
        )}
        {board.error && !board.data ? (
          <Problem text={board.error} retry={board.reload} />
        ) : !board.data ? (
          <Loading rows={4} />
        ) : !board.data.leaderboard.length ? (
          <Empty>No points yet. Predict the next over and be the first.</Empty>
        ) : (
          <table className="grid-table">
            <thead>
              <tr>
                <th scope="col">Fan</th>
                <th scope="col">Right</th>
                <th scope="col">Played</th>
                <th scope="col">Points</th>
              </tr>
            </thead>
            <tbody>
              {board.data.leaderboard.slice(0, 20).map((r) => (
                <tr key={r.userId} className={r.userId === user?.id ? 'bg-leaf/10 font-semibold' : ''}>
                  <td>
                    <span
                      className={`inline-grid place-items-center size-7 mr-2 rounded-full text-sm font-bold ${r.rank <= 3 ? ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-950'][r.rank - 1] : 'text-soft'}`}
                    >
                      {r.rank}
                    </span>
                    {r.name}
                    {r.userId === user?.id && ' (you)'}
                    {r.streak >= 3 && (
                      <span className="ml-2 rounded-full bg-amber-100 text-amber-800 px-2 text-sm">
                        🔥 {r.streak} in a row
                      </span>
                    )}
                  </td>
                  <td>{r.right}</td>
                  <td>{r.played}</td>
                  <td>
                    <b className="font-board text-xl text-leaf">{r.points}</b>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="p-4 border-t border-edge/50">
        <h3>Play with friends</h3>
        {!form ? (
          <div className="flex flex-wrap gap-2 mt-2">
            {(['new', 'join'] as const).map((f) => (
              <button
                key={f}
                type="button"
                className="btn"
                onClick={() => (user ? setForm(f) : ask('Log in to play with friends.'))}
              >
                {f === 'new' ? 'Make a league' : 'Join with a code'}
              </button>
            ))}
          </div>
        ) : (
          <form onSubmit={submit} className="mt-2">
            <label className="block mb-1" htmlFor="lg">
              {form === 'new' ? 'League name' : 'League code'}
            </label>
            <div className="flex gap-2">
              <input
                id="lg"
                className="field"
                value={text}
                onChange={(e) => setText(e.target.value)}
                required
                minLength={form === 'new' ? 2 : 6}
                maxLength={form === 'new' ? 30 : 6}
                autoComplete="off"
                autoFocus
              />
              <button className="btn btn-main">{form === 'new' ? 'Make' : 'Join'}</button>
              <button
                type="button"
                className="btn btn-line"
                onClick={() => {
                  setForm('');
                  setError('');
                }}
              >
                Cancel
              </button>
            </div>
            {error && (
              <p role="alert" className="mt-2 text-alarm">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </div>
  );
}
