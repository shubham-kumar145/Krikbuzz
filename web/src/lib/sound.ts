// Match sounds, made by the browser. There are no audio files to download.
import type { Ball } from '../../../shared/types.ts';
let ctx: AudioContext | null = null,
  noise: AudioBuffer | null = null;
export function wakeSound() {
  ctx ??= new AudioContext();
  void ctx.resume();
  if (!noise) {
    noise = ctx.createBuffer(1, ctx.sampleRate * 2.5, ctx.sampleRate);
    const d = noise.getChannelData(0);
    let v = 0;
    for (let i = 0; i < d.length; i++) {
      v = v * 0.86 + (Math.random() * 2 - 1) * 0.14;
      d[i] = v * 3;
    }
  }
}
export function playSound(b: Ball) {
  if (!ctx || !noise || ctx.state !== 'running') return;
  const t = ctx.currentTime;
  if (b.batRuns || b.wicket?.kind === 'caught' || b.wicket?.kind === 'bowled') {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.type = 'triangle';
    o.frequency.setValueAtTime(b.wicket?.kind === 'bowled' ? 900 : 420, t + 0.4);
    o.frequency.exponentialRampToValueAtTime(120, t + 0.48);
    g.gain.setValueAtTime(0, t);
    g.gain.setValueAtTime(0.5, t + 0.4);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.52);
    o.connect(g).connect(ctx.destination);
    o.start(t + 0.38);
    o.stop(t + 0.6);
  }
  const loud = b.batRuns === 6 || b.wicket ? 0.5 : b.batRuns === 4 ? 0.36 : b.runs ? 0.06 : 0;
  if (!loud) return;
  const s = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.frequency.value = 850;
  f.Q.value = 0.6;
  g.gain.setValueAtTime(0.0001, t + 0.5);
  g.gain.exponentialRampToValueAtTime(loud, t + 1);
  g.gain.exponentialRampToValueAtTime(0.001, t + 2.4);
  s.connect(f).connect(g).connect(ctx.destination);
  s.start(t + 0.5);
  s.stop(t + 2.5);
}
export function speak(text: string, lang: 'en' | 'hi' | 'hg') {
  // Hinglish is in English letters, so an Indian English voice reads it best
  if (!('speechSynthesis' in window)) return;
  speechSynthesis.cancel(); // never talk about an old ball
  const u = new SpeechSynthesisUtterance(text);
  u.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
  u.rate = 1.2;
  speechSynthesis.speak(u);
}
