// Ready-made commentary lines. A ball always goes out with one of these, so the live feed never waits for AI.
import { choose, type Rng } from '../../shared/rng.ts';
import { lastName } from '../../shared/teams.ts';
import type { Ball, Line } from '../../shared/types.ts';

type Pair = [en: string, hi: string];
const L: Record<string, Pair[]> = {
  dot: [
    ['{bowler} to {striker}, no run. Good ball.', '{bowler} की अच्छी गेंद, {striker} कोई रन नहीं ले पाए।'],
    ['{striker} finds a fielder. No run.', '{striker} ने गेंद सीधे फील्डर को मारी, कोई रन नहीं।'],
    ['Tight line from {bowler}, dot ball.', '{bowler} की कसी हुई गेंद, डॉट बॉल।'],
  ],
  one: [
    ['{striker} plays it towards {region} and takes a single.', '{striker} ने {region} की ओर खेलकर एक रन लिया।'],
    ['Easy single for {striker}.', '{striker} के लिए आसान एक रन।'],
  ],
  two: [
    ['{striker} pushes it to {region} and they run two.', '{striker} ने {region} की ओर खेला और दौड़कर दो रन लिए।'],
    ['Good running! Two runs to {striker}.', 'शानदार दौड़! {striker} को दो रन।'],
  ],
  three: [['Placed well by {striker}, and they run three.', '{striker} ने जगह बनाकर खेला और तीन रन दौड़े।']],
  four: [
    ['FOUR! {striker} finds the rope with a {shot}.', 'चौका! {striker} ने गेंद को सीमा रेखा के पार भेजा।'],
    ['FOUR! Lovely {shot} from {striker}, no chance for the fielder.', 'चौका! {striker} का शानदार शॉट, फील्डर देखते रह गए।'],
  ],
  six: [
    ['SIX! {striker} sends it into the crowd with a {shot}.', 'छक्का! {striker} ने गेंद दर्शकों के बीच पहुंचा दी।'],
    ['SIX! That is huge from {striker}. {bowler} can only watch.', 'छक्का! {striker} का लंबा शॉट, {bowler} बस देखते रह गए।'],
  ],
  bowled: [['OUT! {bowler} hits the stumps. {striker} has to go.', 'आउट! {bowler} ने स्टंप उड़ा दिए, {striker} को जाना होगा।']],
  caught: [['OUT! {striker} hits it in the air and {fielder} takes the catch.', 'आउट! {striker} ने हवा में खेला और {fielder} ने कैच पकड़ लिया।']],
  lbw: [['OUT! {striker} is hit on the pads, and the umpire raises the finger.', 'आउट! गेंद {striker} के पैड पर लगी और अंपायर ने उंगली उठा दी।']],
  runout: [['OUT! Quick work by {fielder}, and {striker} is run out.', 'आउट! {fielder} की फुर्ती, {striker} रन आउट।']],
  stumped: [['OUT! {striker} misses, and {fielder} takes off the bails.', 'आउट! {striker} चूके और {fielder} ने स्टंप कर दिया।']],
  wide: [['Wide from {bowler}. Extra for the batting side.', '{bowler} की वाइड गेंद, टीम को अतिरिक्त रन।']],
  noball: [['No-ball from {bowler}. The next ball is a free hit.', '{bowler} की नो-बॉल, अगली गेंद फ्री हिट।']],
  bye: [['It beats everyone, and they take byes.', 'गेंद सबको छकाती हुई निकली, बाई के रन।']],
  legbye: [['Off the pads of {striker}, leg byes taken.', '{striker} के पैड से लगकर गेंद निकली, लेग बाई के रन।']],
};
const HI_REGION: Record<string, string> = { covers: 'कवर', 'long-off': 'लॉन्ग ऑफ', midwicket: 'मिडविकेट', 'long-on': 'लॉन्ग ऑन', 'third man': 'थर्ड मैन', point: 'पॉइंट', 'square leg': 'स्क्वायर लेग', 'fine leg': 'फाइन लेग' };

export const kindOf = (b: Ball) =>
  b.wicket?.kind ?? b.extra?.kind ?? ({ 0: 'dot', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 6: 'six' } as Record<number, string>)[b.batRuns] ?? 'dot';

/** Puts real names from the ball into a line that has {places} for them. */
export function fill(text: string, b: Ball, hindi = false): string {
  const v: Record<string, string> = {
    striker: lastName(b.striker), bowler: lastName(b.bowler), nonStriker: lastName(b.nonStriker),
    fielder: b.wicket?.fielder ? lastName(b.wicket.fielder) : 'the fielder',
    region: hindi ? HI_REGION[b.shot.region] ?? 'मैदान' : b.shot.region, shot: b.shot.name,
  };
  return text.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
}
export function codeLine(b: Ball, rng: Rng): Line {
  const [en, hi] = choose(rng, L[kindOf(b)]);
  return { en: fill(en, b), hi: fill(hi, b, true), by: 'code' };
}
