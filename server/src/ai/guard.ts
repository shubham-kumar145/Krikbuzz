// The guard that stops AI from inventing numbers.
// AI is never allowed to write a number. It writes {places}, and our code fills them with values counted from saved balls.
import { PLAYERS } from '../../../shared/teams.ts';
import type { Ball } from '../../../shared/types.ts';

const DIGIT = /\p{N}/u; // any digit, in any script
const NUMBER_WORD =
  /\b(zero|two|three|five|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred|thousand|dozen|double|triple|twice|thrice|half-century|century|hat-?trick|percent)\b/i;
const HI_NUMBER = /(^|[\s,।!])(दो|तीन|पांच|पाँच|सात|आठ|नौ|दस|बीस|तीस|चालीस|पचास|सौ|शतक|अर्धशतक|हैट्रिक)(?=$|[\s,।!])/;
const names = new Set(PLAYERS.flatMap((p) => p.name.toLowerCase().split(' ')));

// Number words in Hinglish ("do run", "teen wicket"). "do" also means "give", but a dropped line costs nothing.
const HG_NUMBER =
  /\b(ek|do|teen|char|chaar|paanch|panch|chhe|chhah|saat|aath|nau|das|bees|tees|chalis|pachaas|pachas|sau|shatak|ardhshatak)\b/i;
export const hasHinglishNumber = (text: string) => HG_NUMBER.test(text.replace(/\{\w+\}/g, ' '));
export const hasNumber = (text: string) => DIGIT.test(text) || NUMBER_WORD.test(text) || HI_NUMBER.test(text);
// Real cricketers do not play in our made-up league, so an AI line must never mention them.
for (const w of 'kohli dhoni sharma rohit sachin tendulkar bumrah pant gill jadeja ashwin rahul pandya hardik dravid ganguly sehwag yuvraj warner smith root stokes babar gayle maxwell siraj shami'.split(
  ' ',
))
  names.add(w);
/** A known name, or any word with a capital letter in the middle of a sentence. */
const hasName = (text: string) =>
  (text.toLowerCase().match(/[a-z]+/g) ?? []).some((w) => names.has(w)) ||
  /[a-z,]\s+(?!I\b|LBW\b|DRS\b)[A-Z][a-zA-Z]+/.test(text.replace(/\b(FOUR|SIX|OUT|WIDE)\b/g, 'x'));
const without = (text: string) => text.replace(/\{\{?[^{}]*\}?\}/g, ' ');

/** Checks one AI commentary line against its ball. Returns true only when nothing in it can be wrong. */
export function lineIsSafe(text: unknown, b: Ball, hindi: boolean): text is string {
  if (typeof text !== 'string' || text.length < 8 || text.length > 80) return false;
  // Short enough to read out before the next ball (balls can come every 1.8 s).
  if (text.trim().split(/\s+/).length > 8) return false;
  const places = [...text.matchAll(/\{(\w+)\}/g)].map((m) => m[1]);
  const allowed = ['striker', 'bowler', 'region', ...(b.wicket?.fielder ? ['fielder'] : [])];
  if (!places.some((p) => p === 'striker' || p === 'bowler') || places.some((p) => !allowed.includes(p))) return false;
  const t = without(text);
  if (/[{}<>]/.test(t) || hasNumber(t) || hasName(t)) return false;
  if (hindi !== /[\u0900-\u097f]/.test(t)) return false;
  // The words must match what really happened.
  const says = (en: RegExp, hi: RegExp) => (hindi ? hi : en).test(t);
  const four = says(/\bfour\b/i, /चौका|चौके/),
    six = says(/\b(six|maximum)\b/i, /छक्का|छक्के/),
    rope = says(/\bboundary\b/i, /बाउंड्री|सीमा रेखा/);
  const out = says(/\b(out|wicket|dismissed|departs|gone|falls)\b/i, /आउट|विकेट|पवेलियन/);
  if (four !== (b.batRuns === 4) || six !== (b.batRuns === 6)) return false;
  if (rope && b.batRuns < 4) return false;
  if (out !== !!b.wicket) return false;
  if (b.wicket) {
    const how: Record<string, [RegExp, RegExp]> = {
      caught: [/\b(catch|caught|catches)\b/i, /कैच/],
      bowled: [/\b(bowled|stumps?)\b/i, /बोल्ड|स्टंप/],
      lbw: [/\b(lbw|pads?)\b/i, /पैड|एलबी/],
      runout: [/\brun out\b/i, /रन आउट/],
      stumped: [/\b(stumped|stumping)\b/i, /स्टंप/],
    };
    for (const [k, [en, hi]] of Object.entries(how))
      if (
        k !== b.wicket.kind &&
        says(en, hi) &&
        !(hindi && k === 'bowled' && b.wicket.kind === 'stumped') &&
        !(hindi && k === 'stumped' && b.wicket.kind === 'bowled')
      )
        return false;
  }
  if (
    says(/\bwide\b/i, /वाइड/) !== (b.extra?.kind === 'wide') ||
    says(/\bno-?ball\b/i, /नो-?\s?बॉल/) !== (b.extra?.kind === 'noball')
  )
    return false;
  if (says(/\b(single)\b/i, /एक रन/) && b.runs !== 1) return false;
  if (says(/\b(dot|no run)\b/i, /कोई रन नहीं|डॉट/) && b.runs !== 0) return false;
  return true;
}

/** Fills {{fact}} places in an AI answer. Returns null if the AI wrote a number itself, or used a fact that does not exist. */
export function fillFacts(
  text: unknown,
  facts: Map<string, { value: string }>,
): { text: string; used: string[] } | null {
  if (typeof text !== 'string' || !text.trim() || text.length > 700) return null;
  const used = [...text.matchAll(/\{\{\s*([^{}]+?)\s*\}\}/g)].map((m) => m[1]);
  const t = without(text);
  if (!used.length || used.some((u) => !facts.has(u)) || /[{}<>]/.test(t) || hasNumber(t) || hasName(t)) return null;
  if (/\b(one|four|six)\b/i.test(t)) return null; // "fours" and "sixes" are fine, but a lone "six" could be a made-up count
  return {
    text: text.replace(/\{\{\s*([^{}]+?)\s*\}\}/g, (_, k) => facts.get(k)!.value).trim(),
    used: [...new Set(used)],
  };
}
