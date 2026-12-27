import { randomBytes } from 'node:crypto';
import type { RequestHandler } from 'express';
import { redis } from './bus.ts';
import { HttpError } from './http.ts';

const memory = new Map<string, number[]>();
setInterval(() => {
  const old = Date.now() - 15 * 60_000;
  for (const [k, v] of memory) if (v.at(-1)! < old) memory.delete(k);
}, 60_000).unref();

/** Sliding window: true when this is allowed. Uses Redis when it is on, so all servers share one count. */
export async function allow(key: string, max: number, ms: number): Promise<boolean> {
  const now = Date.now();
  if (redis?.status === 'ready') {
    try {
      const k = `rl:${key}`,
        id = `${now}-${randomBytes(4).toString('hex')}`;
      const res = await redis
        .multi()
        .zremrangebyscore(k, 0, now - ms)
        .zadd(k, now, id)
        .zcard(k)
        .pexpire(k, ms)
        .exec();
      if ((res![2][1] as number) <= max) return true;
      await redis.zrem(k, id); // a refused try does not make the wait longer
      return false;
    } catch {
      /* fall back to memory */
    }
  }
  const times = (memory.get(key) ?? []).filter((t) => t > now - ms);
  const ok = times.length < max;
  if (ok) times.push(now);
  if (times.length) memory.set(key, times);
  return ok;
}
/** Limits one address, for example sign-ups or questions to the AI. */
export const limitIp =
  (name: string, max: number, ms: number): RequestHandler =>
  async (req, _res, next) => {
    if (await allow(`${name}:${req.ip}`, max, ms)) return next();
    next(new HttpError(429, 'Too many requests. Please wait a little and try again.', 'RATE_LIMIT'));
  };
