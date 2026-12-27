// AI commentary: one line for every ball, written from that ball's data only.
// The simulator knows the next over before it is bowled, so we ask for the whole over in one call.
// If the AI is late or wrong, the ready-made line stays and the ball is never delayed.
import { tell } from '../bus.ts';
import { balls } from '../db.ts';
import { fill, kindOf } from '../lines.ts';
import { player } from '../../../shared/teams.ts';
import type { Ball, Line } from '../../../shared/types.ts';
import { hasHinglishNumber, lineIsSafe } from './guard.ts';
import { askLlm, hasLlm } from './llm.ts';

export const commentaryStats = { ai: 0, thrownAway: 0 };
const SYSTEM = `You are a lively TV cricket commentator. You get a list of balls. Write ONE short line for each ball in English ("en"), one in Hindi, Devanagari script ("hi"), and one in Hinglish ("hg": Hindi written in English letters, like "Kya shot hai {striker} ka!").
Rules:
- Use only the data given for that ball. Do not add scores, history, weather, crowd size or records.
- Never write a digit or a number word. Never write a player's name. Use these places and our code will fill them: {striker}, {bowler}, {region}, and {fielder} only if the ball has a fielder.
- Every line must contain {striker} or {bowler}.
- If the result is four, say "four" (Hindi: चौका). If six, say "six" (छक्का). If a wicket, say "out" (आउट) and how. In Hinglish use the English cricket words (four, six, out, wide, no-ball). Never use those words for other balls.
- Very short: 3 to 6 words per line, like a quick TV call ("FOUR! Lovely drive, {striker}."). The next ball comes in 2 seconds. Make the lines different from each other.
Reply with JSON only: {"lines":[{"i":0,"en":"...","hi":"...","hg":"..."}]}`;

export async function writeLines(over: Ball[], isSent: (seq: number) => boolean) {
  if (!hasLlm() || !over.length) return;
  const data = over.map((b, i) => ({
    i,
    result: b.wicket ? `wicket, ${b.wicket.kind}` : kindOf(b),
    shot: b.shot.name,
    inTheAir: b.shot.air,
    fielder: !!b.wicket?.fielder,
    bowlerStyle: player(b.bowler).bowls,
    batterHand: player(b.striker).hand,
    freeHit: b.freeHit,
  }));
  const out = await askLlm<{ lines?: { i: number; en: string; hi: string; hg?: string }[] }>({
    who: 'feed',
    timeoutMs: 12_000,
    maxTokens: 2200,
    system: SYSTEM,
    user: JSON.stringify(data),
  });
  const late: { seq: number; line: Line }[] = [];
  for (const l of Array.isArray(out?.lines) ? out.lines : []) {
    const b = over[l?.i];
    if (!b) continue;
    if (!lineIsSafe(l.en, b, false) || !lineIsSafe(l.hi, b, true)) {
      commentaryStats.thrownAway++;
      continue;
    }
    // A Hinglish line that fails the same checks is dropped, and the ready-made one stays.
    const hg = lineIsSafe(l.hg, b, false) && !hasHinglishNumber(l.hg) ? fill(l.hg, b) : b.line.hg;
    b.line = { en: fill(l.en, b), hi: fill(l.hi, b, true), hg, by: 'ai' };
    commentaryStats.ai++;
    if (isSent(b.seq)) late.push({ seq: b.seq, line: b.line }); // the ball already went out, so send the line after it
  }
  if (!late.length) return;
  await balls.bulkWrite(
    late.map((l) => ({
      updateOne: { filter: { matchId: over[0].matchId, seq: l.seq }, update: { $set: { line: l.line } } },
    })),
  );
  tell(over[0].matchId, { type: 'commentary', lines: late });
}
