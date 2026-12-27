import { useMemo, useState } from 'react';
import { addBall, ballLabel, strikeRate, winChance, type Card } from '../../../shared/scoring.ts';
import { keyMoments, matchup, partnershipsOf } from '../../../shared/insights.ts';
import { lastName, nameOf, OVERS, team } from '../../../shared/teams.ts';
import type { Ball } from '../../../shared/types.ts';
import { toward } from '../stadium/plan.ts';
import { ballWords, Empty } from '../ui/ui.tsx';

// Team colours can be too light on white, so the lines use two fixed, easy-to-see colours.
const FIRST = '#1f6feb',
  SECOND = '#e8590c',
  W = 640,
  H = 220,
  L = 34,
  B = 24;
const X = (ov: number) => L + (ov / OVERS) * (W - L - 8);
const Key = ({ card }: { card: Card }) => (
  <p className="flex flex-wrap gap-x-5 gap-y-1">
    {card.innings.map((i, k) => (
      <span key={k} className="flex items-center gap-2">
        <span aria-hidden="true" className="w-5 h-1.5 rounded" style={{ background: k ? SECOND : FIRST }} />
        {team(i.batting).name}
      </span>
    ))}
  </p>
);
const Grid = ({ max, step }: { max: number; step: number }) => (
  <g stroke="#dbe8df" strokeWidth="1" fill="#5a7364" fontSize="13" className="num">
    {Array.from({ length: Math.floor(max / step) + 1 }, (_, i) => {
      const y = H - B - ((i * step) / max) * (H - B - 10);
      return (
        <g key={i}>
          <line x1={L} x2={W - 8} y1={y} y2={y} strokeOpacity={i ? 0.5 : 1} />
          <text x={L - 6} y={y + 4} textAnchor="end" stroke="none">
            {i * step}
          </text>
        </g>
      );
    })}
    {[5, 10, 15, 20].map((o) => (
      <text key={o} x={X(o)} y={H - 6} textAnchor="middle" stroke="none">
        {o}
      </text>
    ))}
  </g>
);
const Fig = ({ title, note, children }: { title: string; note: string; children: React.ReactNode }) => (
  <figure className="p-4">
    <figcaption className="mb-3">
      <h3 className="!text-2xl">{title}</h3>
      <p className="text-soft">{note}</p>
    </figcaption>
    <div className="rounded-xl ring-1 ring-edge bg-gradient-to-b from-white to-plate/60 p-3 sm:p-4">{children}</div>
  </figure>
);

type Chart = 'chance' | 'worm' | 'overs' | 'pairs' | 'matchup' | 'pitch' | 'wagon';
const CHARTS: [Chart, string][] = [
  ['chance', 'Win chance'],
  ['worm', 'Run race'],
  ['overs', 'Runs per over'],
  ['pairs', 'Partnerships'],
  ['matchup', 'Batter vs bowler'],
  ['pitch', 'Pitch map'],
  ['wagon', 'Wagon wheel'],
];

export function Graphs({ balls, card, replay }: { balls: Ball[]; card: Card; replay(b: Ball[]): void }) {
  const d = useMemo(() => {
    const c: Card = { innings: [], done: false },
      chance: { x: number; v: number; b: Ball }[] = [];
    for (const b of balls) {
      addBall(c, b);
      chance.push({ x: b.score.legal / 6 + (b.innings - 1) * OVERS, v: winChance(c), b });
    }
    return { chance, swings: keyMoments(balls, 3) };
  }, [balls]);
  const [who, setWho] = useState(''),
    [pick, setPick] = useState<Chart>('chance');
  if (balls.length < 2) return <Empty>Graphs start after the first few balls.</Empty>;
  const top = Math.max(60, Math.ceil(Math.max(...card.innings.map((i) => i.runs)) / 50) * 50),
    Y = (r: number) => H - B - (r / top) * (H - B - 10);
  const maxOver = Math.max(12, ...card.innings.flatMap((i) => i.overs.map((o) => o.runs))),
    YO = (r: number) => H - B - (r / maxOver) * (H - B - 10);
  const A = team(card.innings[0].batting),
    C = team(card.innings[0].bowling),
    cx = (x: number) => L + (x / (OVERS * 2)) * (W - L - 8),
    cy = (v: number) => H - B - (v / 100) * (H - B - 10),
    now = d.chance.at(-1)!;
  const batters = card.innings.flatMap((i) => i.batters).filter((b) => b.balls > 0),
    me = batters.find((b) => b.id === who) ?? [...batters].sort((a, b) => b.runs - a.runs)[0];
  const shots = balls.filter((b) => b.striker === me?.id && b.batRuns > 0);
  const show = (k: Chart) => pick === k;
  return (
    <div>
      <div role="group" aria-label="Choose a chart" className="flex gap-2 px-4 pt-4 pb-1 scroll-x">
        {CHARTS.map(([k, t]) => (
          <button key={k} type="button" aria-pressed={pick === k} onClick={() => setPick(k)} className="pill">
            {t}
          </button>
        ))}
      </div>
      {show('chance') && (
        <Fig
          title="Win chance"
          note={`Line near the top: ${A.name} are winning. Near the bottom: ${C.name}. It is a formula, not an AI guess.`}
        >
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full"
            role="img"
            aria-label={`Win chance now: ${A.name} ${now.v} percent, ${C.name} ${100 - now.v} percent`}
          >
            <g stroke="#dbe8df" fill="#5a7364" fontSize="13">
              {[0, 50, 100].map((v) => (
                <g key={v}>
                  <line x1={L} x2={W - 8} y1={cy(v)} y2={cy(v)} strokeDasharray={v === 50 ? '5 5' : ''} />
                  <text x={L - 6} y={cy(v) + 4} textAnchor="end" stroke="none">
                    {v}
                  </text>
                </g>
              ))}
              <line x1={cx(OVERS)} x2={cx(OVERS)} y1={10} y2={H - B} />
              <text x={cx(OVERS / 2)} y={H - 6} textAnchor="middle" stroke="none">
                Innings 1
              </text>
              <text x={cx(OVERS * 1.5)} y={H - 6} textAnchor="middle" stroke="none">
                Innings 2
              </text>
            </g>
            <defs>
              <clipPath id="wc-top">
                <rect x="0" y="0" width={W} height={cy(50)} />
              </clipPath>
              <clipPath id="wc-bot">
                <rect x="0" y={cy(50)} width={W} height={H} />
              </clipPath>
            </defs>
            {(['top', 'bot'] as const).map((k) => (
              <polygon
                key={k}
                clipPath={`url(#wc-${k})`}
                fill={k === 'top' ? A.colors[0] : C.colors[0]}
                fillOpacity=".22"
                points={[
                  ...d.chance.map((p) => `${cx(p.x).toFixed(1)},${cy(p.v).toFixed(1)}`),
                  `${cx(now.x).toFixed(1)},${cy(50)}`,
                  `${cx(d.chance[0].x).toFixed(1)},${cy(50)}`,
                ].join(' ')}
              />
            ))}
            <text x={L + 6} y={22} fontSize="12" fontWeight="700" fill="#10301f">
              {A.short} ahead
            </text>
            <text x={L + 6} y={H - B - 8} fontSize="12" fontWeight="700" fill="#10301f">
              {C.short} ahead
            </text>
            <polyline
              fill="none"
              stroke="#10301f"
              strokeWidth="2.2"
              strokeLinejoin="round"
              points={d.chance.map((p) => `${cx(p.x).toFixed(1)},${cy(p.v).toFixed(1)}`).join(' ')}
            />
            {d.chance
              .filter((p) => p.b.wicket)
              .map((p) => (
                <circle key={p.b.seq} cx={cx(p.x)} cy={cy(p.v)} r="4" fill="#d63a31" stroke="#fff" strokeWidth="1.5">
                  <title>{`${ballLabel(p.b)}: ${lastName(p.b.wicket!.out)} out`}</title>
                </circle>
              ))}
            {d.swings.map((s, i) => {
              const p = d.chance.find((x) => x.b.seq === s.b.seq)!;
              return (
                <g key={s.b.seq} className="cursor-pointer" onClick={() => replay([s.b])}>
                  <circle cx={cx(p.x)} cy={cy(p.v)} r="10" fill="#11884a" stroke="#fff" strokeWidth="2" />
                  <text x={cx(p.x)} y={cy(p.v) + 4.5} textAnchor="middle" fontSize="13" fontWeight="700" fill="#fff">
                    {i + 1}
                  </text>
                </g>
              );
            })}
            <circle cx={cx(now.x)} cy={cy(now.v)} r="5.5" fill="#fff" stroke="#10301f" strokeWidth="2" />
          </svg>
          <p className="text-soft">Red dots are wickets. Numbers mark the biggest moments.</p>
          {d.swings.length > 0 && (
            <div className="mt-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="font-semibold">Biggest moments</h4>
                <button
                  type="button"
                  className="btn btn-line"
                  onClick={() => replay([...d.swings].sort((a, b) => a.b.seq - b.b.seq).map((s) => s.b))}
                >
                  Watch all {d.swings.length}
                </button>
              </div>
              <ol className="mt-2 grid gap-1.5">
                {d.swings.map((s, i) => {
                  const by = s.after - s.before,
                    side = by > 0 ? A : C;
                  return (
                    <li key={s.b.seq}>
                      <button
                        type="button"
                        onClick={() => replay([s.b])}
                        className="w-full text-left flex items-center gap-3 rounded-lg bg-white ring-1 ring-edge hover:ring-leaf hover:bg-raised px-3 py-2"
                      >
                        <b className="grid place-items-center size-7 rounded-full bg-leaf text-white shrink-0">
                          {i + 1}
                        </b>
                        <span className="grow">
                          <span className="num text-soft">{ballLabel(s.b)}</span>{' '}
                          {s.b.wicket ? `${lastName(s.b.wicket.out)} out` : ballWords(s.b)}
                        </span>
                        <span className="num whitespace-nowrap">
                          {side.short} <b>+{Math.abs(by)}%</b>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}
        </Fig>
      )}
      {show('worm') && (
        <Fig title="Total runs" note="How each team's score grew, over by over.">
          <Key card={card} />
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full"
            role="img"
            aria-label={card.innings.map((i) => `${team(i.batting).name} ${i.runs} runs`).join(', ')}
          >
            <Grid max={top} step={50} />
            {card.innings.map((i, k) => {
              const pts = [
                `${X(0)},${Y(0)}`,
                ...balls
                  .filter((b) => b.innings === k + 1)
                  .map((b) => `${X(b.score.legal / 6).toFixed(1)},${Y(b.score.runs).toFixed(1)}`),
              ];
              return (
                <g key={k}>
                  <polygon
                    fill={k ? SECOND : FIRST}
                    fillOpacity=".08"
                    points={[...pts, `${X(i.legal / 6).toFixed(1)},${Y(0)}`].join(' ')}
                  />
                  <polyline
                    fill="none"
                    stroke={k ? SECOND : FIRST}
                    strokeWidth="2.5"
                    strokeLinejoin="round"
                    points={pts.join(' ')}
                  />
                  <text
                    x={X(i.legal / 6) + 4}
                    y={Y(i.runs) - 6}
                    fontSize="13"
                    fontWeight="700"
                    fill={k ? SECOND : FIRST}
                    textAnchor={i.legal > 100 ? 'end' : 'start'}
                  >
                    {i.runs}/{i.wickets}
                  </text>
                  {i.falls.map((f) => (
                    <circle key={f.wicket} cx={X(f.legal / 6)} cy={Y(f.runs)} r="4" fill="#d63a31" stroke="#fff" />
                  ))}
                </g>
              );
            })}
          </svg>
        </Fig>
      )}
      {show('overs') && (
        <Fig title="Runs in each over" note="Taller bars mean bigger overs.">
          <Key card={card} />
          <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label="Runs in each over">
            <Grid max={maxOver} step={maxOver > 20 ? 10 : 5} />
            {card.innings.map((i, k) =>
              i.overs.map((o) => (
                <rect
                  key={`${k}${o.over}`}
                  x={X(o.over - 1) + 3 + k * 12.5}
                  y={YO(o.runs)}
                  width="11"
                  rx="2"
                  height={Math.max(0, H - B - YO(o.runs))}
                  fill={k ? SECOND : FIRST}
                  fillOpacity={o.wickets ? 1 : 0.8}
                >
                  <title>{`${team(i.batting).short}, over ${o.over}: ${o.runs} runs, ${o.wickets} wickets`}</title>
                </rect>
              )),
            )}
          </svg>
        </Fig>
      )}
      {show('pairs') && <Partnerships balls={balls} card={card} />}
      {show('matchup') && <Matchup balls={balls} card={card} replay={replay} />}
      {show('pitch') && <PitchMap balls={balls} card={card} replay={replay} />}
      {show('wagon') && me && (
        <Fig title="Where the runs came from" note="Each line is a scoring shot. Tap one to watch it.">
          <label className="flex items-center gap-3 mb-3">
            <span className="text-soft">Batter</span>
            <select className="field max-w-72" value={me.id} onChange={(e) => setWho(e.target.value)}>
              {batters.map((b) => (
                <option key={b.id} value={b.id}>
                  {lastName(b.id)}, {b.runs} runs
                </option>
              ))}
            </select>
          </label>
          <svg
            viewBox="-110 -110 220 220"
            className="w-full max-w-md mx-auto"
            role="group"
            aria-label={`Scoring shots of ${lastName(me.id)}`}
          >
            <circle r="104" fill="#3f9a47" stroke="#f6efd9" strokeWidth="2" />
            <circle r="46" fill="none" stroke="#f6efd9" strokeOpacity=".4" strokeDasharray="4 3" />
            <rect x="-3.5" y="-17" width="7" height="34" fill="#d3b87f" />
            {shots.map((b) => {
              const [x, z] = toward(b.shot.angle, b.batRuns >= 4 ? 104 : 30 + b.batRuns * 16);
              const c = b.batRuns === 6 ? '#ff8f6b' : b.batRuns === 4 ? '#ffe27a' : '#e8f6e3';
              return (
                <g
                  key={b.seq}
                  role="button"
                  tabIndex={0}
                  aria-label={`${ballLabel(b)}, ${ballWords(b)}, ${b.shot.region}`}
                  className="cursor-pointer"
                  onClick={() => replay([b])}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      replay([b]);
                    }
                  }}
                >
                  <line x1="0" y1="-10" x2={x} y2={z - 10 > 104 ? 104 : z - 10} stroke="transparent" strokeWidth="9" />
                  <line
                    x1="0"
                    y1="-10"
                    x2={x * 0.97}
                    y2={(z - (b.batRuns >= 4 ? 0 : 10)) * 0.97}
                    stroke={c}
                    strokeWidth={b.batRuns >= 4 ? 2 : 1.2}
                  />
                </g>
              );
            })}
          </svg>
          <p className="mt-2 flex flex-wrap gap-x-5 justify-center text-soft">
            {[
              ['#e8f6e3', '1 to 3 runs'],
              ['#ffe27a', 'Fours'],
              ['#ff8f6b', 'Sixes'],
            ].map(([c, t]) => (
              <span key={t} className="flex items-center gap-2">
                <span aria-hidden="true" className="w-5 h-1 rounded" style={{ background: c }} />
                {t}
              </span>
            ))}
          </p>
        </Fig>
      )}
    </div>
  );
}

/** Each partnership as a bar. The two colours show how many runs each batter made in it. */
function Partnerships({ balls, card }: { balls: Ball[]; card: Card }) {
  const list = useMemo(() => partnershipsOf(balls), [balls]);
  if (!list.length) return null;
  const max = Math.max(20, ...list.map((p) => p.runs));
  return (
    <Fig title="Partnerships" note="Each bar is two batters together. The two parts show who made the runs.">
      {card.innings.map((i) => (
        <div key={i.no} className="mt-2">
          <h4 className="font-semibold">{team(i.batting).name}</h4>
          <ol className="mt-1.5 grid gap-1.5">
            {list
              .filter((p) => p.innings === i.no)
              .map((p) => (
                <li
                  key={p.wicket}
                  className="grid grid-cols-[minmax(0,11rem)_1fr_auto] items-center gap-3 text-[0.95rem] num"
                >
                  <span className="truncate">
                    {lastName(p.a)} & {lastName(p.b)}
                  </span>
                  <span
                    className="flex h-3.5 rounded-full overflow-hidden bg-edge/60"
                    role="img"
                    aria-label={`${lastName(p.a)} ${p.aRuns}, ${lastName(p.b)} ${p.bRuns}, extras ${p.runs - p.aRuns - p.bRuns}`}
                  >
                    <span style={{ width: `${(p.aRuns / max) * 100}%`, background: i.no === 1 ? FIRST : SECOND }} />
                    <span
                      style={{
                        width: `${(p.bRuns / max) * 100}%`,
                        background: i.no === 1 ? FIRST : SECOND,
                        opacity: 0.55,
                      }}
                    />
                    <span style={{ width: `${((p.runs - p.aRuns - p.bRuns) / max) * 100}%` }} className="bg-soft/50" />
                  </span>
                  <span>
                    <b>{p.runs}</b> <span className="text-soft">({p.balls})</span>
                  </span>
                </li>
              ))}
          </ol>
        </div>
      ))}
    </Fig>
  );
}

/** One batter against one bowler. It starts with the batter on strike and the bowler now. */
function Matchup({ balls, card, replay }: { balls: Ball[]; card: Card; replay(b: Ball[]): void }) {
  const inn = card.innings.at(-1),
    last = balls.at(-1);
  const batters = [...new Set(balls.map((b) => b.striker))],
    bowlers = [...new Set(balls.map((b) => b.bowler))];
  const [bat, setBat] = useState(''),
    [bowl, setBowl] = useState('');
  const a = batters.includes(bat) ? bat : inn?.striker && batters.includes(inn.striker) ? inn.striker : batters[0],
    z = bowlers.includes(bowl) ? bowl : (last?.bowler ?? bowlers[0]);
  if (!a || !z) return null;
  const m = matchup(balls, a, z),
    list = balls.filter((b) => m.seqs.includes(b.seq));
  return (
    <Fig title="Batter against bowler" note="Every ball this batter faced from this bowler in the match.">
      <div className="flex flex-wrap gap-3 items-center">
        <label className="flex items-center gap-2">
          <span className="text-soft">Batter</span>
          <select className="field !w-auto" value={a} onChange={(e) => setBat(e.target.value)}>
            {batters.map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2">
          <span className="text-soft">Bowler</span>
          <select className="field !w-auto" value={z} onChange={(e) => setBowl(e.target.value)}>
            {bowlers.map((id) => (
              <option key={id} value={id}>
                {nameOf(id)}
              </option>
            ))}
          </select>
        </label>
      </div>
      {m.balls === 0 ? (
        <p className="mt-3 text-soft">
          {lastName(a)} has not faced {lastName(z)} yet.
        </p>
      ) : (
        <>
          <dl className="mt-3 grid grid-cols-3 sm:grid-cols-6 gap-2 text-center num">
            {(
              [
                ['Balls', m.balls],
                ['Runs', m.runs],
                ['Strike rate', strikeRate(m.runs, m.balls).toFixed(0)],
                ['Dots', m.dots],
                ['4s / 6s', `${m.fours} / ${m.sixes}`],
                ['Out', m.outs],
              ] as const
            ).map(([k, v]) => (
              <div key={k} className="rounded-lg bg-white ring-1 ring-edge py-2">
                <dt className="text-soft text-sm">{k}</dt>
                <dd className="font-board text-2xl">{v}</dd>
              </div>
            ))}
          </dl>
          {list.length <= 30 && (
            <button type="button" className="btn btn-line mt-3" onClick={() => replay(list)}>
              Watch these {list.length} balls
            </button>
          )}
        </>
      )}
    </Fig>
  );
}

const PITCH_COLOR = (b: Ball) =>
  b.wicket
    ? '#ff5a4f'
    : b.batRuns === 6
      ? '#ff8f6b'
      : b.batRuns === 4
        ? '#ffe27a'
        : b.runs === 0
          ? '#7f9c8a'
          : '#f6efd9';
const BANDS: [string, number, number][] = [
  ['Yorker', 0, 1.8],
  ['Full', 1.8, 4],
  ['Good length', 4, 7],
  ['Short', 7, 9.5],
  ['Bouncer', 9.5, 12],
];
/** Where each ball landed, seen from above. The batter is at the bottom. Off side on the left, for every batter. */
function PitchMap({ balls, card, replay }: { balls: Ball[]; card: Card; replay(b: Ball[]): void }) {
  const [who, setWho] = useState('all');
  const withPitch = balls.filter((b) => b.pitch),
    bowlers = [...new Set(withPitch.map((b) => b.bowler))];
  if (!withPitch.length)
    return (
      <Fig title="Pitch map" note="Where the bowlers landed the ball.">
        <p className="text-soft">
          Pitch data starts with the next balls. Balls saved before this feature was added don't have it.
        </p>
      </Fig>
    );
  const list = withPitch.filter((b) => who === 'all' || b.bowler === who),
    S = 52,
    PX = (x: number) => 100 - x * S,
    PZ = (z: number) => 20 + z * 30;
  const by = (len: string) => list.filter((b) => b.pitch!.length === len);
  return (
    <Fig title="Pitch map" note="Where each ball landed. The batter is at the bottom. Tap a dot to watch that ball.">
      <label className="flex items-center gap-3 mb-3">
        <span className="text-soft">Bowler</span>
        <select className="field max-w-72" value={who} onChange={(e) => setWho(e.target.value)}>
          <option value="all">All bowlers</option>
          {bowlers.map((id) => (
            <option key={id} value={id}>
              {nameOf(id)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid sm:grid-cols-[minmax(0,15rem)_1fr] gap-5 items-start">
        <svg
          viewBox="0 0 200 400"
          className="w-full max-w-60 mx-auto"
          role="group"
          aria-label={`Pitch map, ${list.length} balls`}
        >
          <rect x="0" y="0" width="200" height="400" fill="#2f7f45" rx="6" />
          <rect x={PX(1.5)} y="10" width={S * 3} height="380" fill="#d3b87f" />
          {BANDS.map(([t, a, z], i) => (
            <g key={t}>
              <rect
                x={PX(1.5)}
                y={400 - PZ(z)}
                width={S * 3}
                height={(z - a) * 30}
                fill={i % 2 ? '#c8ab70' : 'transparent'}
                opacity=".55"
              />
              <text x="4" y={400 - PZ((a + z) / 2) + 4} fontSize="10" fill="#f6efd9" opacity=".8">
                {t}
              </text>
            </g>
          ))}
          <rect x={PX(0.115)} y={400 - 26} width={S * 0.23} height="8" fill="#f6efd9" />
          <line x1={PX(1.5)} x2={PX(-1.5)} y1={400 - PZ(1.22)} y2={400 - PZ(1.22)} stroke="#fff" strokeWidth="1.5" />
          <text x={PX(1.1)} y="396" fontSize="10" fill="#13472f" textAnchor="middle">
            Off
          </text>
          <text x={PX(-1.1)} y="396" fontSize="10" fill="#13472f" textAnchor="middle">
            Leg
          </text>
          {list.map((b) => (
            <circle
              key={b.seq}
              cx={PX(b.pitch!.x)}
              cy={400 - PZ(b.pitch!.z)}
              r="5"
              fill={PITCH_COLOR(b)}
              stroke="#13472f"
              strokeWidth="1"
              className="cursor-pointer"
              role="button"
              tabIndex={0}
              aria-label={`${ballLabel(b)}, ${b.pitch!.length}, ${ballWords(b)}`}
              onClick={() => replay([b])}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  replay([b]);
                }
              }}
            >
              <title>{`${ballLabel(b)} ${nameOf(b.bowler)}: ${b.pitch!.length}, ${ballWords(b)}`}</title>
            </circle>
          ))}
        </svg>
        <div>
          <table className="grid-table">
            <thead>
              <tr>
                <th scope="col">Length</th>
                <th scope="col">Balls</th>
                <th scope="col">Runs</th>
                <th scope="col">Wickets</th>
              </tr>
            </thead>
            <tbody>
              {(['yorker', 'full', 'good', 'short', 'bouncer'] as const).map((l) => {
                const x = by(l);
                return (
                  <tr key={l}>
                    <td className="capitalize">{l === 'good' ? 'Good length' : l}</td>
                    <td>{x.length}</td>
                    <td>{x.reduce((s, b) => s + b.runs, 0)}</td>
                    <td>{x.filter((b) => b.wicket && b.wicket.kind !== 'runout').length}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-soft">
            {[
              ['#ff5a4f', 'Wicket'],
              ['#ff8f6b', 'Six'],
              ['#ffe27a', 'Four'],
              ['#f6efd9', 'Runs'],
              ['#7f9c8a', 'Dot'],
            ].map(([c, t]) => (
              <span key={t} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-full" style={{ background: c }} />
                {t}
              </span>
            ))}
          </p>
        </div>
      </div>
    </Fig>
  );
}
