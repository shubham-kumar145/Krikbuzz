// npm run load -- https://your-site.com 50 30     (link, number of fans, seconds)
// Every fan must get every ball within 1 second, and reconnecting fans must miss nothing.
import WebSocket from 'ws';
const [url = 'http://localhost:4000', fansArg = '50', secArg = '30'] = process.argv.slice(2);
const FANS = Number(fansArg), SECONDS = Number(secArg), ws = `${url.replace(/\/$/, '').replace(/^http/, 'ws')}/ws?matchId=demo`;
interface Fan { got: Map<number, number>; order: number[]; sock?: WebSocket; repeats: number }
const fans: Fan[] = Array.from({ length: FANS }, () => ({ got: new Map(), order: [], repeats: 0 }));
const made = new Map<number, number>();
let clock = 0;                                            // our clock minus the server clock, in ms
const open = (f: Fan, since?: number) => new Promise<void>((ok, bad) => {
  const s = new WebSocket(ws + (since === undefined ? '' : `&since=${since}`)); f.sock = s;
  s.on('open', () => ok()); s.on('error', bad);
  s.on('message', (raw) => {
    const m = JSON.parse(String(raw));
    if (m.type !== 'ball') return;
    if (f.got.has(m.seq)) f.repeats++;
    f.got.set(m.seq, Date.now()); f.order.push(m.seq); made.set(m.seq, m.at);
  });
});
// Compare clocks first, so the delay is right even when the server is in another country.
await new Promise<void>((ok) => {
  const s = new WebSocket(ws); let best = Infinity, n = 0;
  s.on('open', () => { const t = setInterval(() => { s.send(JSON.stringify({ type: 'ping', t: Date.now() })); if (++n > 8) { clearInterval(t); setTimeout(() => { s.close(); ok(); }, 700); } }, 100); });
  s.on('message', (r) => { const m = JSON.parse(String(r)); if (m.type !== 'pong') return; const now = Date.now(), trip = now - m.t; if (trip < best) { best = trip; clock = now - trip / 2 - m.now; } });
});
for (let i = 0; i < FANS; i += 100) await Promise.all(fans.slice(i, i + 100).map((f) => open(f)));
await new Promise((r) => setTimeout(r, 1000));
const from = Date.now();
console.log(`${FANS} fans connected to ${url}. Watching for ${SECONDS} seconds...`);
const away = fans.slice(0, Math.max(1, Math.floor(FANS / 10)));
setTimeout(() => away.forEach((f) => f.sock!.close()), SECONDS * 300);
setTimeout(() => away.forEach((f) => open(f, f.order.at(-1)).catch(() => {})), SECONDS * 300 + 7000);
await new Promise((r) => setTimeout(r, SECONDS * 1000));
const end = Date.now();
const seqs = [...made].filter(([, at]) => at + clock > from && at + clock < end - 1500).map(([s]) => s).sort((a, b) => a - b);
let missing = 0, late = 0, wrongOrder = 0, repeats = 0; const delays: number[] = [];
for (const f of fans) {
  repeats += f.repeats; f.order.forEach((s, i) => { if (i && s !== f.order[i - 1] + 1) wrongOrder++; });
  for (const s of seqs) { const t = f.got.get(s); if (!t) { missing++; continue; } if (away.includes(f)) continue; const d = t - clock - made.get(s)!; delays.push(d); if (d > 1000) late++; }
}
delays.sort((a, b) => a - b); const at = (p: number) => Math.round(delays[Math.floor((delays.length - 1) * p)] ?? 0);
console.table({ balls: seqs.length, fans: FANS, 'fans who left and came back': away.length, 'missing balls': missing, 'over 1 second': late, 'wrong order': wrongOrder, repeats, 'typical delay (ms)': at(0.5), '99% under (ms)': at(0.99), 'slowest (ms)': at(1) });
const pass = seqs.length > 3 && !missing && !late && !wrongOrder && !repeats;
console.log(pass ? 'PASS' : 'FAIL'); process.exit(pass ? 0 : 1);
