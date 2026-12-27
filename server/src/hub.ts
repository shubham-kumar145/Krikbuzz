// The WebSocket hub: sends every ball to every fan, and gives returning fans the balls they missed.
import type { IncomingMessage, Server } from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import { listen, publish } from './bus.ts';
import { config } from './config.ts';
import { balls, matches } from './db.ts';
import type { Ball } from '../../shared/types.ts';

interface Fan {
  ws: WebSocket;
  sent: number;
  ready: boolean;
  alive: boolean;
  cheers: number;
  reacts: number;
}
interface Saved {
  seq: number;
  text: string;
}
interface Room {
  id: string;
  fans: Set<Fan>;
  recent: Saved[];
  last: number;
  queue: Promise<void>;
  cheers: number;
  heard: number;
  reacts: number[];
  match?: string;
}
export const REACTIONS = 6; // the emoji list is on the website; the server only counts by position

const KEEP = 600; // recent balls kept in memory, so most reconnects need no database read
const rooms = new Map<string, Room>();
const loading = new Map<string, Promise<Room>>();
const PUBLIC = { projection: { _id: 0 } } as const;
export const delays: number[] = []; // ms from "ball made" to "sent to all fans here"
export const stats = { ballsSent: 0, replays: 0, gapsFixed: 0, slowClosed: 0 };

async function room(id: string): Promise<Room> {
  let p = loading.get(id);
  if (!p && rooms.has(id)) return rooms.get(id)!;
  if (!p) {
    p = (async () => {
      const r: Room = {
        id,
        fans: new Set(),
        recent: [],
        last: 0,
        queue: Promise.resolve(),
        cheers: 0,
        heard: Date.now(),
        reacts: Array(REACTIONS).fill(0),
      };
      rooms.set(id, r); // put it in the map first, so balls that arrive while loading are queued
      r.queue = (async () => {
        const list = await balls.find({ matchId: id }, PUBLIC).sort({ seq: -1 }).limit(KEEP).toArray();
        r.recent = list.reverse().map((b) => ({ seq: b.seq, text: JSON.stringify(b) }));
        r.last = r.recent.at(-1)?.seq ?? 0;
      })();
      try {
        await r.queue;
      } catch (e) {
        rooms.delete(id);
        throw e;
      }
      return r;
    })().finally(() => loading.delete(id));
    loading.set(id, p);
  }
  return p;
}

function send(fan: Fan, text: string) {
  if (fan.ws.readyState !== 1) return;
  // A very slow phone would fill our memory. Close it; it reconnects with its last seq and loses nothing.
  if (fan.ws.bufferedAmount > 1_000_000) {
    stats.slowClosed++;
    fan.ws.terminate();
    return;
  }
  fan.ws.send(text);
}
function deliver(r: Room, b: Ball) {
  const text = JSON.stringify(b); // made once and shared by every fan
  r.recent.push({ seq: b.seq, text });
  if (r.recent.length > KEEP) r.recent.shift();
  r.last = b.seq;
  r.heard = Date.now();
  for (const f of r.fans)
    if (f.ready && b.seq > f.sent) {
      send(f, text);
      f.sent = b.seq;
      stats.ballsSent++;
    }
}
/** Balls go out one after another. If a message was lost between servers, the gap is read from the database first. */
function onBall(b: Ball) {
  const r = rooms.get(b.matchId);
  if (!r) return;
  r.queue = r.queue
    .then(async () => {
      if (b.seq <= r.last) return;
      if (b.seq > r.last + 1) await fillGap(r, b.seq);
      if (b.seq > r.last) deliver(r, b);
      delays.push(Date.now() - b.at);
      if (delays.length > 500) delays.shift();
    })
    .catch((e) => console.error('[hub]', e.message));
}
async function fillGap(r: Room, before = Infinity) {
  const list = await balls
    .find({ matchId: r.id, seq: { $gt: r.last } }, PUBLIC)
    .sort({ seq: 1 })
    .toArray();
  for (const b of list)
    if (b.seq < before) {
      deliver(r, b);
      stats.gapsFixed++;
    }
}

async function join(ws: WebSocket, id: string, since: number | null) {
  const fan: Fan = { ws, sent: 0, ready: false, alive: true, cheers: 0, reacts: 0 };
  ws.on('pong', () => {
    fan.alive = true;
  });
  ws.on('error', () => {});
  const r = await room(id);
  r.fans.add(fan);
  ws.on('close', () => r.fans.delete(fan));
  ws.on('message', (raw) => {
    try {
      const m = JSON.parse(String(raw));
      if (m.type === 'ping') send(fan, JSON.stringify({ type: 'pong', t: m.t, now: Date.now() }));
      if (m.type === 'cheer' && fan.cheers < 8) {
        fan.cheers++;
        r.cheers++;
      }
      // Emoji reactions: at most 6 a second from one fan, so one person can't flood everyone's screen.
      if (m.type === 'react' && Number.isInteger(m.e) && m.e >= 0 && m.e < REACTIONS && fan.reacts < 6) {
        fan.reacts++;
        r.reacts[m.e]++;
      }
    } catch {
      /* ignore anything that is not our JSON */
    }
  });
  send(fan, JSON.stringify({ type: 'hello', matchId: id, lastSeq: r.last, now: Date.now() }));
  if (since === null || since >= r.last) fan.sent = r.last;
  else {
    fan.sent = since;
    stats.replays++;
    if (!r.recent.length || r.recent[0].seq > since + 1) {
      // The fan was away for a long time, so read from the database. New balls wait because ready is still false.
      const cursor = balls.find({ matchId: id, seq: { $gt: since } }, PUBLIC).sort({ seq: 1 });
      for await (const b of cursor) {
        send(fan, JSON.stringify(b));
        fan.sent = b.seq;
      }
    }
    for (const b of r.recent)
      if (b.seq > fan.sent) {
        send(fan, b.text);
        fan.sent = b.seq;
      }
  }
  fan.ready = true; // no "await" since the last send, so no ball can slip in between
  if (r.match) send(fan, r.match); // the latest match state, in case it changed (say, the result) while this fan was catching up
}

type Crowd = { fans: number; cheers: number; reacts?: number[] };
const totals = new Map<string, { rooms: Record<string, Crowd>; at: number }>();
export const fansOf = (id: string) => [...totals.values()].reduce((s, t) => s + (t.rooms[id]?.fans ?? 0), 0);
export const localFans = () => [...rooms.values()].reduce((s, r) => s + r.fans.size, 0);
export const instances = () => totals.size;

export function startHub(server: Server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 1024, perMessageDeflate: false });
  const perIp = new Map<string, number>();
  server.on('upgrade', async (req: IncomingMessage, socket, head) => {
    const refuse = (s: string) => {
      socket.write(`HTTP/1.1 ${s}\r\nConnection: close\r\n\r\n`);
      socket.destroy();
    };
    socket.on('error', () => {});
    try {
      const url = new URL(req.url ?? '', 'http://x');
      if (url.pathname !== '/ws') return refuse('404 Not Found');
      const id = url.searchParams.get('matchId') ?? '';
      const raw = url.searchParams.get('since');
      const since = raw === null || raw === '' ? null : Number(raw);
      if (since !== null && (!Number.isInteger(since) || since < 0)) return refuse('400 Bad Request');
      if (!rooms.has(id) && !(await matches.countDocuments({ _id: id }, { limit: 1 }))) return refuse('404 Not Found');
      const ip =
        String(req.headers['x-forwarded-for'] ?? '')
          .split(',')
          .at(-1)!
          .trim() ||
        req.socket.remoteAddress ||
        '';
      if ((perIp.get(ip) ?? 0) >= 2000) return refuse('429 Too Many Requests');
      wss.handleUpgrade(req, socket, head, (ws) => {
        perIp.set(ip, (perIp.get(ip) ?? 0) + 1);
        ws.on('close', () => {
          const n = perIp.get(ip)! - 1;
          if (n) perIp.set(ip, n);
          else perIp.delete(ip);
        });
        join(ws, id, since).catch((e) => {
          console.error('[hub] join', e.message);
          ws.close(1011);
        });
      });
    } catch {
      refuse('500 Internal Server Error');
    }
  });

  listen('ball', onBall);
  listen('event', ({ matchId, msg }) => {
    const r = rooms.get(matchId);
    if (!r) return;
    // Late AI commentary: keep it with the saved ball, so a replay also has the better line.
    if (msg.type === 'commentary')
      for (const l of msg.lines as { seq: number; line: Ball['line'] }[]) {
        const s = r.recent.find((x) => x.seq === l.seq);
        if (s) s.text = JSON.stringify({ ...JSON.parse(s.text), line: l.line });
      }
    const text = JSON.stringify(msg);
    if (msg.type === 'match') r.match = text;
    for (const f of r.fans) if (f.ready) send(f, text);
  });
  listen('crowd', (c) => {
    totals.set(c.from, { rooms: c.rooms, at: Date.now() });
    for (const id of Object.keys(c.rooms)) {
      const r = rooms.get(id);
      if (!r?.fans.size) continue;
      const text = JSON.stringify({
        type: 'crowd',
        fans: fansOf(id),
        cheers: c.rooms[id].cheers,
        reacts: c.rooms[id].reacts ?? [],
      });
      for (const f of r.fans) if (f.ready) send(f, text);
    }
  });

  const second = setInterval(() => {
    const out: Record<string, Crowd> = {};
    for (const r of rooms.values()) {
      out[r.id] = { fans: r.fans.size, cheers: r.cheers, ...(r.reacts.some(Boolean) ? { reacts: r.reacts } : {}) };
      r.cheers = 0;
      r.reacts = Array(REACTIONS).fill(0);
      for (const f of r.fans) {
        f.cheers = 0;
        f.reacts = 0;
      }
    }
    publish('crowd', { from: config.instance, rooms: out });
    for (const [k, t] of totals) if (Date.now() - t.at > 6000) totals.delete(k);
  }, 1000);
  // Safety net: if nothing arrives for 4 seconds (for example Redis is down), look in the database.
  const net = setInterval(() => {
    for (const r of rooms.values())
      if (r.fans.size && Date.now() - r.heard > 4000) r.queue = r.queue.then(() => fillGap(r)).catch(() => {});
  }, 1500);
  const beat = setInterval(() => {
    for (const r of rooms.values())
      for (const f of r.fans) {
        if (!f.alive) {
          f.ws.terminate();
          continue;
        }
        f.alive = false;
        f.ws.ping();
      }
  }, 25_000);
  return () => {
    clearInterval(second);
    clearInterval(net);
    clearInterval(beat);
    for (const c of wss.clients) c.close(1001);
    wss.close();
  };
}
/** After the demo removes very old balls, the hub forgets them too. */
export const dropBefore = (id: string, seq: number) => {
  const r = rooms.get(id);
  if (r) r.recent = r.recent.filter((x) => x.seq >= seq);
};
