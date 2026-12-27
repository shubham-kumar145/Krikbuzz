import { useEffect, useState } from 'react';
import { winChance } from '../../../shared/scoring.ts';
import { lastName, nameOf, squad, team } from '../../../shared/teams.ts';
import { api, store } from '../lib/api.ts';
import { useSession } from '../lib/hooks.tsx';
import type { MatchState, VoteCounts } from '../lib/useMatch.ts';
import { Flag } from '../ui/art.tsx';

/** A random id kept on this device, so fans can vote without an account. */
function device() {
  let id = store.get<string>('kb:device', '');
  if (!id) {
    id = crypto.randomUUID();
    store.set('kb:device', id);
  }
  return id;
}
const pct = (n: number, all: number) => (all ? Math.round((n / all) * 100) : 0);

/** "Who will win?" against our formula, and the fans' player of the match. */
export function Fans({ m }: { m: MatchState }) {
  const { say } = useSession(),
    x = m.match!,
    [mine, setMine] = useState<{ win?: string; potm?: string }>({}),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    api<{ counts: VoteCounts; mine: { win?: string; potm?: string } }>(`/matches/${m.id}/votes?device=${device()}`)
      .then((r) => {
        m.setVotes(r.counts);
        setMine(r.mine);
      })
      .catch(() => {});
    // a new loop of the demo is a new match, with new votes
  }, [m.id, x.loop]);
  const send = async (kind: 'win' | 'potm', choice: string) => {
    setBusy(true);
    try {
      await api(`/matches/${m.id}/votes`, 'POST', { kind, choice, device: device() });
      setMine((o) => ({ ...o, [kind]: choice }));
      say('Your vote is in. The totals update in a moment.');
    } catch (e) {
      say((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const c = m.votes,
    [a, b] = x.teams as [string, string],
    first = m.card.innings[0]?.batting ?? x.batFirst ?? a;
  const model = winChance(m.card),
    modelOf = (t: string) => (t === first ? model : 100 - model);
  const open = x.status === 'live' && !x.result,
    played = [...new Set(m.balls.flatMap((y) => [y.striker, y.bowler]))];
  const pool = played.length ? played : [a, b].flatMap((t) => squad(t).map((p) => p.id));
  return (
    <div className="p-4 grid gap-6">
      <section aria-labelledby="poll-h">
        <h2 id="poll-h">Who will win?</h2>
        <p className="text-soft mt-1">
          {open
            ? 'Vote, and see what other fans think next to our formula. You can change your vote.'
            : 'Voting is closed.'}
        </p>
        <div className="grid grid-cols-2 gap-2 mt-3">
          {[a, b].map((t) => (
            <button
              key={t}
              type="button"
              disabled={!open || busy}
              aria-pressed={mine.win === t}
              onClick={() => send('win', t)}
              className={`rounded-lg p-3 text-left border-2 ${mine.win === t ? 'border-leaf bg-leaf/10' : 'border-edge bg-white hover:bg-raised'} disabled:opacity-70`}
            >
              <span className="flex items-center gap-2">
                <Flag id={t} className="w-8" />
                <b>{team(t).short}</b>
                {mine.win === t && <span className="ml-auto text-leaf text-sm font-semibold">Your vote</span>}
              </span>
            </button>
          ))}
        </div>
        <dl className="mt-4 grid gap-3">
          {[
            [
              'Fans',
              (t: string) => pct(c?.win[t] ?? 0, c?.total.win ?? 0),
              `${c?.total.win ?? 0} vote${c?.total.win === 1 ? '' : 's'}`,
            ],
            ['Our formula', modelOf, 'from the score'],
          ].map(([k, f, note]) => (
            <div key={k as string}>
              <dt className="flex justify-between text-[0.95rem]">
                <span className="font-semibold">{k as string}</span>
                <span className="text-soft">{note as string}</span>
              </dt>
              <dd className="mt-1">
                <Bar a={a} b={b} v={(f as (t: string) => number)(a)} empty={k === 'Fans' && !c?.total.win} />
              </dd>
            </div>
          ))}
        </dl>
      </section>
      <section aria-labelledby="potm-h">
        <h2 id="potm-h">Fans' player of the match</h2>
        {x.status === 'upcoming' ? (
          <p className="text-soft mt-1">Voting opens when the match starts.</p>
        ) : (
          <>
            <label className="block mt-2">
              <span className="text-soft">Your pick</span>
              <select
                className="field mt-1"
                value={mine.potm ?? ''}
                disabled={busy}
                onChange={(e) => send('potm', e.target.value)}
              >
                <option value="" disabled>
                  Choose a player
                </option>
                {pool.map((id) => (
                  <option key={id} value={id}>
                    {nameOf(id)}
                  </option>
                ))}
              </select>
            </label>
            {c && c.potm.length > 0 ? (
              <ol className="mt-3 grid gap-1.5">
                {c.potm.slice(0, 3).map((p, i) => (
                  <li key={p.id} className="flex items-center gap-3">
                    <b className="w-5 text-soft">{i + 1}</b>
                    <span className="grow">{nameOf(p.id)}</span>
                    <span className="num">
                      <b>{pct(p.votes, c.total.potm)}%</b> <span className="text-soft">({p.votes})</span>
                    </span>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-soft mt-2">No votes yet.</p>
            )}
            {x.star && (
              <p className="mt-3">
                Official player of the match: <b>{lastName(x.star)}</b>
              </p>
            )}
          </>
        )}
      </section>
    </div>
  );
}
function Bar({ a, b, v, empty }: { a: string; b: string; v: number; empty?: boolean }) {
  return (
    <div
      role="img"
      aria-label={empty ? 'No votes yet' : `${team(a).name} ${v} percent, ${team(b).name} ${100 - v} percent`}
    >
      <div className="flex justify-between text-sm num">
        <span>
          {team(a).short} <b>{empty ? '-' : `${v}%`}</b>
        </span>
        <span>
          <b>{empty ? '-' : `${100 - v}%`}</b> {team(b).short}
        </span>
      </div>
      <div className="flex h-2.5 mt-0.5 rounded-full overflow-hidden bg-edge">
        {!empty && (
          <>
            <span
              style={{ width: `${v}%`, background: team(a).colors[0] }}
              className="transition-[width] duration-500"
            />
            <span style={{ background: team(b).colors[0] }} className="grow" />
          </>
        )}
      </div>
    </div>
  );
}
