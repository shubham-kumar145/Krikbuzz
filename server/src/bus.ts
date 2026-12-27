// Carries messages between servers. With Redis, a ball made on server A also reaches fans on server B.
import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import { config } from './config.ts';
import type { Ball } from '../../shared/types.ts';

export type Command = {
  matchId: string;
  action: 'ball' | 'start' | 'pause' | 'speed' | 'force';
  value?: string | number;
};
export interface BusEvents {
  ball: Ball;
  event: { matchId: string; msg: { type: string; [k: string]: unknown } }; // chat, commentary, leaderboard...
  command: Command;
  crowd: { from: string; rooms: Record<string, { fans: number; cheers: number; reacts?: number[] }> };
}
const local = new EventEmitter().setMaxListeners(50);
const CHANNEL = 'krikbuzz';
let pub: Redis | null = null,
  sub: Redis | null = null;
export let redis: Redis | null = null;

export async function startBus() {
  if (!config.redisUrl) return;
  const make = () =>
    new Redis(config.redisUrl, {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      retryStrategy: (n) => Math.min(n * 200, 3000),
      lazyConnect: true,
    });
  pub = make();
  sub = make();
  redis = pub;
  for (const r of [pub, sub]) r.on('error', (e) => console.error('[redis]', e.message));
  // Subscribe again after every reconnect.
  sub.on('ready', () => {
    sub!.subscribe(CHANNEL).catch(() => {});
  });
  sub.on('message', (_c, raw) => {
    const { k, v } = JSON.parse(raw);
    local.emit(k, v);
  });
  await Promise.all([pub.connect(), sub.connect()]).catch((e) =>
    console.error('[redis] starting without it:', e.message),
  );
}
export function publish<K extends keyof BusEvents>(k: K, v: BusEvents[K]) {
  // If Redis is down, fans on this server still get everything.
  if (pub?.status === 'ready' && sub?.status === 'ready')
    pub.publish(CHANNEL, JSON.stringify({ k, v })).catch(() => local.emit(k, v));
  else local.emit(k, v);
}
export const listen = <K extends keyof BusEvents>(k: K, f: (v: BusEvents[K]) => void) => {
  local.on(k, f);
};
export const tell = (matchId: string, msg: BusEvents['event']['msg']) => publish('event', { matchId, msg });
export const busMode = () =>
  !config.redisUrl ? 'single server' : pub?.status === 'ready' ? 'redis' : 'redis down, using single-server mode';
export const stopBus = () => {
  pub?.disconnect();
  sub?.disconnect();
};
