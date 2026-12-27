import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ballLabel, MAX_BALLS, overs, scorecard, targetOf, winChance } from '../../../shared/scoring.ts';
import { squad, team, isAlways } from '../../../shared/teams.ts';
import type { Ball, MatchInfo } from '../../../shared/types.ts';
import { api } from '../lib/api.ts';
import { A, useMedia, useNow, useSession, useTitle } from '../lib/hooks.tsx';
import { useMatch, type MatchState } from '../lib/useMatch.ts';
import { Admin } from '../match/Admin.tsx';
import { Ask } from '../match/Ask.tsx';
import { Board } from '../match/Board.tsx';
import { Chat } from '../match/Chat.tsx';
import { Feed, SummaryCard } from '../match/Feed.tsx';
import { Fans } from '../match/Fans.tsx';
import { Moments, useMoments, useRecords } from '../match/Moments.tsx';
import { shareScore } from '../lib/share.ts';
import { useData } from '../lib/hooks.tsx';
import { Graphs } from '../match/Graphs.tsx';
import { Ground, type GroundRef } from '../match/Ground.tsx';
import { Predict } from '../match/Predict.tsx';
import { Scorecard } from '../match/Scorecard.tsx';
import { Flag, Icon, Jersey } from '../ui/art.tsx';
import { clock, day, dayYear, LiveTag, Loading, PlayerLink, Problem, Tabs, TimerBar } from '../ui/ui.tsx';

type Tab = 'feed' | 'card' | 'graphs' | 'squads' | 'predict' | 'poll' | 'chat' | 'ask';
const NAMES: Record<Tab, string> = {
  feed: 'Commentary',
  card: 'Scorecard',
  graphs: 'Stats',
  squads: 'Squads',
  predict: 'Predict',
  poll: 'Vote',
  chat: 'Chat',
  ask: 'Ask',
};

export function MatchPage({ id }: { id: string }) {
  const m = useMatch(id),
    { user } = useSession(),
    wide = useMedia('(min-width: 1024px)');
  const live = m.match?.status === 'live',
    done = m.match?.status === 'completed';
  const [tab, setTab] = useState<Tab | null>(null),
    [side, setSide] = useState<Tab>('predict'),
    [upTo, setUpTo] = useState<number | null>(null);
  const ground = useRef<GroundRef>(null),
    replay = useCallback((l: Ball[]) => ground.current?.replay(l), []);
  useTitle(m.match ? (isAlways(id) ? 'Live match' : m.match.title) : '');
  // Looking back: cut the list of balls at the chosen point, and every number on the page follows.
  const past = upTo !== null && upTo < m.balls.length ? m.balls.slice(0, upTo) : null;
  const balls = past ?? m.balls,
    card = useMemo(() => (past ? scorecard(past) : m.card), [past, m.card]);
  const records = useRecords(),
    moments = useMoments(balls, records);
  // A small score bar stays at the top once the big scoreboard has scrolled away.
  const boardRef = useRef<HTMLDivElement>(null),
    [boardGone, setBoardGone] = useState(false);
  useEffect(() => {
    const el = boardRef.current;
    if (!el) return;
    const o = new IntersectionObserver(([e]) => setBoardGone(!e.isIntersecting && e.boundingClientRect.top < 0));
    o.observe(el);
    return () => o.disconnect();
  }, [m.match?.status, !!m.balls.length]);

  if (m.error)
    return (
      <div className="panel">
        <Problem text={m.error} />
      </div>
    );
  if (!m.match)
    return (
      <div className="panel">
        <Loading rows={8} label="Loading the match" />
      </div>
    );
  if (m.match.status === 'upcoming') return <Upcoming m={m} />;
  const main: Tab[] = done ? ['card', 'feed', 'graphs', 'squads'] : ['feed', 'card', 'graphs', 'squads'],
    extra: Tab[] = live ? ['predict', 'poll', 'chat', 'ask'] : ['poll', 'ask'];
  const shown = tab && (!wide || main.includes(tab)) ? tab : main[0],
    sideTab = extra.includes(side) ? side : extra[0];
  const panel = (t: Tab) =>
    ({
      feed: () => <Feed balls={balls} card={card} summaries={m.summaries} replay={replay} moments={moments} />,
      poll: () => <Fans m={m} />,
      card: () => <Scorecard card={card} />,
      graphs: () => (
        <>
          <LookBack balls={m.balls} upTo={upTo} set={setUpTo} live={live} />
          <Graphs balls={balls} card={card} replay={replay} />
        </>
      ),
      squads: () => (
        <>
          <Preview id={id} teams={m.match!.teams} />
          <Squads teams={m.match!.teams} />
        </>
      ),
      predict: () => <Predict m={m} />,
      chat: () => <Chat m={m} />,
      ask: () => <Ask id={id} balls={m.balls} replay={replay} />,
    })[t]();
  const list = wide
    ? main
    : live
      ? (['feed', 'predict', 'poll', 'card', 'chat', 'ask', 'graphs', 'squads'] as Tab[])
      : [...main, ...extra];
  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_23.5rem] xl:grid-cols-[minmax(0,1fr)_26rem] items-start">
      <div className="grid gap-4 min-w-0">
        <Status m={m} />
        {past && <PastBar at={past.at(-1)!} live={live} back={() => setUpTo(null)} />}
        <div ref={boardRef}>
          <Board match={m.match} card={card} balls={balls} />
        </div>
        {boardGone && <MiniBar m={m} />}
        <Moments balls={balls} card={card} live={live && !past} records={records} replay={replay} />
        {m.missed && (
          <div
            key={m.missed.balls}
            role="status"
            className="moment-in group relative overflow-hidden flex items-center gap-3 rounded-xl bg-amber-50 ring-1 ring-amber-200 text-chalk px-4 py-3"
          >
            <TimerBar ms={8000} onDone={m.clearMissed} className="bg-amber-400" />
            <p className="grow">
              You missed <b>{m.missed.balls} balls</b>: {m.missed.runs} runs and {m.missed.wickets} wicket
              {m.missed.wickets === 1 ? '' : 's'}. They are all in the list below.
            </p>
            <button type="button" className="btn btn-main" onClick={m.clearMissed}>
              Got it
            </button>
          </div>
        )}
        <Ground ref={ground} m={m} />
        {!wide && <ThisMatch m={m} />}
        {done && m.summaries.length > 0 && (
          <div className="rounded-lg overflow-hidden divide-y divide-edge">
            {m.summaries.map((s) => (
              <SummaryCard key={s.innings} s={s} balls={m.balls} replay={replay} />
            ))}
          </div>
        )}
        <section className="panel overflow-hidden" aria-label="Match details">
          <Tabs<Tab>
            label="Match details"
            idBase="main"
            value={shown}
            onChange={setTab}
            items={list.map((t): [Tab, string] => [t, NAMES[t]])}
          />
          <div id="main-panel" role="tabpanel" aria-labelledby={`main-${shown}`}>
            {panel(shown)}
          </div>
        </section>
      </div>
      {wide && (
        <aside className="grid gap-4 rounded-lg" aria-label="Play along">
          <section className="panel overflow-hidden">
            <Tabs<Tab>
              label="Play along"
              idBase="side"
              value={sideTab}
              onChange={setSide}
              items={extra.map((t): [Tab, string] => [t, NAMES[t]])}
            />
            <div id="side-panel" role="tabpanel" aria-labelledby={`side-${sideTab}`}>
              {panel(sideTab)}
            </div>
          </section>
          <ThisMatch m={m} />
          {live && user?.role === 'admin' && <Admin m={m} />}
        </aside>
      )}
      {!wide && live && user?.role === 'admin' && <Admin m={m} />}
    </div>
  );
}
/** Above the score only when something needs saying: offline, reconnecting, or the result day of an old match. */
function Status({ m }: { m: MatchState }) {
  const x = m.match!,
    off = m.link === 'offline' || m.link === 'reconnecting';
  if (off)
    return (
      <p role="status" className="font-semibold text-alarm">
        {m.link === 'offline'
          ? `You are offline.${m.savedAt ? ` Score saved at ${clock(m.savedAt)}.` : ' Showing the last score we got.'}`
          : 'Reconnecting. You will get every missed ball.'}
      </p>
    );
  if (x.status !== 'completed') return null;
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
      <span className="font-semibold">{dayYear(x.startsAt)}</span>
      {x.star && (
        <span>
          Player of the match: <PlayerLink id={x.star} className="font-semibold" />
        </span>
      )}
    </div>
  );
}
/** The match details and the two match actions, in their own card beside (or on phones, below) the play. */
function ThisMatch({ m }: { m: MatchState }) {
  const x = m.match!,
    live = x.status === 'live',
    off = m.link === 'offline' || m.link === 'reconnecting';
  return (
    <section className="panel p-4 grid gap-3" aria-labelledby="this-match">
      <h2 id="this-match" className="!text-[0.85rem] !font-sans font-bold uppercase tracking-wider text-soft">
        This match
      </h2>
      <ul className="grid gap-1.5 text-[0.97rem]">
        <li className="flex items-center gap-2">
          {live ? (
            off ? (
              <span className="text-alarm font-semibold">Not connected</span>
            ) : (
              <LiveTag />
            )
          ) : (
            <span className="font-semibold">{dayYear(x.startsAt)}</span>
          )}
        </li>
        <li className="flex items-center gap-2">
          <span aria-hidden="true">🏟️</span>
          <span>
            {isAlways(x.id) ? 'Simulated match' : `${x.season} ${x.stage}`} · {x.venue}
          </span>
        </li>
        {live && !off && (
          <li className="flex items-center gap-2 num">
            <span aria-hidden="true">👥</span>
            {m.fans} fan{m.fans === 1 ? '' : 's'} watching now
          </li>
        )}
      </ul>
      {(m.balls.length > 0 || live) && (
        <div className="grid gap-2">
          {m.balls.length > 0 && <ShareButton m={m} />}
          {live && <WicketAlerts id={x.id} />}
        </div>
      )}
    </section>
  );
}
function LookBack({
  balls,
  upTo,
  set,
  live,
}: {
  balls: Ball[];
  upTo: number | null;
  set(n: number | null): void;
  live: boolean;
}) {
  if (balls.length < 8) return null;
  const at = Math.min(upTo ?? balls.length, balls.length),
    b = balls[at - 1],
    back = at < balls.length;
  return (
    <div
      className={`px-4 py-3 flex flex-wrap items-center gap-x-4 border-b border-edge/50 ${back ? 'bg-amber-50' : 'bg-plate'}`}
    >
      <label htmlFor="back" className="font-semibold">
        {back ? `Score after innings ${b.innings}, ball ${ballLabel(b)}` : 'Go back in the match'}
      </label>
      <input
        id="back"
        type="range"
        min={1}
        max={balls.length}
        value={at}
        aria-valuetext={`Innings ${b.innings}, ball ${ballLabel(b)}, ${b.score.runs} for ${b.score.wickets}`}
        onChange={(e) => {
          const n = Number(e.target.value);
          set(n >= balls.length ? null : n);
        }}
        className="grow basis-52"
      />
      {back && (
        <button type="button" className="btn btn-main" onClick={() => set(null)}>
          {live ? 'Back to live' : 'Back to the end'}
        </button>
      )}
    </div>
  );
}
function WicketAlerts({ id }: { id: string }) {
  const { user, ask, config, say } = useSession(),
    [on, setOn] = useState(
      () => 'Notification' in window && Notification.permission === 'granted' && localStorage.getItem('kb:push') === id,
    ),
    [busy, setBusy] = useState(false);
  if (!('serviceWorker' in navigator) || !('PushManager' in window) || !config?.pushKey) return null;
  const toggle = async () => {
    if (!user) return ask('Log in to get match alerts.');
    setBusy(true);
    try {
      const reg = await navigator.serviceWorker.ready,
        old = await reg.pushManager.getSubscription();
      if (on) {
        if (old) {
          await api('/push/unsubscribe', 'POST', { endpoint: old.endpoint });
          await old.unsubscribe();
        }
        localStorage.removeItem('kb:push');
        setOn(false);
        say('Match alerts are off.');
        return;
      }
      if ((await Notification.requestPermission()) !== 'granted')
        return say('Allow notifications in your browser settings to get match alerts.');
      const s =
        old ?? (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: config.pushKey }));
      await api('/push/subscribe', 'POST', { matchId: id, subscription: s.toJSON() });
      localStorage.setItem('kb:push', id);
      setOn(true);
      say('Match alerts are on: wickets, fifties and hundreds, records, a close finish, and the start.');
    } catch {
      say('Match alerts could not be changed. Try again.');
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      className={`btn ${on ? 'btn-main' : 'btn-line'}`}
      aria-pressed={on}
      disabled={busy}
      onClick={toggle}
    >
      <Icon name="bell" />
      <span>{on ? 'Match alerts on' : 'Get match alerts'}</span>
    </button>
  );
}
function Upcoming({ m }: { m: MatchState }) {
  const x = m.match!,
    now = useNow(1000),
    left = Math.max(0, x.startsAt - now),
    d = Math.floor(left / 86_400_000),
    h = Math.floor(left / 3_600_000) % 24,
    min = Math.floor(left / 60_000) % 60,
    s = Math.floor(left / 1000) % 60;
  return (
    <div className="grid gap-4">
      <section className="panel band !border-0 p-5 sm:p-8 text-center">
        <p className="text-soft">
          {x.season} {x.stage}, {x.venue}
        </p>
        <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3 sm:gap-8 my-6">
          {[0, 1].map((i) => (
            <div key={i} className={i ? 'order-3' : ''}>
              <Flag id={x.teams[i]} className="w-20 sm:w-32 mx-auto rounded ring-2 ring-white/50 shadow-lg" />
              <h1 className="!text-[clamp(1.4rem,1rem+2vw,2.6rem)] mt-3">
                {x.teams[i] ? team(x.teams[i]!).name : x.slots?.[i]}
              </h1>
            </div>
          ))}
          <span className="order-2 text-soft">against</span>
        </div>
        <p className="font-semibold">
          {day(x.startsAt)}, {clock(x.startsAt)}
        </p>
        <div className="flex justify-center mt-3">
          <WicketAlerts id={x.id} />
        </div>
        {left > 0 ? (
          <div
            className="flex justify-center gap-2.5 sm:gap-6 mt-4 text-[clamp(2.3rem,11vw,3.75rem)]"
            role="timer"
            aria-label={`Starts in ${d} days, ${h} hours and ${min} minutes`}
          >
            {(
              [
                [d, 'days'],
                [h, 'hours'],
                [min, 'minutes'],
                [s, 'seconds'],
              ] as const
            ).map(([v, t]) => (
              <span key={t} aria-hidden="true">
                <Plates2 v={v} />
                <span className="block font-sans text-base text-soft mt-2">{t}</span>
              </span>
            ))}
          </div>
        ) : (
          <p className="mt-4 font-semibold" role="status">
            Starting now. The first ball is on its way.
          </p>
        )}
      </section>
      {x.teams[0] && x.teams[1] && (
        <section className="panel overflow-hidden">
          <Preview id={x.id} teams={x.teams} />
        </section>
      )}
      <div className="grid gap-4 md:grid-cols-2">
        {x.teams.map(
          (t) =>
            t && (
              <section key={t} className="panel p-4">
                <SquadList t={t} />
              </section>
            ),
        )}
      </div>
    </div>
  );
}
function SquadList({ t }: { t: string }) {
  return (
    <>
      <h2>{team(t).name}</h2>
      <ul className="mt-3 grid gap-1">
        {squad(t).map((p) => (
          <li key={p.id} className="flex items-center gap-3 border-t border-edge/40 pt-1">
            <Jersey player={p} teamId={t} className="w-10" />
            <PlayerLink id={p.id} tag className="font-semibold" />
            <span className="ml-auto text-soft">{p.role}</span>
          </li>
        ))}
      </ul>
    </>
  );
}
const Squads = ({ teams }: { teams: (string | null)[] }) => (
  <div className="grid gap-6 p-4 md:grid-cols-2">
    {teams.map(
      (t) =>
        t && (
          <div key={t}>
            <SquadList t={t} />
          </div>
        ),
    )}
  </div>
);
/** While someone looks back in the match, every number on the page is old, so this says so right above the scoreboard. */
const PastBar = ({ at, live, back }: { at: Ball; live: boolean; back(): void }) => (
  <div
    role="status"
    className="flex flex-wrap items-center gap-3 rounded-xl bg-amber-50 ring-1 ring-amber-200 px-4 py-2"
  >
    <p className="grow font-semibold">
      Showing the score after innings {at.innings}, ball {ballLabel(at)}
    </p>
    <button type="button" className="btn btn-main" onClick={back}>
      {live ? 'Back to live' : 'Back to the end'}
    </button>
  </div>
);
function ShareButton({ m }: { m: MatchState }) {
  const { say } = useSession(),
    [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      className="btn btn-line"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        try {
          if ((await shareScore(m.match!, m.card)) === 'saved') say('The score picture is saved in your downloads.');
        } catch {
          say('The picture could not be made. Try again.');
        } finally {
          setBusy(false);
        }
      }}
    >
      <Icon name="share" />
      <span>Share the score</span>
    </button>
  );
}
/** The small score bar that stays at the top while the fan scrolls down. */
function MiniBar({ m }: { m: MatchState }) {
  const card = m.card,
    inn = card.innings.at(-1);
  if (!inn) return null;
  const target = targetOf(card),
    c = winChance(card),
    A = team(card.innings[0].batting),
    B = team(card.innings[0].bowling);
  const line = card.done
    ? m.match!.result
    : inn.no === 2 && target !== null
      ? `Need ${target - inn.runs} from ${MAX_BALLS - inn.legal}`
      : null;
  return (
    <div
      className="band fixed top-15 inset-x-0 z-20 border-t border-white/15 shadow-lg"
      role="region"
      aria-label="Score"
    >
      <div className="max-w-[88rem] mx-auto px-4 h-12 flex items-center gap-3 sm:gap-5 num">
        <Flag id={inn.batting} className="w-8 max-sm:hidden" />
        <b className="font-board text-xl sm:text-2xl whitespace-nowrap">
          {team(inn.batting).short} {inn.runs}/{inn.wickets}
        </b>
        <span className="text-soft whitespace-nowrap">({overs(inn.legal)})</span>
        {line && <span className="font-semibold truncate min-w-0">{line}</span>}
        {!card.done && (
          <span className="ml-auto flex items-center gap-2 text-sm max-sm:hidden">
            <span>
              {A.short} {c}%
            </span>
            <span className="flex w-28 h-2 rounded-full overflow-hidden ring-1 ring-white/40">
              <span style={{ width: `${c}%`, background: A.colors[0] }} />
              <span style={{ background: B.colors[0] }} className="grow" />
            </span>
            <span>
              {100 - c}% {B.short}
            </span>
          </span>
        )}
        <button
          type="button"
          className="ml-auto sm:ml-0 btn !bg-white/15 !text-white !min-h-9 !py-0.5"
          onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}
        >
          Top
        </button>
      </div>
    </div>
  );
}
interface PreviewData {
  h2h: { played: number; wins: Record<string, number>; last: MatchInfo[] };
  form: Record<string, string[]>;
  venue: { matches: number; avgFirst: number | null; highest: number | null; batFirstWins: number };
}
/** Facts before (and during) a match: past games between the teams, recent form, and the ground. */
function Preview({ id, teams }: { id: string; teams: (string | null)[] }) {
  const { data } = useData<{ preview: PreviewData | null }>(`/matches/${id}/preview`),
    p = data?.preview,
    [a, b] = teams as [string, string];
  if (!p || !a || !b) return null;
  return (
    <div className="p-4 grid gap-4 sm:grid-cols-3 border-b border-edge/50" aria-label="Match facts">
      <div>
        <h3>Head to head</h3>
        {p.h2h.played ? (
          <>
            <p className="mt-1 num">
              <b className="font-board text-3xl">{p.h2h.wins[a] ?? 0}</b>{' '}
              <span className="text-soft">{team(a).short}</span> <span className="mx-1 text-soft">–</span>{' '}
              <span className="text-soft">{team(b).short}</span>{' '}
              <b className="font-board text-3xl">{p.h2h.wins[b] ?? 0}</b>
            </p>
            <p className="text-soft text-sm">
              {p.h2h.played} league match{p.h2h.played === 1 ? '' : 'es'}
            </p>
            <ul className="mt-1 text-sm">
              {p.h2h.last.map((x) => (
                <li key={x.id} className="truncate">
                  <A href={`/match/${x.id}`} className="link">
                    {x.result}
                  </A>
                </li>
              ))}
            </ul>
          </>
        ) : (
          <p className="mt-1 text-soft">They have not met in the league yet.</p>
        )}
      </div>
      <div>
        <h3>Recent form</h3>
        <ul className="mt-2 grid gap-2">
          {[a, b].map((t) => (
            <li key={t} className="flex items-center gap-2">
              <Flag id={t} className="w-7" />
              <span className="w-12 font-semibold">{team(t).short}</span>
              <span className="flex gap-1">
                {(p.form[t] ?? []).length ? (
                  p.form[t].map((r, i) => (
                    <span
                      key={i}
                      className={`grid place-items-center size-7 rounded text-sm font-bold ${r === 'W' ? 'bg-leaf text-white' : r === 'L' ? 'bg-ball text-white' : 'bg-raised'}`}
                    >
                      {r}
                    </span>
                  ))
                ) : (
                  <span className="text-soft text-sm">No matches yet</span>
                )}
              </span>
            </li>
          ))}
        </ul>
        <p className="text-soft text-sm mt-1">Oldest on the left.</p>
      </div>
      <div>
        <h3>The ground</h3>
        {p.venue.matches ? (
          <dl className="mt-1 grid grid-cols-[1fr_auto] gap-x-3 num">
            <dt className="text-soft">Average first innings</dt>
            <dd className="font-semibold">{p.venue.avgFirst}</dd>
            <dt className="text-soft">Highest first innings</dt>
            <dd className="font-semibold">{p.venue.highest}</dd>
            <dt className="text-soft">Won batting first</dt>
            <dd className="font-semibold">
              {p.venue.batFirstWins} of {p.venue.matches}
            </dd>
          </dl>
        ) : (
          <p className="mt-1 text-soft">No league matches here yet.</p>
        )}
      </div>
    </div>
  );
}
const Plates2 = ({ v }: { v: number }) => (
  <span className="inline-flex gap-[0.05em]">
    {[...String(v).padStart(2, '0')].map((c, i) => (
      <span key={i} className="plate">
        <span key={c}>{c}</span>
      </span>
    ))}
  </span>
);
