import {
  ballLabel,
  overs,
  projected,
  runRate,
  strikeRate,
  targetOf,
  winChance,
  MAX_BALLS,
  type Card,
} from '../../../shared/scoring.ts';
import { lastName, team, isAlways } from '../../../shared/teams.ts';
import type { Ball, MatchInfo } from '../../../shared/types.ts';
import { Flag } from '../ui/art.tsx';
import { ballWords, Chip, PlayerLink, Plates } from '../ui/ui.tsx';

const TH = 'py-1.5 px-1.5 sm:px-2 text-right font-semibold text-[0.8rem] uppercase tracking-wide text-soft';
const TD = 'py-2 px-1.5 sm:px-2 text-right num';

/** The scoreboard. It is the first thing on the page, and every number comes from the saved balls. */
export function Board({ match, card, balls }: { match: MatchInfo; card: Card; balls: Ball[] }) {
  const inn = card.innings.at(-1),
    first = card.innings[0],
    last = balls.at(-1);
  if (!inn || !last) return <div className="panel p-6 text-center text-soft">Waiting for the first ball.</div>;
  const target = targetOf(card),
    T = team(inn.batting),
    O = team(inn.bowling);
  const recent = balls.filter((b) => b.innings === inn.no).slice(-12),
    proj = projected(inn);
  const pair = [inn.batters.find((b) => b.id === inn.striker), inn.batters.find((b) => b.id === inn.nonStriker)];
  const bowl = inn.bowlers.find((b) => b.id === last.bowler)!,
    prev = inn.bowlers.find((b) => b.id === inn.lastBowler && b.id !== bowl.id);
  const need =
    target !== null && !card.done
      ? { runs: target - (inn.no === 2 ? inn.runs : 0), balls: MAX_BALLS - (inn.no === 2 ? inn.legal : 0) }
      : null;
  const chance = winChance(card),
    A = team(first.batting),
    B = team(first.bowling);
  const other = inn.no === 2 ? first : null,
    fall = inn.falls.at(-1),
    fell = fall && inn.batters.find((b) => b.id === fall.out);
  const status = card.done
    ? (match.result ?? 'Match over')
    : inn.no === 2 && need
      ? `${T.name} need ${need.runs} run${need.runs === 1 ? '' : 's'} from ${need.balls} ball${need.balls === 1 ? '' : 's'}`
      : target !== null
        ? `${O.name} need ${target} to win`
        : `${T.name} are batting first`;
  const crr = runRate(inn.runs, inn.legal),
    rrr = need && inn.no === 2 && need.balls > 0 ? runRate(need.runs, need.balls) : null;
  return (
    <section aria-label="Scoreboard" className="panel overflow-hidden !border-0">
      <div className="band px-4 sm:px-6 pt-4 pb-5">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[0.9rem] text-soft mb-3">
          <span className="rounded-full bg-white/15 px-2.5 py-0.5 font-semibold text-white">Innings {inn.no}</span>
          <span>
            {isAlways(match.id) ? 'Simulated match' : match.stage} · {T.short} vs {O.short}
          </span>
          {other && (
            <span className="ml-auto">
              {A.short}{' '}
              <b className="text-white num">
                {other.runs}/{other.wickets}
              </b>{' '}
              ({overs(other.legal)})
            </span>
          )}
        </p>
        <div className="grid gap-4 sm:grid-cols-[1fr_auto] items-center">
          <div className="flex items-center gap-3 sm:gap-4 min-w-0">
            <Flag id={inn.batting} className="w-14 sm:w-20 rounded ring-2 ring-white/50 shadow-lg" />
            <div className="min-w-0">
              <h1 className="!text-[clamp(1.7rem,1.3rem+1.8vw,2.7rem)] leading-none text-white">{T.name}</h1>
              <p className="text-soft mt-1">
                {inn.no === 2 ? 'Chasing' : 'Batting first'} against {O.name}
              </p>
            </div>
          </div>
          <div className="flex items-end gap-4 sm:gap-5 text-[clamp(3rem,2.2rem+4vw,4.8rem)]" aria-hidden="true">
            <span className="flex items-center gap-[0.08em]">
              <Plates value={inn.runs} />
              <span className="font-board font-bold text-[0.7em] leading-none text-white/60">/</span>
              <Plates value={inn.wickets} />
            </span>
            <span className="text-[0.5em] pb-[0.05em]">
              <span className="block font-sans text-[0.9rem] leading-none text-soft mb-1.5">Overs</span>
              <Plates value={overs(inn.legal)} />
            </span>
          </div>
        </div>
        <p className="sr-only">
          {T.name} {inn.runs} for {inn.wickets} after {overs(inn.legal)} overs.
        </p>
        <div className="mt-4 flex flex-wrap gap-2 text-[0.95rem] num">
          <Stat k="Run rate" v={crr.toFixed(2)} />
          {rrr !== null && <Stat k="Required" v={rrr.toFixed(2)} hot={rrr > crr + 2} />}
          {target !== null && inn.no === 2 && <Stat k="Target" v={String(target)} />}
          {!inn.done && <Stat k="Partnership" v={`${inn.pair.runs} (${inn.pair.balls})`} />}
          {proj && <Stat k="Projected" v={String(proj.now)} />}
        </div>
      </div>

      <div className="grid md:grid-cols-2 md:divide-x divide-edge">
        <div className="overflow-x-auto min-w-0">
          <table className="w-full text-[0.97rem]">
            <caption className="sr-only">Batters at the crease</caption>
            <thead className="bg-plate">
              <tr>
                <th scope="col" className={`${TH} !text-left pl-4`}>
                  Batter
                </th>
                <th scope="col" className={TH}>
                  <abbr title="Runs">R</abbr>
                </th>
                <th scope="col" className={TH}>
                  <abbr title="Balls">B</abbr>
                </th>
                <th scope="col" className={TH}>
                  4s
                </th>
                <th scope="col" className={TH}>
                  6s
                </th>
                <th scope="col" className={`${TH} pr-4`}>
                  <abbr title="Strike rate">SR</abbr>
                </th>
              </tr>
            </thead>
            <tbody>
              {pair.map(
                (x, i) =>
                  x && (
                    <tr key={x.id} className="border-t border-edge/70">
                      <td className="py-2 pl-3 sm:pl-4 pr-1.5 sm:pr-2">
                        <span className="flex items-center gap-1.5 sm:gap-2">
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${i ? 'bg-transparent' : 'bg-leaf'}`}
                          />
                          <PlayerLink id={x.id} tag className={i ? '' : 'font-semibold'} />
                          {!i && <span className="sr-only">on strike</span>}
                        </span>
                      </td>
                      <td className={TD}>
                        <b className="font-board text-xl leading-none">{x.runs}</b>
                      </td>
                      <td className={TD}>{x.balls}</td>
                      <td className={TD}>{x.fours}</td>
                      <td className={TD}>{x.sixes}</td>
                      <td className={`${TD} pr-4`}>{x.balls ? strikeRate(x.runs, x.balls).toFixed(1) : '-'}</td>
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
        <div className="overflow-x-auto min-w-0 max-md:border-t border-edge">
          <table className="w-full text-[0.97rem]">
            <caption className="sr-only">Bowlers</caption>
            <thead className="bg-plate">
              <tr>
                <th scope="col" className={`${TH} !text-left pl-4`}>
                  Bowler
                </th>
                <th scope="col" className={TH}>
                  <abbr title="Overs">O</abbr>
                </th>
                <th scope="col" className={TH}>
                  <abbr title="Maidens">M</abbr>
                </th>
                <th scope="col" className={TH}>
                  <abbr title="Runs">R</abbr>
                </th>
                <th scope="col" className={TH}>
                  <abbr title="Wickets">W</abbr>
                </th>
                <th scope="col" className={`${TH} pr-4`}>
                  <abbr title="Economy">Econ</abbr>
                </th>
              </tr>
            </thead>
            <tbody>
              {[bowl, prev].map(
                (x, i) =>
                  x && (
                    <tr key={x.id} className="border-t border-edge/70">
                      <td className="py-2 pl-3 sm:pl-4 pr-1.5 sm:pr-2">
                        <span className="flex items-center gap-1.5 sm:gap-2">
                          <span
                            aria-hidden="true"
                            className={`size-2 shrink-0 rounded-full ${i ? 'bg-transparent' : 'bg-ball'}`}
                          />
                          <PlayerLink id={x.id} tag className={i ? '' : 'font-semibold'} />
                          {!i && <span className="sr-only">bowling now</span>}
                        </span>
                      </td>
                      <td className={TD}>{overs(x.legal)}</td>
                      <td className={TD}>{x.maidens}</td>
                      <td className={TD}>{x.runs}</td>
                      <td className={TD}>
                        <b className="font-board text-xl leading-none">{x.wickets}</b>
                      </td>
                      <td className={`${TD} pr-4`}>{x.legal ? runRate(x.runs, x.legal).toFixed(2) : '-'}</td>
                    </tr>
                  ),
              )}
            </tbody>
          </table>
        </div>
      </div>

      <div className="border-t border-edge px-4 sm:px-6 py-3 flex flex-wrap items-center gap-x-4 gap-y-2">
        <span className="text-soft text-[0.85rem] font-semibold uppercase tracking-wide">Recent</span>
        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Last 12 balls, oldest first">
          {/* Narrow phones show the last 8, so the strip stays on one line */}
          {recent.map((b, i) => (
            <span key={b.seq} className={recent.length - i > 8 ? 'contents max-sm:hidden' : 'contents'}>
              {i > 0 && b.over !== recent[i - 1].over && (
                <span
                  aria-hidden="true"
                  className={`w-px h-6 bg-edge mx-1 ${recent.length - i >= 8 ? 'max-sm:hidden' : ''}`}
                />
              )}
              <Chip b={b} />
            </span>
          ))}
        </div>
        {fell && fall && (
          <p className="md:ml-auto text-[0.93rem] text-soft">
            Last wicket:{' '}
            <b className="text-chalk font-semibold">
              {lastName(fell.id)} {fell.runs} ({fell.balls})
            </b>{' '}
            at {fall.runs}/{fall.wicket}
          </p>
        )}
      </div>

      <div className="bg-gradient-to-r from-raised to-board border-t border-edge px-4 sm:px-6 py-3.5 grid gap-x-8 gap-y-3 md:grid-cols-[1.2fr_1fr] items-center">
        <div>
          <p className={`font-semibold text-[1.05rem] ${card.done ? 'text-leaf' : ''}`}>{status}</p>
          {proj && (
            <p className="text-soft text-[0.93rem] num">
              Projected: {proj.at.map(([r, n]) => `${n} at ${r} an over`).join(' · ')}
            </p>
          )}
        </div>
        <div role="img" aria-label={`Win chance: ${A.name} ${chance} percent, ${B.name} ${100 - chance} percent`}>
          <div className="flex justify-between items-end text-[0.93rem] num mb-1">
            <span className="flex items-center gap-1.5">
              <Flag id={A.id} className="w-5" />
              {A.short} <b className="text-base">{chance}%</b>
            </span>
            <span className="text-soft text-[0.8rem] uppercase tracking-wide font-semibold">Win chance</span>
            <span className="flex items-center gap-1.5">
              <b className="text-base">{100 - chance}%</b> {B.short}
              <Flag id={B.id} className="w-5" />
            </span>
          </div>
          <div className="flex h-2.5 rounded-full overflow-hidden bg-edge">
            <span
              style={{ width: `${chance}%`, background: A.colors[0] }}
              className="transition-[width] duration-500"
            />
            <span className="w-0.5 bg-white" />
            <span style={{ background: B.colors[0] }} className="grow" />
          </div>
        </div>
      </div>
      <Announce last={last} done={card.done ? match.result : null} />
    </section>
  );
}
const Stat = ({ k, v, hot }: { k: string; v: string; hot?: boolean }) => (
  <span className={`rounded-lg px-3 py-1.5 ${hot ? 'bg-ball/85' : 'bg-white/12'} ring-1 ring-white/15`}>
    <span className="text-soft mr-1.5">{k}</span>
    <b className="text-white">{v}</b>
  </span>
);
/** Screen readers hear only the big moments, not every ball. */
function Announce({ last, done }: { last: Ball; done: string | null }) {
  const big = last.wicket || last.batRuns >= 4 || last.score.legal % 6 === 0;
  return (
    <p className="sr-only" aria-live="polite">
      {done ??
        (big
          ? `${ballLabel(last)}, ${ballWords(last)}. ${team(last.batting).name} ${last.score.runs} for ${last.score.wickets}.`
          : '')}
    </p>
  );
}
