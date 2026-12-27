import { useState, type FormEvent } from 'react';
import { api } from '../lib/api.ts';
import { useData, useSession, useTitle } from '../lib/hooks.tsx';
import { Dialog, Loading, Problem, Section } from '../ui/ui.tsx';

interface MyStats {
  played: number;
  right: number;
  close: number;
  points: number;
  bestStreak: number;
  rank: number | null;
  leagues: number;
  recent: {
    matchId: string;
    innings: number;
    over: number;
    bucket: string;
    runs: number | null;
    points: number | null;
    at: number;
  }[];
}
const initials = (n: string) =>
  n
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0]!.toUpperCase())
    .join('') || '?';

export function AccountPage() {
  useTitle('Your account');
  const { user, ready, ask, leave, say, update } = useSession(),
    [open, setOpen] = useState(false),
    [error, setError] = useState(''),
    [editing, setEditing] = useState(false),
    [nameError, setNameError] = useState('');
  const stats = useData<MyStats>(user ? '/me/stats' : null).data;
  if (!ready)
    return (
      <div className="panel">
        <Loading />
      </div>
    );
  if (!user)
    return (
      <section className="panel overflow-hidden max-w-2xl">
        <div className="band p-6 sm:p-8">
          <h1 className="text-white">Your account</h1>
          <p className="mt-2 text-soft max-w-[46ch]">
            Watching is free and needs no account. Log in to play along with other fans.
          </p>
        </div>
        <ul className="grid sm:grid-cols-3 gap-3 p-5">
          {[
            ['🎯', 'Predict overs', 'Score points for every right pick.'],
            ['🏆', 'Climb the board', 'Play in leagues with your friends.'],
            ['💬', 'Chat live', 'Talk with fans during the match.'],
          ].map(([i, t, d]) => (
            <li key={t} className="rounded-xl bg-plate ring-1 ring-edge p-4">
              <span className="text-2xl" aria-hidden="true">
                {i}
              </span>
              <b className="block mt-1">{t}</b>
              <span className="text-soft text-[0.95rem]">{d}</span>
            </li>
          ))}
        </ul>
        <div className="px-5 pb-6">
          <button type="button" className="btn btn-main !min-h-12 !px-6" onClick={() => ask()}>
            Log in or create an account
          </button>
        </div>
      </section>
    );
  const download = async () => {
    try {
      const b = new Blob([JSON.stringify(await api('/me/export'), null, 2)], { type: 'application/json' }),
        a = document.createElement('a');
      a.href = URL.createObjectURL(b);
      a.download = 'krikbuzz-live-my-data.json';
      a.click();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch (e) {
      say((e as Error).message);
    }
  };
  const remove = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError('');
    try {
      await api('/me', 'DELETE', { password: new FormData(e.currentTarget).get('password') });
      setOpen(false);
      leave();
      say('Your account and data are deleted.');
    } catch (x) {
      setError((x as Error).message);
    }
  };
  const rename = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setNameError('');
    try {
      const r = await api<{ user: typeof user }>('/me', 'PATCH', { name: new FormData(e.currentTarget).get('name') });
      update({ ...user, ...r.user });
      setEditing(false);
      say('Your name is changed.');
    } catch (x) {
      setNameError((x as Error).message);
    }
  };
  const acc = stats && stats.played ? Math.round(((stats.right + stats.close * 0.3) / stats.played) * 100) : null;
  const tiles: [string, string | number, string][] = stats
    ? [
        ['Points', stats.points, 'from predictions'],
        ['Rank', stats.rank ? `#${stats.rank}` : '-', 'among all fans'],
        ['Right picks', `${stats.right}/${stats.played}`, `${stats.close} close`],
        ['Accuracy', acc === null ? '-' : `${acc}%`, 'close picks = 30%'],
        ['Best streak', stats.bestStreak, 'right in a row'],
        ['Leagues', stats.leagues, 'with friends'],
      ]
    : [];
  return (
    <div className="grid gap-5">
      <section className="panel overflow-hidden !border-0">
        <div className="band p-5 sm:p-8 flex flex-wrap items-center gap-5 sm:gap-6">
          <span
            className="grid place-items-center size-24 shrink-0 rounded-full bg-white text-deep font-board font-extrabold text-4xl shadow-lg ring-4 ring-white/30"
            aria-hidden="true"
          >
            {initials(user.name)}
          </span>
          <div className="grow min-w-0">
            {editing ? (
              <form onSubmit={rename} className="flex flex-wrap gap-2 items-center">
                <label className="sr-only" htmlFor="nm">
                  Your name
                </label>
                <input
                  id="nm"
                  name="name"
                  defaultValue={user.name}
                  className="field !w-64 max-w-full"
                  required
                  minLength={2}
                  maxLength={40}
                  autoFocus
                />
                <button className="btn !bg-white !text-deep">Save</button>
                <button
                  type="button"
                  className="btn !bg-white/15 !text-white"
                  onClick={() => {
                    setEditing(false);
                    setNameError('');
                  }}
                >
                  Cancel
                </button>
                {nameError && (
                  <p role="alert" className="basis-full text-red-100">
                    {nameError}
                  </p>
                )}
              </form>
            ) : (
              <h1 className="text-white flex flex-wrap items-center gap-3">
                {user.name}
                <button
                  type="button"
                  className="btn !min-h-9 !text-sm !bg-white/15 hover:!bg-white/25 !text-white font-sans"
                  onClick={() => setEditing(true)}
                >
                  Edit name
                </button>
              </h1>
            )}
            <p className="text-soft mt-2 wrap-anywhere">{user.email}</p>
            <p className="flex flex-wrap gap-2 mt-3 text-sm">
              <span className="rounded-full bg-white/15 px-2.5 py-0.5">{user.role === 'admin' ? 'Admin' : 'Fan'}</span>
              {user.google && (
                <span className="rounded-full bg-white px-2.5 py-0.5 text-chalk font-semibold">Google account</span>
              )}
              {user.since && (
                <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                  Joined {new Date(user.since).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}
                </span>
              )}
            </p>
          </div>
        </div>
        {!stats ? (
          <Loading rows={2} />
        ) : (
          <dl className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 divide-x divide-y lg:divide-y-0 divide-edge">
            {tiles.map(([k, v, n]) => (
              <div key={k} className="p-5 flex flex-col gap-1.5 items-start">
                <dt className="text-soft text-sm leading-snug">
                  {k}
                  <span className="block text-[0.8rem]">{n}</span>
                </dt>
                <dd className="order-first font-board font-extrabold text-3xl leading-none num text-leaf mb-1">{v}</dd>
              </div>
            ))}
          </dl>
        )}
      </section>
      <div className="grid gap-5 md:grid-cols-2 items-start">
        <Section title="Last predictions">
          {!stats?.recent.length ? (
            <p className="px-4 pb-5 text-soft">
              No predictions scored yet. Open the live match and pick the next over.
            </p>
          ) : (
            <ul className="pb-2">
              {stats.recent.map((p) => (
                <li
                  key={`${p.matchId}${p.at}`}
                  className="flex items-center gap-3 px-4 py-2.5 border-t border-edge/70 num"
                >
                  <span
                    className={`grid place-items-center size-9 rounded-full font-bold text-sm ${p.points === 10 ? 'bg-leaf text-white' : p.points ? 'bg-amber-100 text-amber-800' : 'bg-plate text-soft'}`}
                  >
                    +{p.points}
                  </span>
                  <span className="grow">
                    Over {p.over}, innings {p.innings}
                    <span className="block text-soft text-sm">
                      You picked {p.bucket}, it was {p.runs}
                    </span>
                  </span>
                  <span className="text-soft text-sm">
                    {new Date(p.at).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Section>
        <div className="grid gap-5">
          <Section title="Sign-in">
            <div className="px-4 pb-4 grid gap-3">
              <p className="text-soft">
                {user.google
                  ? user.hasPassword
                    ? 'You can log in with Google or with your password.'
                    : 'You log in with Google.'
                  : 'You log in with your email and password.'}
              </p>
              <div className="flex flex-wrap gap-2">
                <button type="button" className="btn btn-main" onClick={leave}>
                  Log out
                </button>
                <button
                  type="button"
                  className="btn btn-line"
                  onClick={async () => {
                    try {
                      await api('/me/logout-everywhere', 'POST');
                      leave();
                      say('You are logged out on all devices.');
                    } catch (e) {
                      say((e as Error).message);
                    }
                  }}
                >
                  Log out on all devices
                </button>
              </div>
            </div>
          </Section>
          <Section title="Your data">
            <p className="px-4 text-soft">Download a copy of everything we hold about you, or delete it all.</p>
            <div className="flex flex-wrap gap-2 p-4">
              <button type="button" className="btn btn-line" onClick={download}>
                Download my data
              </button>
              {user.role !== 'admin' && (
                <button type="button" className="btn btn-line !text-alarm" onClick={() => setOpen(true)}>
                  Delete my account
                </button>
              )}
            </div>
          </Section>
        </div>
      </div>
      <Dialog
        open={open}
        onClose={() => {
          setOpen(false);
          setError('');
        }}
        title="Delete your account?"
      >
        <p>
          This deletes your account, predictions, points, chat messages and the leagues you made. It can't be undone.
        </p>
        <form onSubmit={remove} className="grid gap-4 mt-4">
          {user.hasPassword === false ? (
            <label className="grid gap-1">
              Type DELETE to confirm
              <input name="password" className="field" required autoComplete="off" />
            </label>
          ) : (
            <label className="grid gap-1">
              Enter your password
              <input name="password" type="password" className="field" required autoComplete="current-password" />
            </label>
          )}
          {error && (
            <p role="alert" className="text-alarm">
              {error}
            </p>
          )}
          <div className="flex gap-2">
            <button className="btn !bg-ball !text-white">Delete my account</button>
            <button type="button" className="btn btn-line" onClick={() => setOpen(false)}>
              Keep it
            </button>
          </div>
        </form>
      </Dialog>
    </div>
  );
}
interface StatusData {
  upSeconds: number;
  servers: number;
  bus: string;
  database: { ok: boolean; ms: number };
  fans: number;
  delayMs: { typical: number; slowest5percent: number; balls: number };
  hub: { ballsSent: number; replays: number; gapsFixed: number; slowClosed: number };
  ai: {
    providers: {
      model: string;
      calls: number;
      errors: number;
      lastError: string;
      usedToday: number;
      perDay: number;
      averageMs: number;
    }[];
    commentary: { ai: number; thrownAway: number };
    ask: { ai: number; code: number; refused: number; thrownAway: number };
    chat: { checked: number; blockedByWords: number; blockedByAi: number };
  };
}
export function StatusPage() {
  useTitle('Live status');
  const { data: s, error, reload } = useData<StatusData>('/status', 3000);
  const List = ({ rows }: { rows: [string, string | number][] }) => (
    <dl className="px-4 pb-4 num">
      {rows.map(([k, v]) => (
        <div key={k} className="flex justify-between gap-6 py-2 border-t border-edge/50">
          <dt className="text-soft">{k}</dt>
          <dd className="font-semibold text-right">{v}</dd>
        </div>
      ))}
    </dl>
  );
  if (error && !s)
    return (
      <div className="panel">
        <Problem text={error} retry={reload} />
      </div>
    );
  if (!s)
    return (
      <div className="panel">
        <Loading />
      </div>
    );
  const h = Math.floor(s.upSeconds / 3600),
    m = Math.floor(s.upSeconds / 60) % 60;
  return (
    <div className="grid gap-5">
      <div>
        <h1>Live status</h1>
        <p className="text-soft mt-2">Real numbers from this server. They update every 3 seconds.</p>
      </div>
      <div className="grid gap-5 md:grid-cols-2 items-start">
        <Section title="Live updates">
          <List
            rows={[
              ['Fans on the demo match', s.fans],
              ['Usual time to send a ball', `${s.delayMs.typical} ms`],
              ['95% of balls are sent within', `${s.delayMs.slowest5percent} ms`],
              ['Fans who got missed balls back', s.hub.replays],
              ['Slow connections closed', s.hub.slowClosed],
            ]}
          />
        </Section>
        <Section title="Servers">
          <List
            rows={[
              ['Running for', `${h} h ${m} min`],
              ['Servers', s.servers],
              ['Message link', s.bus],
              ['Database', s.database.ok ? `Working, ${s.database.ms} ms` : 'Not reachable'],
            ]}
          />
        </Section>
        <Section title="AI safety">
          <List
            rows={[
              ['Commentary lines written by AI', s.ai.commentary.ai],
              ['AI lines thrown away by our checks', s.ai.commentary.thrownAway + s.ai.ask.thrownAway],
              ['Questions answered', s.ai.ask.ai + s.ai.ask.code],
              ['Questions refused', s.ai.ask.refused],
              ['Chat messages checked', s.ai.chat.checked],
              ['Chat messages blocked', s.ai.chat.blockedByWords + s.ai.chat.blockedByAi],
            ]}
          />
        </Section>
        <Section title="AI services">
          {s.ai.providers.length ? (
            s.ai.providers.map((p) => (
              <List
                key={p.model}
                rows={[
                  ['Model', p.model],
                  ['Calls in 24 hours', `${p.usedToday} of ${p.perDay}`],
                  ['Average time', `${p.averageMs} ms`],
                  ['Errors', p.errors ? `${p.errors}, last: ${p.lastError}` : '0'],
                ]}
              />
            ))
          ) : (
            <p className="px-4 pb-5">
              AI is off because no key is set. The site uses ready-made lines and code answers.
            </p>
          )}
        </Section>
      </div>
    </div>
  );
}
