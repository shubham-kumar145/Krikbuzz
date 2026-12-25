import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { ballLabel, overs } from '../../../shared/scoring.ts';
import { isCaptain, lastName, team } from '../../../shared/teams.ts';
import type { Ball } from '../../../shared/types.ts';
import { saveSettings, useMedia, useNow, useSettings } from '../lib/hooks.tsx';
import { playSound, speak, wakeSound } from '../lib/sound.ts';
import { REACTIONS, type MatchState } from '../lib/useMatch.ts';
import type { Cam, View } from '../stadium/plan.ts';
import { BREAK, holdAfter, keyMoments, partyOf } from '../../../shared/insights.ts';
import { Flag, Icon } from '../ui/art.tsx';

export interface GroundRef { replay(list: Ball[]): void }
const canDo3D = () => {
  const n = navigator as Navigator & { deviceMemory?: number; connection?: { saveData?: boolean } };
  if ((n.deviceMemory ?? 8) <= 2 || n.connection?.saveData) return false;
  try { return !!document.createElement('canvas').getContext('webgl2'); } catch { return false; }
};
const REPLAY_MS = 2600;

const Toggle = ({ on, set, icon, text }: { on: boolean; set(): void; icon: Parameters<typeof Icon>[0]['name']; text: string }) => (
  <button type="button" aria-pressed={on} onClick={set} className={`btn !px-3 !min-h-10 !rounded-full ${on ? 'btn-main' : 'btn-line'}`}><Icon name={icon} /><span className="max-sm:sr-only">{text}</span></button>
);

/** The stadium. It plays each new ball, and can replay any old one. */
export const Ground = forwardRef<GroundRef, { m: MatchState }>(function Ground({ m }, ref) {
  const { view, sound, speak: talk, lang, cam } = useSettings(), calm = useMedia('(prefers-reduced-motion: reduce)'), phone = useMedia('(max-width: 767px)');
  const [auto] = useState<'3d' | '2d'>(() => (canDo3D() ? '3d' : '2d'));
  // Phones start with the stadium off (it saves data and battery); the poster below turns it on, and the choice is kept.
  const mode = view === 'auto' ? (phone ? 'off' : calm ? '2d' : auto) : view;
  const watch = (v: '3d' | '2d') => { if (v === '3d' && auto === '2d') v = '2d'; saveSettings({ view: v }); };
  const box = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null), stage = useRef<View | null>(null), queue = useRef<Ball[]>([]), timer = useRef(0);
  const [track, setTrack] = useState<number | null>(null), [floats, setFloats] = useState<{ id: number; e: string; x: number }[]>([]);
  const [replaying, setReplaying] = useState<Ball | null>(null), [call, setCall] = useState<{ text: string; key: number; out: boolean; who: string } | null>(null), [failed, setFailed] = useState(false), [ready, setReady] = useState(false);
  const live = m.match?.status === 'live', moving = live && !m.match!.paused && m.link === 'live', interval = moving ? m.match!.interval : 0;
  const latest = useRef({ interval, sound, talk, lang }); latest.current = { interval, sound, talk, lang };

  const colors = useCallback(() => { const b = m.balls.at(-1), [x, y] = b ? [b.batting, b.bowling] : m.match?.teams ?? []; return x && y ? { batting: team(x).colors as string[], bowling: team(y).colors as string[] } : null; }, [m.balls, m.match]);
  useEffect(() => {
    if (mode === 'off' || !canvas.current) return;
    let gone = false, v: View | null = null; setReady(false);
    const el = canvas.current;
    (async () => {
      if (mode === '3d') { const [{ Stadium3D }] = await Promise.all([import('../stadium/stadium3d.ts'), document.fonts?.load('800 40px "Big Shoulders Display"').catch(() => {})]); if (gone) return; v = new Stadium3D(el); } else { const { Field2D } = await import('../stadium/field2d.ts'); if (gone) return; v = new Field2D(el, calm); }
      stage.current = v; const c = colors(); if (c) v.wait(c, latest.current.interval); v.run(true); setReady(true);
    })().catch(() => { if (!gone) { if (mode === '3d') saveSettings({ view: '2d' }); else setFailed(true); } });
    const size = new ResizeObserver(() => stage.current?.resize()); size.observe(el);
    let seen = true; const go = () => stage.current?.run(seen && !document.hidden);       // no drawing when nobody can see it
    const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; go(); }); eye.observe(el); document.addEventListener('visibilitychange', go);
    return () => { gone = true; size.disconnect(); eye.disconnect(); document.removeEventListener('visibilitychange', go); stage.current = null; v?.dispose(); };
    // colors is read once when the stage opens; later changes arrive with the next ball
  }, [mode, calm]);
  useEffect(() => { const c = colors(); if (c && !m.balls.length || c && !live) stage.current?.wait(c!, interval); }, [ready, live, interval, colors, m.balls.length]);
  useEffect(() => { if (!moving) { const c = colors(); if (c) stage.current?.wait(c, 0); } }, [moving, colors]);

  const ballsNow = useRef(m.balls); ballsNow.current = m.balls;
  /** Plays a ball. Wickets, fifties, hundreds and big hits stay on screen 1-3 s longer, the same pause the server makes. */
  const show = useCallback((b: Ball, ms: number) => {
    const party = partyOf(ballsNow.current, b);
    stage.current?.play(b, ms + holdAfter(b, party));
    stage.current?.celebrate?.(party);
    setTrack(b.wicket?.kind === 'lbw' ? b.seq : null);
    const text = b.wicket ? 'OUT!' : party === 'hundred' ? 'HUNDRED!' : party === 'fifty' ? 'FIFTY!' : b.batRuns === 6 ? 'SIX!' : b.batRuns === 4 ? 'FOUR!' : '';
    setCall(text ? { text, key: b.seq + Math.random(), out: !!b.wicket, who: party ? lastName(b.striker) : b.wicket && b.wicket.kind !== 'runout' ? `${lastName(b.bowler)} strikes` : '' } : null);
    if (latest.current.sound) playSound(b);
  }, []);
  const step = useCallback(() => {
    const b = queue.current.shift();
    if (!b) { setReplaying(null); return; }
    setReplaying(b); show(b, REPLAY_MS); timer.current = window.setTimeout(step, REPLAY_MS + holdAfter(b, partyOf(ballsNow.current, b)));
  }, [show]);
  const off = useRef(false); off.current = mode === 'off';
  const replay = useCallback((list: Ball[]) => {
    clearTimeout(timer.current); queue.current = [...list];
    // With the stadium off, a replay turns it on, and the balls play once it is ready.
    if (off.current) saveSettings({ view: auto }); else if (stage.current) step();
    if (box.current && box.current.getBoundingClientRect().top < 0) box.current.scrollIntoView({ block: 'start' });
  }, [step, auto]);
  useEffect(() => { if (ready && queue.current.length) step(); }, [ready, step]);
  useImperativeHandle(ref, () => ({ replay }), [replay]);
  useEffect(() => () => clearTimeout(timer.current), []);
  const busy = useRef(false); busy.current = !!replaying;
  useEffect(() => m.onBall((b) => {
    if (!busy.current) show(b, latest.current.interval || REPLAY_MS);
    if (latest.current.talk) speak(b.line[latest.current.lang], latest.current.lang);
  }), [m.onBall, show]);
  useEffect(() => m.onCrowd((n) => stage.current?.cheer(n / 6)), [m.onCrowd]);
  useEffect(() => { stage.current?.camera?.(cam); }, [cam, ready]);
  // Emoji from every fan float up over the stadium. At most 14 at a time, so a busy match stays readable.
  useEffect(() => m.onReact((r) => {
    const add: { id: number; e: string; x: number }[] = [];
    r.forEach((n, i) => { for (let k = 0; k < Math.min(n, 4); k++) add.push({ id: Math.random(), e: REACTIONS[i], x: 6 + Math.random() * 82 }); });
    setFloats((f) => [...f, ...add].slice(-14));
    const ids = new Set(add.map((a) => a.id)); setTimeout(() => setFloats((f) => f.filter((x) => !ids.has(x.id))), 2700);
  }), [m.onReact]);
  // The match is won: the winners celebrate on the field. The server waits for it, then a break, then the next match.
  const won = live ? m.match!.winner : null, lastBall = m.balls.at(-1);
  useEffect(() => { if (won && lastBall && ready) stage.current?.victory?.(won === lastBall.batting ? 'batting' : 'bowling'); }, [won, ready, lastBall?.seq]);
  const stop = () => { clearTimeout(timer.current); queue.current = []; setReplaying(null); };
  const reels = (() => {
    const l = m.balls;
    return ([['wickets', 'All wickets', l.filter((b) => b.wicket)], ['sixes', 'All sixes', l.filter((b) => b.batRuns === 6)], ['fours', 'All fours', l.filter((b) => b.batRuns === 4)],
      ['moments', 'Biggest moments', keyMoments(l, 5).map((x) => x.b).sort((a, b) => a.seq - b.seq)]] as const).filter(([, , x]) => x.length > 0);
  })();

  const card = m.card, inn = card.innings.at(-1);
  const VIEWS = ([['3d', '3D stadium'], ['2d', 'Top view'], ['off', 'Off']] as const).filter(([k]) => k !== '3d' || auto === '3d');
  const CAMS = [['tv', 'TV camera'], ['bowler', "Bowler's end"], ['side', 'Side on'], ['stump', 'Stump camera'], ['top', 'From above']] as const;
  const tag = 'absolute left-3 top-3 rounded-full bg-white/90 backdrop-blur px-3 py-1 text-[0.92rem] font-semibold text-chalk shadow';
  return (
    <section ref={box} aria-label="Stadium" className="panel overflow-hidden scroll-mt-20">
      <div className="relative">
      {mode === 'off' && <Poster live={live} can3D={auto === '3d'} watch={watch} />}
      {mode !== 'off' && (
        <div className="relative bg-[#7fb0d8] aspect-[4/3.1] sm:aspect-[16/8.6]">
          <canvas key={mode} ref={canvas} className="absolute inset-0 size-full" role="img" aria-label="Animation of the last ball. The same details are in the ball by ball list." />
          {!ready && !failed && <p role="status" className="absolute inset-0 grid place-items-center text-white font-semibold">Opening the stadium</p>}
          {failed && <p className="absolute inset-0 grid place-items-center text-white">The stadium can't open on this device. The score is not affected.</p>}
          {call && <p key={call.key} aria-hidden="true" className="absolute inset-x-0 top-[16%] text-center pointer-events-none"><span className={`call inline-block font-board font-extrabold leading-none text-[clamp(4rem,14vw,8.5rem)] px-[0.18em] pb-[0.05em] rounded-xl shadow-2xl ${call.out ? 'bg-ball text-white' : 'band'}`} style={{ animationDelay: '0.75s' }}>{call.text}{call.who && <span className="block font-sans font-bold text-[0.2em] tracking-wide pb-[0.3em]">{call.who}</span>}</span></p>}
          {replaying ? <p className={tag}><span className="text-ball">●</span> Replay · ball {ballLabel(replaying)}</p> : live && m.match!.paused ? <p className={tag}>Match paused</p> : live && ready ? <p className={tag}><span className="text-ball pulse">●</span> LIVE</p> : null}
          {replaying && <button type="button" className="absolute right-3 top-3 btn !min-h-9 !bg-white !text-chalk shadow" onClick={stop}><Icon name="close" className="size-4" />Stop replay</button>}
          {track && mode === '3d' && <div key={track} className="moment absolute right-3 top-14 rounded-lg bg-white/92 backdrop-blur shadow-lg px-3 py-2 text-[0.95rem]" aria-hidden="true"><b className="block text-ball font-board text-xl leading-none mb-1">BALL TRACKING</b><span className="grid grid-cols-[auto_auto] gap-x-3"><span className="text-soft">Pitching</span><b>In line</b><span className="text-soft">Impact</span><b>In line</b><span className="text-soft">Wickets</span><b className="text-ball">Hitting</b></span></div>}
          {inn && ready && !(won && m.match!.nextAt) && <ScoreBug card={card} replaying={!!replaying} />}
          {won && m.match!.nextAt && !replaying && <Break result={m.match!.result ?? ''} winner={won} nextAt={m.match!.nextAt} />}
        </div>
      )}
      <div aria-hidden="true" className="absolute inset-0 overflow-hidden pointer-events-none">{floats.map((f) => <span key={f.id} className="floaty text-4xl" style={{ left: `${f.x}%` }}>{f.e}</span>)}</div>
      </div>
      <div className="grid gap-2.5 p-3 bg-plate border-t border-edge">
        <div className="flex flex-wrap items-center gap-2">
          <div role="radiogroup" aria-label="View" className="flex rounded-full bg-white ring-1 ring-edge p-0.5">
            {VIEWS.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={mode === k} onClick={() => saveSettings({ view: k })} className={`min-h-9 px-3.5 rounded-full font-semibold text-[0.95rem] whitespace-nowrap ${mode === k ? 'bg-leaf text-white shadow' : 'text-soft hover:text-chalk'}`}>{t}</button>)}
          </div>
          {reels.length > 0 && <label className="flex items-center"><span className="sr-only">Highlights</span>
            <select className="field !w-auto !min-h-10 !py-1 !rounded-full" value="" onChange={(e) => { const r = reels.find(([k]) => k === e.target.value); if (r) replay([...r[2]]); }}><option value="" disabled>▶ Watch highlights</option>{reels.map(([k, t, l]) => <option key={k} value={k}>{t} ({l.length})</option>)}</select></label>}
          <span className="ml-auto flex gap-2">
            <Toggle on={sound} icon={sound ? 'sound' : 'mute'} text="Sound" set={() => { if (!sound) wakeSound(); saveSettings({ sound: !sound }); }} />
            {'speechSynthesis' in window && live && <Toggle on={talk} icon="speak" text="Read aloud" set={() => { if (talk) speechSynthesis.cancel(); saveSettings({ speak: !talk }); }} />}
          </span>
        </div>
        {mode === '3d' && <div role="radiogroup" aria-label="Camera" className="flex gap-1.5 overflow-x-auto -mx-1 px-1 pb-0.5">
          <span className="self-center text-soft text-[0.85rem] font-semibold uppercase tracking-wide mr-1">🎥 Camera</span>
          {CAMS.map(([k, t]) => <button key={k} type="button" role="radio" aria-checked={cam === k} aria-pressed={cam === k} onClick={() => saveSettings({ cam: k as Cam })} className="pill !min-h-9 !text-[0.92rem]">{t}</button>)}
        </div>}
        {mode !== 'off' && inn && <Timeline balls={m.balls} now={replaying} live={live} pick={(b) => replay([b])} stop={stop} />}
        {live && <div className="flex flex-wrap items-center gap-2">
          <button type="button" className="btn btn-main !min-h-10 !rounded-full" onClick={m.cheer} disabled={m.link !== 'live'}>📣 Cheer</button>
          <div role="group" aria-label="Send a reaction" className="flex rounded-full bg-white ring-1 ring-edge px-1">{REACTIONS.map((e, i) => <button key={e} type="button" className="min-h-10 min-w-10 text-xl rounded-full hover:bg-raised hover:scale-110 transition-transform disabled:opacity-40" disabled={m.link !== 'live'} onClick={() => m.react(i)} aria-label={`React ${e}`}>{e}</button>)}</div>
          <span className="text-soft text-[0.9rem] max-sm:hidden">Reactions float over the stadium for every fan.</span>
        </div>}
      </div>
    </section>
  );
});

/** A TV-style score strip at the bottom of the stadium, like a broadcast. */
function ScoreBug({ card, replaying }: { card: MatchState['card']; replaying: boolean }) {
  const inn = card.innings.at(-1)!, s = inn.batters.find((b) => b.id === inn.striker), n = inn.batters.find((b) => b.id === inn.nonStriker), bw = inn.bowlers.find((b) => b.id === (inn.bowler ?? inn.lastBowler));
  const T = team(inn.batting), first = card.innings[0], need = inn.no === 2 && !card.done ? `Need ${first.runs + 1 - inn.runs} from ${120 - inn.legal}` : null;
  return (
    <div aria-hidden="true" className={`absolute left-2 right-2 sm:left-3 sm:right-auto bottom-2 sm:bottom-3 flex items-stretch rounded-lg overflow-hidden shadow-xl text-[0.9rem] sm:text-[0.95rem] num transition-opacity ${replaying ? 'opacity-60' : ''}`}>
      <span className="band flex items-center gap-2 px-3 py-1.5"><Flag id={inn.batting} className="w-6 rounded-sm" /><b className="font-board text-xl leading-none">{T.short}</b><b className="font-board text-xl leading-none">{inn.runs}-{inn.wickets}</b><span className="text-white/75">{overs(inn.legal)}</span></span>
      <span className="bg-white/95 text-chalk flex items-center gap-3 px-3 py-1.5 min-w-0">
        {s && <span className="whitespace-nowrap"><b>{lastName(s.id)}{isCaptain(s.id) ? ' (c)' : ''}*</b> {s.runs}<span className="text-soft">({s.balls})</span></span>}
        {n && <span className="whitespace-nowrap max-sm:hidden">{lastName(n.id)} {n.runs}<span className="text-soft">({n.balls})</span></span>}
        {bw && <span className="whitespace-nowrap max-md:hidden border-l border-edge pl-3">{lastName(bw.id)} {bw.wickets}-{bw.runs} <span className="text-soft">({overs(bw.legal)})</span></span>}
        {need && <span className="whitespace-nowrap max-lg:hidden border-l border-edge pl-3 font-semibold text-leaf">{need}</span>}
      </span>
    </div>
  );
}

/** Shown while the stadium is off: a drawn ground (no 3D code is downloaded) and the buttons that turn it on. */
function Poster({ live, can3D, watch }: { live: boolean; can3D: boolean; watch(v: '3d' | '2d'): void }) {
  return (
    <div className="relative bg-[#0f4a33] aspect-[16/7] sm:aspect-[16/6] overflow-hidden">
      <svg viewBox="0 0 320 140" preserveAspectRatio="xMidYMid slice" className="absolute inset-0 size-full" aria-hidden="true">
        <ellipse cx="160" cy="70" rx="190" ry="98" fill="#1d5b3f" /><ellipse cx="160" cy="70" rx="150" ry="74" fill="#2f7f45" />
        {Array.from({ length: 7 }, (_, i) => <ellipse key={i} cx="160" cy="70" rx={150 - i * 20} ry={74 - i * 10} fill="none" stroke="#3a8c4f" strokeWidth="9" opacity=".35" />)}
        <ellipse cx="160" cy="70" rx="60" ry="30" fill="none" stroke="#f6efd9" strokeOpacity=".45" strokeDasharray="3 3" />
        <rect x="153" y="48" width="14" height="44" rx="1" fill="#d3b87f" /><path d="M156 52h8M156 88h8" stroke="#f6efd9" strokeWidth="1" />
      </svg>
      <div className="absolute inset-0 grid place-content-center justify-items-center gap-3 p-4 bg-gradient-to-t from-black/45 to-black/10 text-center">
        <button type="button" className="btn btn-main !text-lg !px-6 !py-3 !rounded-full shadow-xl" onClick={() => watch('3d')}>
          <span aria-hidden="true">▶</span> {live ? 'Watch live' : 'Watch the stadium'}{can3D ? ' in 3D' : ''}
        </button>
        <p className="text-white text-[0.95rem] drop-shadow">{can3D ? <>Every ball played by the players. Or use the <button type="button" className="underline underline-offset-3 font-semibold" onClick={() => watch('2d')}>top view</button>, which uses less data.</> : 'A top view of every ball.'}</p>
      </div>
    </div>
  );
}

/** Every ball of this innings as a strip of ticks. Click one to watch it again; LIVE goes back to the match. */
function Timeline({ balls, now, live, pick, stop }: { balls: Ball[]; now: Ball | null; live: boolean; pick(b: Ball): void; stop(): void }) {
  const last = balls.at(-1), list = last ? balls.filter((b) => b.innings === last.innings) : [], strip = useRef<HTMLDivElement>(null);
  useEffect(() => { const el = strip.current; if (el && !now) el.scrollLeft = el.scrollWidth; }, [list.length, now]);
  if (!list.length) return null;
  const tone = (b: Ball) => b.wicket ? 'bg-ball text-white' : b.batRuns === 6 ? 'bg-[#7a3fd1] text-white' : b.batRuns === 4 ? 'bg-leaf text-white' : b.extra ? 'bg-amber-200 text-chalk' : b.runs ? 'bg-raised text-chalk' : 'bg-plate text-soft';
  return (
    <div className="flex items-center gap-2">
      <span className="text-soft text-[0.85rem] font-semibold uppercase tracking-wide shrink-0">Balls</span>
      <div ref={strip} className="scroll-x flex-1 flex items-end gap-[3px] py-1" role="list" aria-label="Balls this innings. Choose one to replay it.">
        {list.map((b, i) => {
          const over = i > 0 && b.over !== list[i - 1].over, on = now?.seq === b.seq;
          return <span key={b.seq} role="listitem" className={`flex items-end ${over ? 'ml-2' : ''}`}>
            <button type="button" onClick={() => pick(b)} title={`${ballLabel(b)}: ${b.wicket ? 'wicket' : b.runs + ' run' + (b.runs === 1 ? '' : 's')}`} aria-label={`Replay ball ${ballLabel(b)}`}
              className={`grid place-items-center shrink-0 w-6 h-7 rounded text-[0.75rem] font-bold leading-none transition-transform hover:-translate-y-0.5 ${tone(b)} ${on ? 'ring-2 ring-offset-1 ring-chalk -translate-y-1' : ''}`}>{b.wicket ? 'W' : b.batRuns === 6 ? '6' : b.batRuns === 4 ? '4' : b.runs || '·'}</button>
          </span>;
        })}
      </div>
      {live && <button type="button" onClick={stop} aria-pressed={!now} className={`shrink-0 rounded-full px-3 min-h-8 text-[0.85rem] font-bold ${now ? 'bg-white ring-1 ring-edge text-chalk' : 'bg-ball text-white'}`}>● LIVE</button>}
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
/** After the result: the winners celebrate for 10 s, then a 20 s break with a countdown to the next match. */
function Break({ result, winner, nextAt }: { result: string; winner: string; nextAt: number }) {
  const now = useNow(500), left = Math.max(0, Math.ceil((nextAt - now) / 1000)), resting = now >= nextAt - BREAK.rest, t = team(winner), ad = ADS[Math.floor(now / 5000) % ADS.length];
  if (!resting) return (
    <div className="absolute inset-x-0 bottom-0 pointer-events-none p-3">
      <div className="moment-in mx-auto max-w-xl rounded-xl band shadow-2xl px-4 py-3 flex items-center gap-3"><Flag id={winner} className="w-12 shrink-0" />
        <div className="min-w-0"><b className="block font-board text-3xl leading-none">🏆 {t.name} win!</b><span className="text-soft text-[0.95rem]">{result}</span></div>
      </div>
    </div>
  );
  if (left <= 9) {                                         // the last seconds: 9 ... 4, "Are you ready?", then "GO!" and the first ball
    const word = left >= 4 ? String(left) : left >= 2 ? 'ARE YOU READY?' : 'GO!';
    return (
      <div role="status" aria-live="assertive" className="absolute inset-0 grid place-items-center bg-[#07301c]/75 backdrop-blur-sm p-4 text-white text-center">
        <div>
          <p className="uppercase tracking-[0.2em] text-[0.8rem] font-bold text-[#bfe3cd]">Next match</p>
          <p key={word} className={`moment font-board font-extrabold leading-none mt-2 drop-shadow-[0_6px_24px_rgb(0_0_0/.45)] ${left >= 4 ? 'text-[clamp(6rem,22vw,12rem)] num' : left >= 2 ? 'text-[clamp(2.6rem,8vw,5rem)] text-[#ffd84d]' : 'text-[clamp(5rem,18vw,10rem)] text-[#4ff09a]'}`}>{word}</p>
        </div>
      </div>
    );
  }
  return (
    <div role="status" className="absolute inset-0 grid place-items-center bg-[#07301c]/80 backdrop-blur-sm p-4 text-white">
      <div className="text-center w-full max-w-lg">
        <p className="uppercase tracking-[0.2em] text-[0.8rem] font-bold text-[#bfe3cd]">Break · next match starts in</p>
        <p className="font-board font-extrabold text-[clamp(3.5rem,10vw,6rem)] leading-none my-1 num">{left}s</p>
        <div key={ad.head} className="moment-in mt-3 rounded-xl bg-white text-chalk shadow-2xl p-4 flex items-center gap-4 text-left">
          <span className="text-4xl" aria-hidden="true">{ad.icon}</span><span><b className="block text-lg">{ad.head}</b><span className="text-soft">{ad.text}</span></span>
          <span className="ml-auto self-start text-[0.7rem] uppercase tracking-wide text-soft">Krikbuzz</span>
        </div>
        <p className="mt-3 text-[0.9rem] text-[#bfe3cd]">{result}</p>
      </div>
    </div>
  );
}
