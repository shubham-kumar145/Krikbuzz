import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState, type ReactNode } from 'react';
import { ballLabel, overs, runRate } from '../../../shared/scoring.ts';
import { isCaptain, lastName, team } from '../../../shared/teams.ts';
import type { Ball } from '../../../shared/types.ts';
import { lineIn, saveSettings, useMedia, useNow, useSettings, type Settings } from '../lib/hooks.tsx';
import { playSound, speak, wakeSound } from '../lib/sound.ts';
import { REACTIONS, type MatchState } from '../lib/useMatch.ts';
import type { Cam, View } from '../stadium/plan.ts';
import { breakFor, holdFor, keyMoments, partyOf } from '../../../shared/insights.ts';
import { Flag, Icon } from '../ui/art.tsx';

export interface GroundRef {
  replay(list: Ball[]): void;
}
const canDo3D = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if ((n.deviceMemory ?? 8) <= 2 || n.connection?.saveData) return false;
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
};
const REPLAY_MS = 2600;
type Speed = 1 | 2 | 4;
const big = (b: Ball) => !!b.wicket || b.batRuns >= 4;

/**
 * The stadium. It plays each new ball, and works like a video player:
 * pause, go back, watch from any ball on the timeline at 1x, 2x or 4x, then catch up and go back to LIVE.
 */
export const Ground = forwardRef<GroundRef, { m: MatchState }>(function Ground({ m }, ref) {
  const { view, sound, speak: talk, lang, cam, night, replays, caller } = useSettings(),
    calm = useMedia('(prefers-reduced-motion: reduce)'),
    phone = useMedia('(max-width: 767px)');
  const [auto] = useState<'3d' | '2d'>(() => (canDo3D() ? '3d' : '2d'));
  // Phones start with the stadium off (it saves data and battery); the poster below turns it on, and the choice is kept.
  const mode = view === 'auto' ? (phone ? 'off' : calm ? '2d' : auto) : view;
  const watch = (v: '3d' | '2d') => {
    if (v === '3d' && auto === '2d') v = '2d';
    saveSettings({ view: v });
  };
  const box = useRef<HTMLDivElement>(null),
    canvas = useRef<HTMLCanvasElement>(null),
    stage = useRef<View | null>(null),
    timer = useRef(0);
  const [track, setTrack] = useState<number | null>(null),
    [floats, setFloats] = useState<{ id: number; e: string; x: number }[]>([]);
  const [replaying, setReplaying] = useState<Ball | null>(null),
    [instantOn, setInstantOn] = useState(false),
    [call, setCall] = useState<{ text: string; key: number; out: boolean; who: string } | null>(null),
    [failed, setFailed] = useState(false),
    [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false),
    [speed, setSpeed] = useState<Speed>(1);
  const live = m.match?.status === 'live',
    moving = live && !m.match!.paused && m.link === 'live',
    interval = moving ? m.match!.interval : 0;
  const latest = useRef({ interval, sound, talk, lang, cam, replays, caller, speed });
  latest.current = { interval, sound, talk, lang, cam, replays, caller, speed };

  const colors = useCallback(() => {
    const b = m.balls.at(-1),
      [x, y] = b ? [b.batting, b.bowling] : (m.match?.teams ?? []);
    return x && y ? { batting: team(x).colors as string[], bowling: team(y).colors as string[] } : null;
  }, [m.balls, m.match]);
  useEffect(() => {
    if (mode === 'off' || !canvas.current) return;
    let gone = false,
      v: View | null = null;
    setReady(false);
    const el = canvas.current;
    (async () => {
      if (mode === '3d') {
        const [{ Stadium3D }] = await Promise.all([
          import('../stadium/stadium3d.ts'),
          document.fonts?.load('800 40px "Big Shoulders Display"').catch(() => {}),
        ]);
        if (gone) return;
        v = new Stadium3D(el);
      } else {
        const { Field2D } = await import('../stadium/field2d.ts');
        if (gone) return;
        v = new Field2D(el, calm);
      }
      stage.current = v;
      const c = colors();
      if (c) v.wait(c, latest.current.interval);
      v.run(true);
      setReady(true);
    })().catch(() => {
      if (!gone) {
        if (mode === '3d') saveSettings({ view: '2d' });
        else setFailed(true);
      }
    });
    const size = new ResizeObserver(() => stage.current?.resize());
    size.observe(el);
    let seen = true;
    const go = () => stage.current?.run(seen && !document.hidden); // no drawing when nobody can see it
    const eye = new IntersectionObserver(([e]) => {
      seen = e.isIntersecting;
      go();
    });
    eye.observe(el);
    document.addEventListener('visibilitychange', go);
    return () => {
      gone = true;
      size.disconnect();
      eye.disconnect();
      document.removeEventListener('visibilitychange', go);
      stage.current = null;
      v?.dispose();
    };
    // colors is read once when the stage opens; later changes arrive with the next ball
  }, [mode, calm]);
  useEffect(() => {
    const c = colors();
    if ((c && !m.balls.length) || (c && !live)) stage.current?.wait(c!, interval);
  }, [ready, live, interval, colors, m.balls.length]);
  useEffect(() => {
    if (!moving) {
      const c = colors();
      if (c) stage.current?.wait(c, 0);
    }
  }, [moving, colors]);
  useEffect(() => {
    stage.current?.night?.(night);
  }, [night, ready]);

  // ---- Playing balls ----
  const ballsNow = useRef(m.balls);
  ballsNow.current = m.balls;
  const idNow = useRef('');
  idNow.current = m.match?.id ?? '';
  const wonBy = useRef<string | null>(null); // the winner, once the match is over
  /** The match is won and the stadium is showing its last ball: the winners celebrate on the field. */
  const cheerWin = useCallback(() => {
    const w = wonBy.current,
      last = ballsNow.current.at(-1);
    if (w && last && shown.current === last.seq) stage.current?.victory?.(w === last.batting ? 'batting' : 'bowling');
  }, []);
  const queue = useRef<Ball[]>([]); // balls waiting to be shown (a replay or highlights)
  const follow = useRef(false); // after the queue, keep playing the next balls until we reach the live one
  const rush = useRef(false); // catching up after an instant replay: at least 2x
  const instant = useRef<number | null>(null),
    shown = useRef(0),
    hold = useRef(false),
    due = useRef(0),
    rate = useRef(1);
  /** Plays a ball. Wickets, fifties, hundreds and big hits stay on screen 1-3 s longer, the same pause the server makes. */
  const show = useCallback((b: Ball, ms: number) => {
    const party = partyOf(ballsNow.current, b);
    const hold = holdFor(idNow.current, b, party);
    stage.current?.play(b, ms + hold);
    stage.current?.celebrate?.(party);
    shown.current = b.seq;
    cheerWin(); // play() clears the celebration, so start it again if this is the winning ball
    due.current = Date.now() + (ms + hold) / rate.current;
    setTrack(b.wicket?.kind === 'lbw' ? b.seq : null);
    const text = b.wicket
      ? 'OUT!'
      : party === 'hundred'
        ? 'HUNDRED!'
        : party === 'fifty'
          ? 'FIFTY!'
          : b.batRuns === 6
            ? 'SIX!'
            : b.batRuns === 4
              ? 'FOUR!'
              : '';
    setCall(
      text
        ? {
            text,
            key: b.seq + Math.random(),
            out: !!b.wicket,
            who: party
              ? lastName(b.striker)
              : b.wicket && b.wicket.kind !== 'runout'
                ? `${lastName(b.bowler)} strikes`
                : '',
          }
        : null,
    );
    if (latest.current.sound) playSound(b);
  }, []);
  const setRate = (k: number) => {
    rate.current = k;
    stage.current?.speed?.(k);
  };
  /** Back to the live match. */
  const toLive = useCallback(() => {
    clearTimeout(timer.current);
    queue.current = [];
    follow.current = false;
    rush.current = false;
    instant.current = null;
    hold.current = false;
    setReplaying(null);
    setInstantOn(false);
    setPaused(false);
    setRate(1);
    stage.current?.camera?.(latest.current.cam);
  }, []);
  const step = useCallback(() => {
    clearTimeout(timer.current);
    if (hold.current) return;
    let b = queue.current.shift();
    if (!b && follow.current) b = ballsNow.current.find((x) => x.seq > shown.current);
    if (!b) {
      toLive();
      return;
    }
    // An instant replay is shown from the stump camera (or side on, if that is already the camera), at normal speed.
    const isInstant = instant.current === b.seq;
    instant.current = null;
    const c = latest.current.cam;
    stage.current?.camera?.(isInstant ? (c === 'stump' ? 'side' : 'stump') : c);
    setRate(isInstant ? 1 : rush.current ? Math.max(2, latest.current.speed) : latest.current.speed);
    setReplaying(b);
    setInstantOn(isInstant);
    show(b, REPLAY_MS);
    timer.current = window.setTimeout(step, Math.max(0, due.current - Date.now()));
  }, [show, toLive]);
  const off = useRef(false);
  off.current = mode === 'off';
  /** Plays a list of balls (from the commentary, or highlights), then goes back to live. */
  const replay = useCallback(
    (list: Ball[]) => {
      clearTimeout(timer.current);
      queue.current = [...list];
      follow.current = false;
      rush.current = false;
      instant.current = null;
      hold.current = false;
      setPaused(false);
      // With the stadium off, a replay turns it on, and the balls play once it is ready.
      if (off.current) saveSettings({ view: auto });
      else if (stage.current) step();
      if (box.current && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView({ block: 'start' });
    },
    [step, auto],
  );
  /** Watch from this ball onwards, like dragging a video back. Play continues until it reaches the live ball. */
  const seek = useCallback(
    (b: Ball) => {
      clearTimeout(timer.current);
      queue.current = [b];
      follow.current = true;
      rush.current = false;
      instant.current = null;
      hold.current = false;
      setPaused(false);
      step();
    },
    [step],
  );
  useEffect(() => {
    if (ready && queue.current.length) step();
  }, [ready, step]);
  useImperativeHandle(ref, () => ({ replay }), [replay]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const busy = useRef(false);
  busy.current = !!replaying || paused;

  const pause = () => {
    if (!hold.current) {
      // freeze the picture where it is; new live balls wait
      hold.current = true;
      setPaused(true);
      clearTimeout(timer.current);
      stage.current?.speed?.(0);
      due.current = Math.max(0, due.current - Date.now()); // while paused, due holds the time left on this ball
      if (!replaying) follow.current = true;
    } else {
      // carry on from the same moment, then catch up
      hold.current = false;
      setPaused(false);
      stage.current?.speed?.(rate.current);
      const left = due.current;
      due.current = Date.now() + left;
      timer.current = window.setTimeout(step, left);
    }
  };
  const list = m.balls,
    at = (() => {
      const i = list.findIndex((b) => b.seq === shown.current);
      return replaying || paused ? Math.max(0, i) : list.length - 1;
    })();
  const back = () => {
    const b = list[Math.max(0, at - 3)];
    if (b) seek(b);
  };
  const ahead = () => {
    const b = list[at + 3];
    if (!b || at + 3 >= list.length - 1) toLive();
    else seek(b);
  };
  const again = () => {
    const b = replaying ?? list.at(-1);
    if (b) replay([b]);
  };
  const changeSpeed = (k: Speed) => {
    setSpeed(k);
    if (replaying && !paused && !instantOn) {
      // the ball on screen speeds up too
      const left = (Math.max(0, due.current - Date.now()) * rate.current) / k;
      setRate(k);
      due.current = Date.now() + left;
      clearTimeout(timer.current);
      timer.current = window.setTimeout(step, left);
    }
  };

  useEffect(
    () =>
      m.onBall((b) => {
        const L = latest.current;
        if (!busy.current) {
          show(b, L.interval || REPLAY_MS);
          // Instant replay: once the moment has played, watch it again from another camera, then catch up.
          if (L.replays && (b.wicket || b.batRuns === 6) && !off.current) {
            const wait = (L.interval || REPLAY_MS) + holdFor(idNow.current, b, partyOf(ballsNow.current, b)) - 400;
            clearTimeout(timer.current);
            timer.current = window.setTimeout(() => {
              // No replay of the winning ball: the winners' celebration and the break are on screen.
              if (busy.current || wonBy.current) return;
              instant.current = b.seq;
              queue.current = [b];
              follow.current = true;
              rush.current = true;
              step();
            }, wait);
          }
        }
        if (L.talk || (L.caller && big(b))) speak(lineIn(b.line, L.lang), L.lang);
      }),
    [m.onBall, show, step],
  );
  useEffect(() => m.onCrowd((n) => stage.current?.cheer(n / 6)), [m.onCrowd]);
  useEffect(() => {
    if (!instantOn) stage.current?.camera?.(cam);
  }, [cam, ready]);
  // Emoji from every fan float up over the stadium. At most 14 at a time, so a busy match stays readable.
  useEffect(
    () =>
      m.onReact((r) => {
        const add: { id: number; e: string; x: number }[] = [];
        r.forEach((n, i) => {
          for (let k = 0; k < Math.min(n, 4); k++)
            add.push({ id: Math.random(), e: REACTIONS[i], x: 6 + Math.random() * 82 });
        });
        setFloats((f) => [...f, ...add].slice(-14));
        const ids = new Set(add.map((a) => a.id));
        setTimeout(() => setFloats((f) => f.filter((x) => !ids.has(x.id))), 2700);
      }),
    [m.onReact],
  );
  // The match is won: the winners celebrate on the field. The server waits for it, then a break, then the next match.
  const won = live ? m.match!.winner : null,
    lastBall = m.balls.at(-1);
  wonBy.current = won;
  useEffect(() => {
    if (won && ready) cheerWin(); // if the last ball is still on its way, show() starts it once it is drawn
  }, [won, ready, lastBall?.seq, cheerWin]);
  const reels = (() => {
    const l = m.balls;
    return (
      [
        ['wickets', 'All wickets', l.filter((b) => b.wicket)],
        ['sixes', 'All sixes', l.filter((b) => b.batRuns === 6)],
        ['fours', 'All fours', l.filter((b) => b.batRuns === 4)],
        [
          'moments',
          'Biggest moments',
          keyMoments(l, 5)
            .map((x) => x.b)
            .sort((a, b) => a.seq - b.seq),
        ],
      ] as const
    ).filter(([, , x]) => x.length > 0);
  })();

  const card = m.card,
    inn = card.innings.at(-1),
    atLive = !replaying && !paused;
  const CAMS = [
    ['tv', 'Broadcast'],
    ['bowler', "Bowler's end"],
    ['side', 'Side on'],
    ['stump', "Batter's view"],
    ['top', "Bird's eye"],
  ] as const;
  const tag =
    'absolute right-3 top-3 rounded-full bg-black/55 backdrop-blur px-3 py-1 text-[0.88rem] font-bold text-white shadow tracking-wide';
  const shownBall = list[at];
  return (
    <section ref={box} aria-label="Stadium" className="panel scroll-mt-20">
      <div className="relative overflow-hidden rounded-t-[15px]">
        {mode === 'off' && <Poster live={live} can3D={auto === '3d'} watch={watch} />}
        {mode !== 'off' && (
          <div className="relative bg-[#7fb0d8] aspect-[4/3.1] sm:aspect-[16/8.6]">
            <canvas
              key={mode}
              ref={canvas}
              className="absolute inset-0 size-full"
              role="img"
              aria-label="Animation of the last ball. The same details are in the ball by ball list."
            />
            {!ready && !failed && (
              <p role="status" className="absolute inset-0 grid place-items-center text-white font-semibold">
                Opening the stadium
              </p>
            )}
            {failed && (
              <p className="absolute inset-0 grid place-items-center text-white">
                The stadium can't open on this device. The score is not affected.
              </p>
            )}
            {mode === '3d' && ready && (
              <div
                role="radiogroup"
                aria-label="Camera"
                className="absolute left-2 sm:left-3 top-2 sm:top-3 max-w-[calc(100%-7.5rem)] flex gap-0.5 p-1 rounded-xl bg-[#0b1511]/80 backdrop-blur ring-1 ring-white/10 shadow-lg overflow-x-auto [scrollbar-width:none]"
              >
                {CAMS.map(([k, t]) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={cam === k}
                    disabled={instantOn}
                    onClick={() => saveSettings({ cam: k as Cam })}
                    className={`shrink-0 min-h-8 px-2.5 sm:px-3 rounded-lg text-[0.85rem] sm:text-[0.9rem] font-bold whitespace-nowrap transition-colors ${cam === k ? 'mint shadow' : 'text-white/85 hover:bg-white/10 hover:text-white'}`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            )}
            {call && (
              <p
                key={call.key}
                aria-hidden="true"
                className="absolute inset-x-0 top-[16%] text-center pointer-events-none"
              >
                <span
                  className={`call inline-block font-board font-extrabold leading-none text-[clamp(4rem,14vw,8.5rem)] px-[0.18em] pb-[0.05em] rounded-xl shadow-2xl ${call.out ? 'bg-ball text-white' : 'band'}`}
                  style={{ animationDelay: '0.75s' }}
                >
                  {call.text}
                  {call.who && (
                    <span className="block font-sans font-bold text-[0.2em] tracking-wide pb-[0.3em]">{call.who}</span>
                  )}
                </span>
              </p>
            )}
            {paused ? (
              <p className={tag}>❚❚ PAUSED</p>
            ) : replaying ? (
              <p className={tag}>
                <span className="text-[#ff5d73]">●</span>{' '}
                {instantOn ? 'INSTANT REPLAY' : `REPLAY · ${ballLabel(replaying)}`}
                {!instantOn && speed > 1 ? ` · ${speed}x` : ''}
              </p>
            ) : live && m.match!.paused ? (
              <p className={tag}>Match paused</p>
            ) : live && ready ? (
              <p className={tag}>
                <span className="text-[#ff5d73] pulse">●</span> LIVE
              </p>
            ) : null}
            {track && mode === '3d' && (
              <div
                key={track}
                className="moment absolute right-3 top-14 rounded-lg bg-white/92 backdrop-blur shadow-lg px-3 py-2 text-[0.95rem]"
                aria-hidden="true"
              >
                <b className="block text-ball font-board text-xl leading-none mb-1">BALL TRACKING</b>
                <span className="grid grid-cols-[auto_auto] gap-x-3">
                  <span className="text-soft">Pitching</span>
                  <b>In line</b>
                  <span className="text-soft">Impact</span>
                  <b>In line</b>
                  <span className="text-soft">Wickets</span>
                  <b className="text-ball">Hitting</b>
                </span>
              </div>
            )}
            {inn && ready && !(won && m.match!.nextAt) && <ScoreBug card={card} dim={!atLive} />}
            {won && m.match!.nextAt && !replaying && (
              <Break
                result={m.match!.result ?? ''}
                winner={won}
                nextAt={m.match!.nextAt}
                rest={breakFor(m.match!.id).rest}
              />
            )}
          </div>
        )}
        <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">
          {floats.map((f) => (
            <span key={f.id} className="floaty text-4xl" style={{ left: `${f.x}%` }}>
              {f.e}
            </span>
          ))}
        </div>
      </div>
      <div className="grid gap-1.5 px-3 pt-2 pb-2.5 border-t border-edge">
        {mode !== 'off' && list.length > 1 && (
          <Seek balls={list} at={at} onSeek={(i) => (i >= list.length - 1 && live ? toLive() : seek(list[i]))} />
        )}
        <div className="flex flex-wrap items-center gap-x-1 sm:gap-x-1.5 gap-y-1 min-w-0">
          {mode !== 'off' && list.length > 0 && (
            <>
              <IconBtn label={paused ? 'Play' : 'Pause'} icon={paused ? 'play' : 'pause'} onClick={pause} />
              <IconBtn
                label="Back 3 balls"
                icon="back"
                onClick={back}
                disabled={at <= 0}
                className="max-[380px]:hidden"
              />
              <IconBtn
                label={replaying ? 'Watch this ball again' : 'Replay the last ball'}
                icon="replay"
                onClick={again}
              />
              <IconBtn
                label="Forward 3 balls"
                icon="ahead"
                onClick={ahead}
                disabled={atLive}
                className="max-[380px]:hidden"
              />
              <div
                role="radiogroup"
                aria-label="Replay speed"
                className="flex rounded-lg bg-plate ring-1 ring-edge p-0.5 ml-0.5 shrink-0"
              >
                {([1, 2, 4] as const).map((k) => (
                  <button
                    key={k}
                    type="button"
                    role="radio"
                    aria-checked={speed === k}
                    onClick={() => changeSpeed(k)}
                    title="Speed of replays"
                    className={`min-h-7 w-8 rounded-md text-[0.82rem] font-bold num ${speed === k ? 'bg-chalk text-board shadow' : 'text-soft hover:text-chalk'}`}
                  >
                    {k}x
                  </button>
                ))}
              </div>
              {shownBall && (
                <span className="ml-1.5 text-soft text-[0.9rem] num whitespace-nowrap max-md:hidden">
                  Inns {shownBall.innings} · {ballLabel(shownBall)}
                </span>
              )}
            </>
          )}
          <span className="ml-auto flex items-center gap-1 sm:gap-1.5">
            <SettingsMenu
              s={{ night, sound, replays, caller }}
              mode={view}
              can3D={auto === '3d'}
              is3D={mode === '3d'}
            />
            {reels.length > 0 && mode !== 'off' && (
              <Menu label="Highlights" icon="star" wide>
                {(close) => (
                  <>
                    {reels.map(([k, t, l]) => (
                      <button
                        key={k}
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          close();
                          replay([...l]);
                        }}
                        className="w-full flex items-center gap-3 px-3 min-h-10 rounded-lg text-left hover:bg-raised font-semibold"
                      >
                        <Icon name="play" className="size-3.5 text-leaf" />
                        {t}
                        <span className="ml-auto text-soft num font-normal">{l.length}</span>
                      </button>
                    ))}
                  </>
                )}
              </Menu>
            )}
            {'speechSynthesis' in window && live && (
              <button
                type="button"
                aria-pressed={talk}
                onClick={() => {
                  if (talk) speechSynthesis.cancel();
                  else wakeSound();
                  saveSettings({ speak: !talk });
                }}
                title="Read every ball aloud"
                className={`inline-flex items-center gap-1.5 min-h-9 px-2 sm:px-2.5 rounded-lg font-semibold text-[0.92rem] ${talk ? 'bg-raised text-leaf ring-1 ring-leaf/40' : 'hover:bg-raised'}`}
              >
                <Icon name="sound" />
                <span className="max-lg:sr-only">Read aloud</span>
              </button>
            )}
            {live && (
              <button
                type="button"
                onClick={toLive}
                aria-pressed={atLive}
                title={atLive ? 'You are watching live' : 'Go back to the live match'}
                className={`inline-flex items-center gap-1.5 min-h-9 px-2.5 rounded-lg font-bold text-[0.9rem] tracking-wide ${atLive ? 'text-live' : 'bg-live text-white shadow'}`}
              >
                <span className={`size-2 rounded-full ${atLive ? 'bg-live pulse' : 'bg-white'}`} aria-hidden="true" />
                LIVE
              </button>
            )}
          </span>
        </div>
        {live && (
          <div className="flex flex-wrap items-center gap-2 pt-1.5 border-t border-edge/60">
            <button
              type="button"
              className="btn btn-main !min-h-10 !rounded-full"
              onClick={m.cheer}
              disabled={m.link !== 'live'}
            >
              📣 Cheer
            </button>
            <div role="group" aria-label="Send a reaction" className="flex rounded-full bg-white ring-1 ring-edge px-1">
              {REACTIONS.map((e, i) => (
                <button
                  key={e}
                  type="button"
                  className="min-h-10 min-w-10 text-xl rounded-full hover:bg-raised hover:scale-110 transition-transform disabled:opacity-40"
                  disabled={m.link !== 'live'}
                  onClick={() => m.react(i)}
                  aria-label={`React ${e}`}
                >
                  {e}
                </button>
              ))}
            </div>
            <span className="text-soft text-[0.9rem] max-sm:hidden">
              Reactions float over the stadium for every fan.
            </span>
          </div>
        )}
      </div>
    </section>
  );
});

const IconBtn = ({
  label,
  icon,
  onClick,
  disabled,
  className = '',
}: {
  label: string;
  icon: Parameters<typeof Icon>[0]['name'];
  onClick(): void;
  disabled?: boolean;
  className?: string;
}) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    onClick={onClick}
    disabled={disabled}
    className={`grid place-items-center size-9 rounded-lg shrink-0 hover:bg-raised disabled:opacity-35 disabled:hover:bg-transparent ${className}`}
  >
    <Icon name={icon} className={icon === 'play' ? 'size-4' : 'size-5'} />
  </button>
);

/** The match as one line: drag it back to watch from any ball. Fours are green, sixes gold, wickets red rings. */
function Seek({ balls, at, onSeek }: { balls: Ball[]; at: number; onSeek(i: number): void }) {
  const [drag, setDrag] = useState<number | null>(null),
    t = useRef(0);
  const n = balls.length,
    v = Math.min(drag ?? at, n - 1),
    pos = (i: number) => (n > 1 ? (i / (n - 1)) * 100 : 100),
    b = balls[v];
  const pick = (i: number) => {
    setDrag(i);
    clearTimeout(t.current);
    t.current = window.setTimeout(() => {
      setDrag(null);
      onSeek(i);
    }, 300);
  };
  useEffect(() => () => clearTimeout(t.current), []);
  return (
    <div className="relative h-6 group touch-none">
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-edge" />
      <div
        className="absolute left-0 top-1/2 -translate-y-1/2 h-1.5 rounded-full bg-[#f43f5e]"
        style={{ width: `${pos(v)}%` }}
      />
      {balls.map((x, i) => {
        const inns = i > 0 && x.innings !== balls[i - 1].innings;
        if (inns)
          return (
            <span
              key={x.seq}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-0.5 h-4 bg-chalk/60 rounded"
              style={{ left: `${pos(i)}%` }}
            />
          );
        if (x.wicket)
          return (
            <span
              key={x.seq}
              className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-2.5 rounded-full bg-board ring-2 ring-[#be123c]"
              style={{ left: `${pos(i)}%` }}
            />
          );
        if (x.batRuns >= 4)
          return (
            <span
              key={x.seq}
              className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 w-1 h-3 rounded-full ${x.batRuns === 6 ? 'bg-gold' : 'bg-[#22c55e]'}`}
              style={{ left: `${pos(i)}%` }}
            />
          );
        return null;
      })}
      <span
        className="absolute top-1/2 -translate-x-1/2 -translate-y-1/2 size-4 rounded-full bg-[#f43f5e] ring-2 ring-board shadow-md transition-transform group-hover:scale-125"
        style={{ left: `${pos(v)}%` }}
      />
      {drag !== null && b && (
        <span
          className="absolute -top-8 -translate-x-1/2 whitespace-nowrap rounded-md bg-chalk text-board text-[0.8rem] font-bold px-2 py-0.5 shadow num pointer-events-none"
          style={{ left: `clamp(3rem, ${pos(v)}%, calc(100% - 3rem))` }}
        >
          Inns {b.innings} · {ballLabel(b)}
          {b.wicket ? ' · W' : b.batRuns >= 4 ? ` · ${b.batRuns}` : ''}
        </span>
      )}
      <input
        type="range"
        min={0}
        max={n - 1}
        step={1}
        value={v}
        onChange={(e) => pick(+e.target.value)}
        aria-label="Match timeline. Choose a ball to watch from there"
        aria-valuetext={b ? `Innings ${b.innings}, ball ${ballLabel(b)}` : ''}
        className="absolute inset-0 w-full !h-full opacity-0 cursor-pointer m-0"
      />
    </div>
  );
}

/** A small menu that opens above its button and closes on Escape or a click outside. */
function Menu({
  label,
  icon,
  children,
  wide,
}: {
  label: string;
  icon: Parameters<typeof Icon>[0]['name'];
  children(close: () => void): ReactNode;
  wide?: boolean;
}) {
  const [open, setOpen] = useState(false),
    root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const out = (e: PointerEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        root.current?.querySelector('button')?.focus();
      }
    };
    document.addEventListener('pointerdown', out);
    document.addEventListener('keydown', esc);
    return () => {
      document.removeEventListener('pointerdown', out);
      document.removeEventListener('keydown', esc);
    };
  }, [open]);
  return (
    <div ref={root} className="relative">
      <button
        type="button"
        aria-expanded={open}
        aria-haspopup="menu"
        title={label}
        onClick={() => setOpen(!open)}
        className={`inline-flex items-center gap-1.5 min-h-9 px-2 sm:px-2.5 rounded-lg font-semibold text-[0.92rem] ${open ? 'bg-raised' : 'hover:bg-raised'}`}
      >
        <Icon name={icon} className={icon === 'star' ? 'size-4.5' : 'size-5'} />
        {wide && <span className="max-lg:sr-only">{label}</span>}
        {!wide && <span className="sr-only">{label}</span>}
      </button>
      {open && (
        <div
          role="menu"
          aria-label={label}
          className="moment absolute z-20 bottom-full mb-2 right-0 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl bg-board ring-1 ring-edge shadow-2xl p-1.5"
        >
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  );
}
const Switch = ({
  on,
  set,
  icon,
  text,
}: {
  on: boolean;
  set(v: boolean): void;
  icon: Parameters<typeof Icon>[0]['name'];
  text: string;
}) => (
  <button
    type="button"
    role="menuitemcheckbox"
    aria-checked={on}
    onClick={() => set(!on)}
    className="w-full flex items-center gap-3 px-3 min-h-11 rounded-lg hover:bg-raised text-left"
  >
    <Icon name={icon} className="size-5 text-leaf" />
    <span className="font-medium">{text}</span>
    <span
      aria-hidden="true"
      className={`ml-auto relative w-10 h-6 rounded-full transition-colors ${on ? 'bg-[#22c97c]' : 'bg-edge'}`}
    >
      <span
        className={`absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4.5' : 'translate-x-0.5'}`}
      />
    </span>
  </button>
);
/** The settings gear: night match, sound, instant replays, the commentator, and how the stadium is drawn. */
function SettingsMenu({
  s,
  mode,
  can3D,
  is3D,
}: {
  s: Pick<Settings, 'night' | 'sound' | 'replays' | 'caller'>;
  mode: Settings['view'];
  can3D: boolean;
  is3D: boolean;
}) {
  return (
    <Menu label="Settings" icon="cog">
      {() => (
        <>
          {is3D && <Switch on={s.night} set={(v) => saveSettings({ night: v })} icon="moon" text="Night match" />}
          <Switch
            on={s.sound}
            set={(v) => {
              if (v) wakeSound();
              saveSettings({ sound: v });
            }}
            icon="sound"
            text="Stadium sound"
          />
          <Switch on={s.replays} set={(v) => saveSettings({ replays: v })} icon="replay" text="Instant replays" />
          {'speechSynthesis' in window && (
            <Switch
              on={s.caller}
              set={(v) => {
                if (v) wakeSound();
                else speechSynthesis.cancel();
                saveSettings({ caller: v });
              }}
              icon="mic"
              text="Commentator"
            />
          )}
          <label className="flex items-center gap-3 px-3 pt-2 mt-1 border-t border-edge">
            <span className="font-medium">Graphics</span>
            <select
              className="field !w-auto !min-h-9 !py-1 ml-auto !rounded-lg"
              value={mode}
              onChange={(e) => saveSettings({ view: e.target.value as Settings['view'] })}
            >
              <option value="auto">Auto</option>
              {can3D && <option value="3d">3D stadium</option>}
              <option value="2d">Top view</option>
              <option value="off">Off</option>
            </select>
          </label>
          <p className="px-3 pt-1.5 pb-1 text-soft text-[0.8rem]">
            Instant replays show each wicket and six again, then catch up.
          </p>
        </>
      )}
    </Menu>
  );
}

/** A TV-style score strip across the bottom of the stadium, like a broadcast. */
function ScoreBug({ card, dim }: { card: MatchState['card']; dim: boolean }) {
  const inn = card.innings.at(-1)!,
    s = inn.batters.find((b) => b.id === inn.striker),
    n = inn.batters.find((b) => b.id === inn.nonStriker),
    bw = inn.bowlers.find((b) => b.id === (inn.bowler ?? inn.lastBowler));
  const T = team(inn.batting),
    first = card.innings[0],
    need = inn.no === 2 && !card.done ? `Need ${first.runs + 1 - inn.runs} from ${120 - inn.legal}` : null;
  return (
    <div
      aria-hidden="true"
      className={`absolute inset-x-2 sm:inset-x-3 bottom-2 sm:bottom-3 flex items-stretch rounded-lg overflow-hidden shadow-xl text-[0.88rem] sm:text-[0.95rem] num bg-[#0b1511]/88 backdrop-blur text-white ring-1 ring-white/10 transition-opacity ${dim ? 'opacity-60' : ''}`}
    >
      <span className="band flex items-center gap-2 px-2.5 sm:px-3 py-1.5 shrink-0">
        <Flag id={inn.batting} className="w-6 rounded-sm" />
        <b className="font-board text-xl leading-none">{T.short}</b>
        <span className="text-white/70 text-[0.8rem] font-bold max-sm:hidden">v {team(inn.bowling).short}</span>
      </span>
      <span className="flex items-center gap-2 px-2.5 sm:px-3 bg-white/8 shrink-0">
        <b className="font-board text-2xl leading-none">
          {inn.runs}-{inn.wickets}
        </b>
        <span className="text-white/60 text-[0.85rem]">{overs(inn.legal)}/20</span>
      </span>
      <span className="flex items-center gap-3 px-3 min-w-0 border-l border-white/10">
        {s && (
          <span className="whitespace-nowrap truncate">
            <b>
              {lastName(s.id)}
              {isCaptain(s.id) ? ' (c)' : ''}*
            </b>{' '}
            {s.runs}
            <span className="text-white/55">({s.balls})</span>
          </span>
        )}
        {n && (
          <span className="whitespace-nowrap max-sm:hidden text-white/85">
            {lastName(n.id)} {n.runs}
            <span className="text-white/55">({n.balls})</span>
          </span>
        )}
      </span>
      {bw && (
        <span className="flex items-center whitespace-nowrap max-md:hidden border-l border-white/10 px-3 text-[#ffd24d]">
          {lastName(bw.id)}&nbsp;
          <b>
            {bw.wickets}-{bw.runs}
          </b>
          &nbsp;<span className="text-[#ffd24d]/70">({overs(bw.legal)})</span>
        </span>
      )}
      <span className="ml-auto flex items-center whitespace-nowrap px-3 font-semibold max-lg:hidden">
        {need ? (
          <span className="text-[#7ef0b0]">{need}</span>
        ) : (
          <span className="text-white/80">CRR {runRate(inn.runs, inn.legal).toFixed(2)}</span>
        )}
      </span>
    </div>
  );
}

/** Shown while the stadium is off: a drawn ground (no 3D code is downloaded) and the buttons that turn it on. */
function Poster({ live, can3D, watch }: { live: boolean; can3D: boolean; watch(v: '3d' | '2d'): void }) {
  return (
    <div className="relative bg-[#0f4a33] aspect-[16/7] sm:aspect-[16/6] overflow-hidden">
      <svg
        viewBox="0 0 320 140"
        preserveAspectRatio="xMidYMid slice"
        className="absolute inset-0 size-full"
        aria-hidden="true"
      >
        <ellipse cx="160" cy="70" rx="190" ry="98" fill="#1d5b3f" />
        <ellipse cx="160" cy="70" rx="150" ry="74" fill="#2f7f45" />
        {Array.from({ length: 7 }, (_, i) => (
          <ellipse
            key={i}
            cx="160"
            cy="70"
            rx={150 - i * 20}
            ry={74 - i * 10}
            fill="none"
            stroke="#3a8c4f"
            strokeWidth="9"
            opacity=".35"
          />
        ))}
        <ellipse
          cx="160"
          cy="70"
          rx="60"
          ry="30"
          fill="none"
          stroke="#f6efd9"
          strokeOpacity=".45"
          strokeDasharray="3 3"
        />
        <rect x="153" y="48" width="14" height="44" rx="1" fill="#d3b87f" />
        <path d="M156 52h8M156 88h8" stroke="#f6efd9" strokeWidth="1" />
      </svg>
      <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-4 bg-gradient-to-t from-black/45 to-black/10 text-center">
        <button
          type="button"
          className="btn btn-main !text-lg !px-6 !py-3 !rounded-full shadow-xl"
          onClick={() => watch('3d')}
        >
          <span aria-hidden="true">▶</span> {live ? 'Watch live' : 'Watch the stadium'}
          {can3D ? ' in 3D' : ''}
        </button>
        <p className="text-white text-[0.95rem] drop-shadow">
          {can3D ? (
            <>
              Every ball played by the players. Or use the{' '}
              <button type="button" className="underline underline-offset-3 font-semibold" onClick={() => watch('2d')}>
                top view
              </button>
              , which uses less data.
            </>
          ) : (
            'A top view of every ball.'
          )}
        </p>
      </div>
    </div>
  );
}

/* House ads for the break between matches: Krikbuzz's own features, not real brands. */
const ADS = [
  { icon: '🎯', head: 'Call the next ball', text: 'Predict every ball, keep a streak and climb the leaderboard.' },
  { icon: '🏆', head: 'Play with friends', text: 'Make a private league and share the code with your group.' },
  { icon: '📊', head: 'Who leads the season?', text: 'Top run scorers, wicket takers and more on the Stats page.' },
  { icon: '🔊', head: 'Listen in', text: 'Turn on Read aloud and hear every ball while you work.' },
];
/** After the result: the winners celebrate for 10 s, then (not on the main match) a 20 s break with a countdown to the next match. */
function Break({ result, winner, nextAt, rest }: { result: string; winner: string; nextAt: number; rest: number }) {
  const now = useNow(500),
    left = Math.max(0, Math.ceil((nextAt - now) / 1000)),
    resting = rest > 0 && now >= nextAt - rest,
    t = team(winner),
    ad = ADS[Math.floor(now / 5000) % ADS.length];
  if (!resting)
    return (
      <div className="absolute inset-x-0 bottom-0 pointer-events-none p-3">
        <div className="moment-in mx-auto max-w-xl rounded-xl band shadow-2xl px-4 py-3 flex items-center gap-3">
          <Flag id={winner} className="w-12 shrink-0" />
          <div className="min-w-0">
            <b className="block font-board text-3xl leading-none">🏆 {t.name} win!</b>
            <span className="text-soft text-[0.95rem]">{result}</span>
          </div>
        </div>
      </div>
    );
  if (left <= 9) {
    // the last seconds: 9 ... 4, "Are you ready?", then "GO!" and the first ball
    const word = left >= 4 ? String(left) : left >= 2 ? 'ARE YOU READY?' : 'GO!';
    return (
      <div
        role="status"
        aria-live="assertive"
        className="absolute inset-0 grid place-items-center bg-[#07301c]/75 backdrop-blur-sm p-4 text-white text-center"
      >
        <div>
          <p className="uppercase tracking-[0.2em] text-[0.8rem] font-bold text-[#bfe3cd]">Next match</p>
          <p
            key={word}
            className={`moment font-board font-extrabold leading-none mt-2 drop-shadow-[0_6px_24px_rgb(0_0_0/.45)] ${left >= 4 ? 'text-[clamp(6rem,22vw,12rem)] num' : left >= 2 ? 'text-[clamp(2.6rem,8vw,5rem)] text-[#ffd84d]' : 'text-[clamp(5rem,18vw,10rem)] text-[#4ff09a]'}`}
          >
            {word}
          </p>
        </div>
      </div>
    );
  }
  return (
    <div
      role="status"
      className="absolute inset-0 grid place-items-center bg-[#07301c]/80 backdrop-blur-sm p-4 text-white"
    >
      <div className="text-center w-full max-w-lg">
        <p className="uppercase tracking-[0.2em] text-[0.8rem] font-bold text-[#bfe3cd]">
          Break · next match starts in
        </p>
        <p className="font-board font-extrabold text-[clamp(3.5rem,10vw,6rem)] leading-none my-1 num">{left}s</p>
        <div
          key={ad.head}
          className="moment-in mt-3 rounded-xl bg-white text-chalk shadow-2xl p-4 flex items-center gap-4 text-left"
        >
          <span className="text-4xl" aria-hidden="true">
            {ad.icon}
          </span>
          <span>
            <b className="block text-lg">{ad.head}</b>
            <span className="text-soft">{ad.text}</span>
          </span>
          <span className="ml-auto self-start text-[0.7rem] uppercase tracking-wide text-soft">Krikbuzz</span>
        </div>
        <p className="mt-3 text-[0.9rem] text-[#bfe3cd]">{result}</p>
      </div>
    </div>
  );
}
