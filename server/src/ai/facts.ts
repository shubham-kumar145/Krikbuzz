// Turns the saved balls into a list of facts. Every number in "Ask the match" comes from here, never from AI.
import {
  ballLabel,
  extrasTotal,
  overs,
  projected,
  runRate,
  scorecard,
  strikeRate,
  targetOf,
  winChance,
  MAX_BALLS,
  type Card,
} from '../../../shared/scoring.ts';
import { nameOf, team } from '../../../shared/teams.ts';
import type { Ball, MatchInfo } from '../../../shared/types.ts';

export interface Fact {
  label: string;
  value: string;
  seqs: number[];
}
const n = (x: number, w: string) => `${x} ${w}${x === 1 ? '' : /x$/.test(w) ? 'es' : 's'}`;

export function buildFacts(m: MatchInfo, balls: Ball[], card: Card = scorecard(balls)): Map<string, Fact> {
  const f = new Map<string, Fact>();
  const add = (id: string, label: string, value: string | number, seqs: number[] = []) =>
    f.set(id, { label, value: String(value), seqs });
  const seqs = (test: (b: Ball) => boolean) => balls.filter(test).map((b) => b.seq);
  add('match.teams', 'Teams playing', m.teams.map((t) => (t ? team(t).name : 'to be decided')).join(' and '));
  add('match.venue', 'Ground', m.venue);
  add('match.status', 'Match status', m.status === 'live' ? 'live now' : m.status);
  if (m.result) add('match.result', 'Final result', m.result);
  if (m.star) add('match.star', 'Player of the match', nameOf(m.star));

  for (const i of card.innings) {
    const k = `innings${i.no}`,
      T = team(i.batting).name,
      all = seqs((b) => b.innings === i.no);
    add(`${k}.team`, `Team batting in innings ${i.no}`, T);
    add(`${k}.score`, `${T} score`, `${i.runs}/${i.wickets}`, all);
    add(`${k}.runs`, `${T} runs`, i.runs, all);
    add(
      `${k}.wickets`,
      `${T} wickets lost`,
      i.wickets,
      i.falls.map((x) => x.seq),
    );
    add(`${k}.overs`, `${T} overs batted`, overs(i.legal), all);
    add(`${k}.runrate`, `${T} run rate`, runRate(i.runs, i.legal).toFixed(2), all);
    add(
      `${k}.extras`,
      `${T} extras`,
      extrasTotal(i),
      seqs((b) => b.innings === i.no && !!b.extra),
    );
    add(
      `${k}.wides`,
      `${T} runs from wides`,
      i.extras.wide,
      seqs((b) => b.innings === i.no && b.extra?.kind === 'wide'),
    );
    add(
      `${k}.fours`,
      `${T} fours`,
      i.batters.reduce((s, b) => s + b.fours, 0),
      seqs((b) => b.innings === i.no && b.batRuns === 4),
    );
    add(
      `${k}.sixes`,
      `${T} sixes`,
      i.batters.reduce((s, b) => s + b.sixes, 0),
      seqs((b) => b.innings === i.no && b.batRuns === 6),
    );
    if (i.legal >= 36) {
      const p = i.overs.slice(0, 6);
      add(
        `${k}.powerplay`,
        `${T} runs in the first 6 overs`,
        p.reduce((s, o) => s + o.runs, 0),
        seqs((b) => b.innings === i.no && b.over <= 6),
      );
    }
    for (const o of i.overs)
      add(
        `${k}.over${o.over}.runs`,
        `${T} runs in over ${o.over} (bowled by ${nameOf(o.bowler)})`,
        o.runs,
        seqs((b) => b.innings === i.no && b.over === o.over),
      );
    for (const b of i.batters) {
      const p = `bat.${b.id}`,
        N = nameOf(b.id);
      add(`${p}.name`, `Batter (${T})`, N, b.seqs);
      add(`${p}.runs`, `${N} runs`, b.runs, b.seqs);
      add(`${p}.balls`, `${N} balls faced`, b.balls, b.seqs);
      add(
        `${p}.fours`,
        `${N} fours`,
        b.fours,
        seqs((x) => x.striker === b.id && x.batRuns === 4),
      );
      add(
        `${p}.sixes`,
        `${N} sixes`,
        b.sixes,
        seqs((x) => x.striker === b.id && x.batRuns === 6),
      );
      add(`${p}.strikerate`, `${N} strike rate`, strikeRate(b.runs, b.balls).toFixed(1), b.seqs);
      add(`${p}.out`, `${N} status`, b.how ? `out, ${b.how}` : 'not out', b.seqs.slice(-1));
    }
    for (const b of i.bowlers) {
      const p = `bowl.${b.id}`,
        N = nameOf(b.id);
      add(`${p}.name`, `Bowler (${team(i.bowling).name})`, N, b.seqs);
      add(
        `${p}.wickets`,
        `${N} wickets`,
        b.wickets,
        seqs((x) => x.bowler === b.id && !!x.wicket && x.wicket.kind !== 'runout'),
      );
      add(`${p}.runs`, `${N} runs given`, b.runs, b.seqs);
      add(`${p}.overs`, `${N} overs bowled`, overs(b.legal), b.seqs);
      add(`${p}.economy`, `${N} economy`, runRate(b.runs, b.legal).toFixed(2), b.seqs);
      add(`${p}.dots`, `${N} dot balls`, b.dots, b.seqs);
    }
  }
  // Leaders of the whole match. When two players are level, both are named.
  const best = <T>(list: T[], score: (x: T) => number) => {
    const top = Math.max(...list.map(score));
    return top > 0 ? list.filter((x) => score(x) === top) : [];
  };
  const bats = card.innings.flatMap((i) => i.batters),
    bowls = card.innings.flatMap((i) => i.bowlers),
    ovs = card.innings.flatMap((i) => i.overs.map((o) => ({ ...o, inn: i })));
  const join = (l: { id: string }[]) => l.map((x) => nameOf(x.id)).join(' and ');
  const lead = (id: string, what: string, list: { id: string; seqs: number[] }[], count: number, unit: string) => {
    if (!list.length) return;
    add(
      `${id}.name`,
      what,
      join(list),
      list.flatMap((x) => x.seqs),
    );
    add(
      `${id}.count`,
      `${what}: ${unit}`,
      count,
      list.flatMap((x) => x.seqs),
    );
  };
  const tr = best(bats, (b) => b.runs);
  lead('leader.runs', 'Top scorer', tr, tr[0]?.runs, 'runs');
  if (tr.length === 1) add('leader.runs.balls', 'Top scorer: balls faced', tr[0].balls, tr[0].seqs);
  const t4 = best(bats, (b) => b.fours);
  lead('leader.fours', 'Most fours', t4, t4[0]?.fours, 'fours');
  const t6 = best(bats, (b) => b.sixes);
  lead('leader.sixes', 'Most sixes', t6, t6[0]?.sixes, 'sixes');
  const wmax = best(bowls, (b) => b.wickets),
    tw = wmax.filter((b) => b.runs === Math.min(...wmax.map((x) => x.runs)));
  lead('leader.wickets', 'Best bowler', tw, tw[0]?.wickets, 'wickets');
  if (tw[0]) add('leader.wickets.runs', 'Best bowler: runs given', tw[0].runs, tw[0].seqs);
  const eco = bowls.filter((b) => b.legal >= 12).sort((a, b) => a.runs / a.legal - b.runs / b.legal)[0];
  if (eco) {
    add('leader.economy.name', 'Best economy (2 overs or more)', nameOf(eco.id), eco.seqs);
    add('leader.economy.rate', 'Best economy rate', runRate(eco.runs, eco.legal).toFixed(2), eco.seqs);
  }
  const bo = best(ovs, (o) => o.runs)[0];
  if (bo) {
    const s = seqs((b) => b.innings === bo.inn.no && b.over === bo.over);
    add('bigover.runs', 'Biggest over: runs', bo.runs, s);
    add('bigover.number', 'Biggest over: over number', bo.over, s);
    add('bigover.team', 'Biggest over: batting team', team(bo.inn.batting).name, s);
    add('bigover.bowler', 'Biggest over: bowler', nameOf(bo.bowler), s);
  }

  const inn = card.innings.at(-1),
    last = balls.at(-1);
  if (inn && last) {
    if (!card.done && !inn.done) {
      add('now.striker', 'Batter on strike', nameOf(inn.striker));
      add('now.nonstriker', 'Other batter', nameOf(inn.nonStriker));
      add(
        'now.partnership',
        'Current partnership',
        `${n(inn.pair.runs, 'run')} from ${n(inn.pair.balls, 'ball')}`,
        balls.filter((b) => b.innings === inn.no && b.seq > (inn.falls.at(-1)?.seq ?? 0)).map((b) => b.seq),
      );
      add('now.bowler', 'Bowler of the last ball', nameOf(last.bowler), [last.seq]);
      const c = winChance(card),
        a = card.innings[0];
      add('chance.batfirst.team', 'Team that batted first', team(a.batting).name);
      add('chance.batfirst', `Win chance of ${team(a.batting).name} from our formula`, `${c}%`);
      add('chance.chasing.team', 'Team that bats second', team(a.bowling).name);
      add('chance.chasing', `Win chance of ${team(a.bowling).name} from our formula`, `${100 - c}%`);
    }
    add(
      'last.ball',
      'Last ball',
      `${ballLabel(last)}: ${last.wicket ? 'wicket' : last.extra ? `${last.extra.kind === 'noball' ? 'no-ball' : last.extra.kind}, ${n(last.runs, 'run')}` : n(last.runs, 'run')}`,
      [last.seq],
    );
    const fall = card.innings.flatMap((i) => i.falls.map((x) => ({ ...x, i }))).at(-1);
    if (fall) {
      add('last.wicket', 'Last wicket', nameOf(fall.out), [fall.seq]);
      add('last.wicket.how', 'Last wicket: how', fall.i.batters.find((b) => b.id === fall.out)!.how!, [fall.seq]);
      add('last.wicket.score', 'Score when the last wicket fell', `${fall.runs}/${fall.wicket}`, [fall.seq]);
    }
    const target = targetOf(card);
    if (target !== null) {
      add('target', 'Target', target);
      const b = card.innings[1],
        left = MAX_BALLS - (b?.legal ?? 0),
        need = target - (b?.runs ?? 0);
      if (!card.done) {
        add('need.runs', 'Runs still needed', need);
        add('need.balls', 'Balls left', left);
        add('need.rate', 'Run rate needed', runRate(need, left).toFixed(2));
      }
    }
    // What each side needs from here, in one sentence. Only numbers from the card and the win chance formula.
    if (!card.done && !inn.done) {
      const B = team(inn.batting).name,
        O = team(inn.bowling).name,
        wk = 10 - inn.wickets,
        c = winChance(card);
      if (inn.no === 2 && target !== null) {
        const need = target - inn.runs,
          left = MAX_BALLS - inn.legal;
        add(
          'situation',
          'What each side needs now',
          `${B} need ${n(need, 'run')} from ${n(left, 'ball')} (${runRate(need, left).toFixed(2)} an over) with ${n(wk, 'wicket')} left. ${O} need ${n(wk, 'wicket')}, or to keep them under ${target}. Our formula gives ${B} a ${100 - c}% chance.`,
        );
      } else {
        const p = projected(inn);
        add(
          'situation',
          'What each side needs now',
          `${B} are ${inn.runs}/${inn.wickets} after ${overs(inn.legal)} overs${p ? `, on track for about ${p.now}` : ''}. A total near 166 makes it an even match by our formula, which gives ${B} a ${c}% chance now. ${O} need early wickets to keep the total down.`,
        );
      }
    }
  }
  return f;
}
