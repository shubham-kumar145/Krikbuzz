// Ready-made commentary lines. A ball always goes out with one of these, so the live feed never waits for AI.
import { choose, type Rng } from '../../shared/rng.ts';
import { lastName } from '../../shared/teams.ts';
import type { Ball, Line } from '../../shared/types.ts';

type Pair = [en: string, hi: string, hg: string]; // English, Hindi, Hinglish
const L: Record<string, Pair[]> = {
  dot: [
    [
      '{bowler} to {striker}, no run. Good ball.',
      '{bowler} की अच्छी गेंद, {striker} कोई रन नहीं ले पाए।',
      '{bowler} to {striker}, koi run nahi. Achhi ball.',
    ],
    [
      '{striker} finds a fielder. No run.',
      '{striker} ने गेंद सीधे फील्डर को मारी, कोई रन नहीं।',
      '{striker} ne seedha fielder ko maara. Koi run nahi.',
    ],
    ['Tight line from {bowler}, dot ball.', '{bowler} की कसी हुई गेंद, डॉट बॉल।', '{bowler} ki tight line, dot ball.'],
    [
      '{striker} defends solidly back to {bowler}.',
      '{striker} ने मज़बूती से गेंद {bowler} की ओर रोक दी।',
      '{striker} ne solid defence kiya, ball wapas {bowler} ke paas.',
    ],
    [
      'Beaten! {bowler} gets one past the edge of {striker}.',
      'छका दिया! {bowler} की गेंद {striker} के बल्ले के किनारे से निकल गई।',
      'Beaten! {bowler} ki ball {striker} ke bat ke kinare se nikal gayi.',
    ],
    [
      '{striker} leaves it alone outside off. Dot ball.',
      '{striker} ने ऑफ स्टंप के बाहर की गेंद छोड़ दी, डॉट बॉल।',
      '{striker} ne off stump ke bahar wali ball chhod di. Dot ball.',
    ],
    [
      'Pressure building. {bowler} keeps {striker} quiet.',
      'दबाव बढ़ रहा है, {bowler} ने {striker} को बांधकर रखा।',
      'Pressure badh raha hai, {bowler} ne {striker} ko baandh ke rakha.',
    ],
  ],
  one: [
    [
      '{striker} plays it towards {region} and takes a single.',
      '{striker} ने {region} की ओर खेलकर एक रन लिया।',
      '{striker} ne {region} ki taraf khela aur ek run le liya.',
    ],
    ['Easy single for {striker}.', '{striker} के लिए आसान एक रन।', '{striker} ke liye aasaan single.'],
    [
      '{striker} nudges it to {region} and rotates the strike.',
      '{striker} ने {region} की ओर हल्के से खेलकर स्ट्राइक बदली।',
      '{striker} ne {region} ki taraf halke se khel ke strike badli.',
    ],
    [
      'Quick single! {striker} drops it and runs.',
      'तेज़ एक रन! {striker} ने गेंद रोकी और भाग लिए।',
      'Quick single! {striker} ne ball roki aur bhaag liye.',
    ],
    [
      'Worked away by {striker} for one.',
      '{striker} ने गेंद को घुमाकर एक रन बनाया।',
      '{striker} ne ball ghuma ke ek run banaya.',
    ],
    [
      '{striker} pushes {bowler} into the gap for a single.',
      '{striker} ने {bowler} की गेंद गैप में धकेलकर एक रन लिया।',
      '{striker} ne {bowler} ki ball gap mein daal ke single le liya.',
    ],
  ],
  two: [
    [
      '{striker} pushes it to {region} and they run two.',
      '{striker} ने {region} की ओर खेला और दौड़कर दो रन लिए।',
      '{striker} ne {region} ki taraf push kiya, do run daud ke.',
    ],
    [
      'Good running! Two runs to {striker}.',
      'शानदार दौड़! {striker} को दो रन।',
      'Badhiya running! {striker} ko do run.',
    ],
    [
      '{striker} finds the gap at {region}, and they come back for the second.',
      '{striker} ने {region} पर गैप ढूंढा और दूसरा रन भी पूरा किया।',
      '{striker} ne {region} pe gap dhoondha aur doosra run bhi le liya.',
    ],
    [
      'Placed into the deep by {striker}. Two more.',
      '{striker} ने गेंद गहराई में भेजी, दो रन और।',
      '{striker} ne ball deep mein bheji, do run aur.',
    ],
    [
      'Hard running between the wickets. {striker} gets two.',
      'विकेटों के बीच तेज़ दौड़, {striker} को दो रन।',
      'Wickets ke beech tez running, {striker} ko do run.',
    ],
  ],
  three: [
    [
      'Placed well by {striker}, and they run three.',
      '{striker} ने जगह बनाकर खेला और तीन रन दौड़े।',
      '{striker} ne gap dhoondha, teen run daud liye.',
    ],
    [
      '{striker} drives into the deep, the fielder chases, and they run three.',
      '{striker} ने गहराई में खेला, फील्डर दौड़ा और तीन रन बन गए।',
      '{striker} ne deep mein khela, fielder bhaaga aur teen run ban gaye.',
    ],
    [
      'Stopped just short of the rope! {striker} gets three.',
      'सीमा रेखा से ठीक पहले रुकी गेंद! {striker} को तीन रन।',
      'Rope se thik pehle ruk gayi ball! {striker} ko teen run.',
    ],
  ],
  four: [
    [
      'FOUR! {striker} finds the rope with a {shot}.',
      'चौका! {striker} ने गेंद को सीमा रेखा के पार भेजा।',
      'FOUR! {striker} ka {shot}, ball seedha rope ke paar.',
    ],
    [
      'FOUR! Lovely {shot} from {striker}, no chance for the fielder.',
      'चौका! {striker} का शानदार शॉट, फील्डर देखते रह गए।',
      'FOUR! Kya shot hai {striker} ka, fielder dekhta reh gaya.',
    ],
    [
      'FOUR! {striker} pierces the gap at {region}.',
      'चौका! {striker} ने {region} पर गैप को चीर दिया।',
      'FOUR! {striker} ne {region} pe gap cheer diya.',
    ],
    [
      'FOUR! Timed to perfection by {striker}. {bowler} is not happy.',
      'चौका! {striker} की बेहतरीन टाइमिंग, {bowler} नाखुश।',
      'FOUR! Perfect timing {striker} ki, {bowler} khush nahi hain.',
    ],
    [
      'FOUR! Too full from {bowler}, and {striker} punishes it.',
      'चौका! {bowler} की गेंद ज़्यादा आगे थी, {striker} ने सज़ा दी।',
      'FOUR! {bowler} ne full daali aur {striker} ne saza de di.',
    ],
    [
      'FOUR! Races away to the {region} boundary. {striker} in full flow.',
      'चौका! गेंद तेज़ी से {region} सीमा रेखा तक पहुंची।',
      'FOUR! Ball tezi se {region} boundary tak gayi. {striker} full form mein.',
    ],
  ],
  six: [
    [
      'SIX! {striker} sends it into the crowd with a {shot}.',
      'छक्का! {striker} ने गेंद दर्शकों के बीच पहुंचा दी।',
      'SIX! {striker} ne {shot} se ball crowd mein bhej di.',
    ],
    [
      'SIX! That is huge from {striker}. {bowler} can only watch.',
      'छक्का! {striker} का लंबा शॉट, {bowler} बस देखते रह गए।',
      'SIX! Bahut lamba shot {striker} ka, {bowler} bas dekhte reh gaye.',
    ],
    [
      'SIX! Out of the ground! {striker} goes big over {region}.',
      'छक्का! मैदान के बाहर! {striker} ने {region} के ऊपर से मारा।',
      'SIX! Ground ke bahar! {striker} ne {region} ke upar se maara.',
    ],
    [
      'SIX! Clean hit from {striker}. The crowd is on its feet.',
      'छक्का! {striker} का साफ़ शॉट, दर्शक खड़े हो गए।',
      'SIX! Ekdum clean hit {striker} ka, crowd khadi ho gayi.',
    ],
    [
      'SIX! {striker} picks the length early and launches {bowler}.',
      'छक्का! {striker} ने लेंथ पहले ही पढ़ ली और {bowler} को उड़ा दिया।',
      'SIX! {striker} ne length pehle padh li aur {bowler} ko uda diya.',
    ],
    [
      'SIX! Into the second tier. What a strike by {striker}!',
      'छक्का! गेंद ऊपर वाले स्टैंड में। {striker} का क्या शॉट है!',
      'SIX! Upar wale stand mein! Kya shot hai {striker} ka!',
    ],
  ],
  bowled: [
    [
      'OUT! {bowler} hits the stumps. {striker} has to go.',
      'आउट! {bowler} ने स्टंप उड़ा दिए, {striker} को जाना होगा।',
      'OUT! {bowler} ne stumps uda diye, {striker} ko jaana padega.',
    ],
    [
      'OUT! Bowled him! {striker} misses and the bails fly.',
      'आउट! बोल्ड! {striker} चूके और गिल्लियां उड़ गईं।',
      'OUT! Bowled! {striker} chook gaye aur bails ud gayi.',
    ],
    [
      'OUT! Through the gate! {bowler} cleans up {striker}.',
      'आउट! बल्ले और पैड के बीच से! {bowler} ने {striker} को बोल्ड किया।',
      'OUT! Bat aur pad ke beech se! {bowler} ne {striker} ko bowled kar diya.',
    ],
  ],
  caught: [
    [
      'OUT! {striker} hits it in the air and {fielder} takes the catch.',
      'आउट! {striker} ने हवा में खेला और {fielder} ने कैच पकड़ लिया।',
      'OUT! {striker} ne hawa mein khela aur {fielder} ne catch pakad liya.',
    ],
    [
      'OUT! Straight to {fielder}. {striker} cannot believe it.',
      'आउट! गेंद सीधे {fielder} के हाथों में, {striker} को यकीन नहीं।',
      'OUT! Seedha {fielder} ke haath mein, {striker} ko yakeen nahi ho raha.',
    ],
    [
      'OUT! Safe hands from {fielder}. {bowler} gets the breakthrough.',
      'आउट! {fielder} का सुरक्षित कैच, {bowler} को सफलता मिली।',
      'OUT! {fielder} ka safe catch, {bowler} ko breakthrough mil gaya.',
    ],
  ],
  lbw: [
    [
      'OUT! {striker} is hit on the pads, and the umpire raises the finger.',
      'आउट! गेंद {striker} के पैड पर लगी और अंपायर ने उंगली उठा दी।',
      'OUT! Ball {striker} ke pad pe lagi, umpire ne ungli utha di.',
    ],
    [
      'OUT! Trapped in front! {bowler} has {striker} plumb.',
      'आउट! {bowler} ने {striker} को पैड पर फंसा लिया।',
      'OUT! {bowler} ne {striker} ko pad pe phansa liya, plumb!',
    ],
  ],
  runout: [
    [
      'OUT! Quick work by {fielder}, and {striker} is run out.',
      'आउट! {fielder} की फुर्ती, {striker} रन आउट।',
      'OUT! {fielder} ki phurti, {striker} run out.',
    ],
    [
      'OUT! A mix-up in the middle, and {fielder} runs out {striker}.',
      'आउट! बीच में गड़बड़ी, {fielder} ने {striker} को रन आउट किया।',
      'OUT! Beech mein confusion, {fielder} ne {striker} ko run out kar diya.',
    ],
  ],
  stumped: [
    [
      'OUT! {striker} misses, and {fielder} takes off the bails.',
      'आउट! {striker} चूके और {fielder} ने स्टंप कर दिया।',
      'OUT! {striker} chook gaye aur {fielder} ne bails gira di.',
    ],
    [
      'OUT! {striker} dances down the track and {fielder} does the rest.',
      'आउट! {striker} आगे बढ़े और {fielder} ने बाकी काम कर दिया।',
      'OUT! {striker} aage nikle aur {fielder} ne baaki kaam kar diya.',
    ],
  ],
  wide: [
    [
      'Wide from {bowler}. Extra for the batting side.',
      '{bowler} की वाइड गेंद, टीम को अतिरिक्त रन।',
      '{bowler} ki wide ball, batting team ko extra run.',
    ],
    [
      '{bowler} strays down the leg side. Wide called.',
      '{bowler} की गेंद लेग साइड से बाहर, वाइड।',
      '{bowler} ki ball leg side se bahar, wide.',
    ],
    [
      'Too wide outside off from {bowler}. The umpire signals wide.',
      '{bowler} की गेंद ऑफ साइड से बहुत बाहर, अंपायर ने वाइड दिया।',
      '{bowler} ki ball off side se bahut bahar, umpire ne wide diya.',
    ],
  ],
  noball: [
    [
      'No-ball from {bowler}. The next ball is a free hit.',
      '{bowler} की नो-बॉल, अगली गेंद फ्री हिट।',
      '{bowler} ki no-ball, agli ball free hit.',
    ],
    [
      '{bowler} oversteps! No-ball, and a free hit is coming.',
      '{bowler} का पैर लाइन से आगे, नो-बॉल और अब फ्री हिट।',
      '{bowler} ka pair line ke aage, no-ball aur ab free hit.',
    ],
  ],
  bye: [
    [
      'It beats everyone, and they take byes.',
      'गेंद सबको छकाती हुई निकली, बाई के रन।',
      'Ball sabko chhakaati hui nikal gayi, bye ke run.',
    ],
    [
      'Past the keeper! {striker} and partner sneak byes off {bowler}.',
      'गेंद कीपर के पार! {bowler} की गेंद पर बाई के रन।',
      'Keeper ke paar! {bowler} ki ball pe bye ke run.',
    ],
  ],
  legbye: [
    [
      'Off the pads of {striker}, leg byes taken.',
      '{striker} के पैड से लगकर गेंद निकली, लेग बाई के रन।',
      '{striker} ke pad se lag ke nikli, leg bye ke run.',
    ],
    [
      '{bowler} drifts onto the pads of {striker}, and they run leg byes.',
      '{bowler} की गेंद {striker} के पैड पर, लेग बाई के रन।',
      '{bowler} ki ball {striker} ke pad pe, leg bye ke run.',
    ],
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
