// The innings summary and its 3 highlights. The stadium can replay each highlight, because it is a real saved ball.
import { tell } from '../bus.ts';
import { isDuplicate, summaries } from '../db.ts';
import { addBall, ballLabel, overs, winChance, type Card } from '../../../shared/scoring.ts';
import { lastName, team } from '../../../shared/teams.ts';
import type { Ball, MatchInfo, Summary } from '../../../shared/types.ts';
import { buildFacts } from './facts.ts';
import { fillFacts } from './guard.ts';
import { askLlm } from './llm.ts';

/** The balls that changed the win chance most. */
export function bigMoments(balls: Ball[], innings: number, max = 8): Ball[] {
  const card: Card = { innings: [], done: false };
  const list: { b: Ball; move: number }[] = [];
  let before = 50;
  for (const b of balls) {
    addBall(card, b);
    const after = winChance(card);
    if (b.innings === innings && (b.wicket || b.batRuns >= 4))
      list.push({ b, move: Math.abs(after - before) + (b.wicket ? 3 : b.batRuns === 6 ? 2 : 0) });
    before = after;
  }
  return list
    .sort((x, y) => y.move - x.move)
    .slice(0, max)
    .map((x) => x.b);
}
const title = (b: Ball) =>
  b.wicket
    ? `${lastName(b.bowler)} gets ${lastName(b.wicket.out)} out`
    : `${lastName(b.striker)} hits ${b.batRuns === 6 ? 'a six' : 'a four'}`;

export async function makeSummary(m: MatchInfo, balls: Ball[], innings: 1 | 2, useAi = true): Promise<Summary> {
  const mine = balls.filter((b) => b.innings <= innings);
  const moments = bigMoments(mine, innings);
  const facts = buildFacts(m, mine);
  const card = mine.reduce(addBall, { innings: [], done: false } as Card);
  const inn = card.innings[innings - 1],
    T = team(inn.batting).name;
  const top = [...inn.batters].sort((a, b) => b.runs - a.runs)[0],
    bowl = [...inn.bowlers].sort((a, b) => b.wickets - a.wickets || a.runs - b.runs)[0];
  const s: Summary = {
    matchId: m.id,
    loop: m.loop,
    innings,
    team: inn.batting,
    by: 'code',
    text: `${T} finished on ${inn.runs}/${inn.wickets} in ${overs(inn.legal)} overs. ${lastName(top.id)} made ${top.runs} from ${top.balls} balls, and ${lastName(bowl.id)} took ${bowl.wickets} for ${bowl.runs}.`,
    highlights: moments
      .slice(0, 3)
      .sort((a, b) => a.seq - b.seq)
      .map((b) => ({ seq: b.seq, title: title(b) })),
  };
  if (!useAi) return s;
  const keep = [`innings${innings}.`, `bat.${inn.batting}`, `bowl.${inn.bowling}`, 'match.', 'target'];
  const list = [...facts]
    .filter(([id]) => keep.some((k) => id.startsWith(k)) && !/\.over\d/.test(id))
    .map(([id, f]) => `${id} | ${f.label} | ${f.value}`)
    .join('\n');
  const out = await askLlm<{ text?: string; picks?: { i: number }[] }>({
    who: 'feed',
    timeoutMs: 12_000,
    maxTokens: 900,
    system: `You write a short innings summary (3 sentences, simple English) from FACTS (id | what it is | value). Never write a digit, a number word or a player's name. Write {{fact id}} and our code fills it. Use only the FACTS. Then pick the 3 most exciting MOMENTS by their "i".
Reply with JSON only: {"text":"...","picks":[{"i":0},{"i":2},{"i":5}]}`,
    user: `FACTS\n${list}\n\nMOMENTS\n${JSON.stringify(moments.map((b, i) => ({ i, over: ballLabel(b), what: title(b) })))}`,
  });
  const text = fillFacts(out?.text, facts);
  if (text) {
    s.text = text.text;
    s.by = 'ai';
  }
  const picks = [...new Set((Array.isArray(out?.picks) ? out.picks : []).map((p) => p?.i))]
    .filter((i) => Number.isInteger(i) && moments[i])
    .slice(0, 3);
  if (picks.length === 3)
    s.highlights = picks
      .map((i) => moments[i])
      .sort((a, b) => a.seq - b.seq)
      .map((b) => ({ seq: b.seq, title: title(b) }));
  return s;
}
export async function saveSummary(m: MatchInfo, balls: Ball[], innings: 1 | 2) {
  if (await summaries.countDocuments({ matchId: m.id, loop: m.loop, innings }, { limit: 1 })) return;
  const s = await makeSummary(m, balls, innings);
  try {
    await summaries.insertOne({ ...s });
  } catch (e) {
    if (!isDuplicate(e)) throw e;
    return;
  }
  tell(m.id, { type: 'summary', summary: s });
}
