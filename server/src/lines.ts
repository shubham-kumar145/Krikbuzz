// Ready-made commentary lines. A ball always goes out with one of these, so the live feed never waits for AI.
import { choose, type Rng } from '../../shared/rng.ts';
import { lastName } from '../../shared/teams.ts';
import type { Ball, Line } from '../../shared/types.ts';

type Pair = [en: string, hi: string, hg: string]; // English, Hindi, Hinglish
// Every line is short (3 to 6 words), so it is read out before the next ball.
const L: Record<string, Pair[]> = {
  dot: [
    ['{bowler} to {striker}, no run.', '{bowler} की गेंद, कोई रन नहीं।', '{bowler} to {striker}, koi run nahi.'],
    ['Straight to the fielder.', 'सीधे फील्डर के पास।', 'Seedha fielder ke paas.'],
    ['Tight from {bowler}. Dot ball.', '{bowler} की कसी गेंद, डॉट।', '{bowler} ki tight ball, dot.'],
    ['Solid defence by {striker}.', '{striker} का मज़बूत डिफेंस।', '{striker} ka solid defence.'],
    ['Beaten! Past the edge.', 'छका दिया! किनारे से बची।', 'Beaten! Edge se bach gaye.'],
    ['{striker} leaves it alone.', '{striker} ने गेंद छोड़ दी।', '{striker} ne ball chhod di.'],
    ['Pressure building on {striker}.', '{striker} पर दबाव बढ़ा।', '{striker} pe pressure badha.'],
  ],
  one: [
    ['{striker} takes a single.', '{striker} ने एक रन लिया।', '{striker} ne ek run liya.'],
    ['Pushed to {region}, one run.', '{region} की ओर, एक रन।', '{region} ki taraf, ek run.'],
    ['Quick single by {striker}!', '{striker} का तेज़ सिंगल!', '{striker} ka quick single!'],
    ['Nudged away. Strike rotated.', 'हल्का धक्का, स्ट्राइक बदली।', 'Halka push, strike badli.'],
    ['Into the gap for one.', 'गैप में, एक रन।', 'Gap mein, ek run.'],
    ['{striker} works it to {region}.', '{striker} ने {region} पर खेला।', '{striker} ne {region} pe khela.'],
  ],
  two: [
    ['Two runs to {striker}.', '{striker} को दो रन।', '{striker} ko do run.'],
    ['Good running! Two more.', 'अच्छी दौड़! दो रन।', 'Badhiya running! Do run.'],
    ['Into the deep, two taken.', 'डीप में, दो रन।', 'Deep mein, do run.'],
    ['{striker} pushes hard for two.', '{striker} ने दो रन दौड़े।', '{striker} ne do run daude.'],
    ['Gap at {region}. Two runs.', '{region} पर गैप, दो रन।', '{region} pe gap, do run.'],
  ],
  three: [
    ['Three runs to {striker}!', '{striker} को तीन रन!', '{striker} ko teen run!'],
    ['Stopped short of the rope. Three.', 'रस्सी से पहले रुकी, तीन रन।', 'Rope se pehle ruki, teen run.'],
    ['Long chase, they run three.', 'लंबा पीछा, तीन रन।', 'Lamba chase, teen run.'],
  ],
  four: [
    ['FOUR! Lovely {shot} by {striker}.', 'चौका! {striker} का शानदार शॉट।', 'FOUR! {striker} ka lovely {shot}.'],
    ['FOUR! Races to the rope.', 'चौका! गेंद सीमा पार।', 'FOUR! Ball rope ke paar.'],
    ['FOUR! Perfect timing, {striker}.', 'चौका! {striker} की परफेक्ट टाइमिंग।', 'FOUR! {striker} ki perfect timing.'],
    ['FOUR! {bowler} punished.', 'चौका! {bowler} की पिटाई।', 'FOUR! {bowler} ki pitai.'],
    ['FOUR! Through {region}.', 'चौका! {region} से होकर।', 'FOUR! {region} se nikla.'],
    ['FOUR! {striker} in full flow.', 'चौका! {striker} पूरी लय में।', 'FOUR! {striker} full flow mein.'],
  ],
  six: [
    ['SIX! Into the crowd!', 'छक्का! दर्शकों के बीच!', 'SIX! Crowd mein gayi!'],
    ['SIX! Huge hit by {striker}!', 'छक्का! {striker} का बड़ा शॉट!', 'SIX! {striker} ka bada shot!'],
    ['SIX! Out of the ground!', 'छक्का! मैदान के बाहर!', 'SIX! Ground ke bahar!'],
    ['SIX! Clean strike, {striker}!', 'छक्का! {striker} का साफ़ शॉट!', 'SIX! Ekdum clean, {striker}!'],
    ['SIX! {bowler} can only watch.', 'छक्का! {bowler} बस देखते रहे।', 'SIX! {bowler} bas dekhte rahe.'],
    ['SIX! Over {region}!', 'छक्का! {region} के ऊपर से!', 'SIX! {region} ke upar se!'],
  ],
  bowled: [
    ['OUT! Bowled him!', 'आउट! बोल्ड!', 'OUT! Bowled!'],
    ['OUT! {bowler} hits the stumps!', 'आउट! {bowler} ने स्टंप उड़ाए!', 'OUT! {bowler} ne stumps uda diye!'],
    ['OUT! Through the gate!', 'आउट! बल्ले-पैड के बीच से!', 'OUT! Bat-pad ke beech se!'],
  ],
  caught: [
    ['OUT! Caught by {fielder}!', 'आउट! {fielder} ने कैच लिया!', 'OUT! {fielder} ka catch!'],
    ['OUT! Straight to {fielder}.', 'आउट! सीधे {fielder} के हाथ।', 'OUT! Seedha {fielder} ke haath.'],
    ['OUT! Safe hands, {fielder}.', 'आउट! {fielder} के सुरक्षित हाथ।', 'OUT! {fielder} ke safe haath.'],
  ],
  lbw: [
    ['OUT! LBW, plumb!', 'आउट! एलबीडब्ल्यू, साफ़!', 'OUT! LBW, plumb!'],
    ['OUT! Trapped in front!', 'आउट! पैड पर फँसे!', 'OUT! Pad pe phans gaye!'],
  ],
  runout: [
    ['OUT! Run out by {fielder}!', 'आउट! {fielder} ने रन आउट किया!', 'OUT! {fielder} ka run out!'],
    ['OUT! Mix-up, {striker} run out.', 'आउट! गड़बड़ी, {striker} रन आउट।', 'OUT! Confusion, {striker} run out.'],
  ],
  stumped: [
    ['OUT! Stumped by {fielder}!', 'आउट! {fielder} ने स्टंप किया!', 'OUT! {fielder} ne stump kiya!'],
    ['OUT! {striker} stumped!', 'आउट! {striker} स्टंप!', 'OUT! {striker} stumped!'],
  ],
  wide: [
    ['Wide from {bowler}.', '{bowler} की वाइड।', '{bowler} ki wide.'],
    ['Too wide. Extra run.', 'बहुत बाहर, वाइड।', 'Bahut bahar, wide.'],
    ['Wide called. One extra.', 'वाइड, एक अतिरिक्त रन।', 'Wide, ek extra run.'],
  ],
  noball: [
    ['No-ball! Free hit next.', 'नो-बॉल! अगली फ्री हिट।', 'No-ball! Agli free hit.'],
    ['{bowler} oversteps. No-ball.', '{bowler} का पैर आगे, नो-बॉल।', '{bowler} ka pair aage, no-ball.'],
  ],
  bye: [
    ['Byes! Past everyone.', 'बाई! सबको छकाकर।', 'Bye! Sabko chhaka ke.'],
    ['Past the keeper. Byes.', 'कीपर के पार, बाई।', 'Keeper ke paar, bye.'],
  ],
  legbye: [
    ['Off the pads. Leg byes.', 'पैड से लगकर, लेग बाई।', 'Pad se lagi, leg bye.'],
    ['Leg byes to {striker}.', '{striker} को लेग बाई।', '{striker} ko leg bye.'],
  ],
};
const HI_REGION: Record<string, string> = {
  covers: 'कवर',
  'long-off': 'लॉन्ग ऑफ',
  midwicket: 'मिडविकेट',
  'long-on': 'लॉन्ग ऑन',
  'third man': 'थर्ड मैन',
  point: 'पॉइंट',
  'square leg': 'स्क्वायर लेग',
  'fine leg': 'फाइन लेग',
};

export const kindOf = (b: Ball) =>
  b.wicket?.kind ??
  b.extra?.kind ??
  ({ 0: 'dot', 1: 'one', 2: 'two', 3: 'three', 4: 'four', 6: 'six' } as Record<number, string>)[b.batRuns] ??
  'dot';

/** Puts real names from the ball into a line that has {places} for them. */
export function fill(text: string, b: Ball, hindi = false): string {
  const v: Record<string, string> = {
    striker: lastName(b.striker),
    bowler: lastName(b.bowler),
    nonStriker: lastName(b.nonStriker),
    fielder: b.wicket?.fielder ? lastName(b.wicket.fielder) : 'the fielder',
    region: hindi ? (HI_REGION[b.shot.region] ?? 'मैदान') : b.shot.region,
    shot: b.shot.name,
  };
  return text.replace(/\{(\w+)\}/g, (_, k) => v[k] ?? '');
}
export function codeLine(b: Ball, rng: Rng): Line {
  const [en, hi, hg] = choose(rng, L[kindOf(b)]);
  return { en: fill(en, b), hi: fill(hi, b, true), hg: fill(hg, b), by: 'code' };
}
