// Passwords are hashed (can't be turned back). Emails and push keys are encrypted (can be read only with DATA_KEY).
import {
  createCipheriv,
  createDecipheriv,
  createHmac,
  hkdfSync,
  randomBytes,
  scrypt,
  timingSafeEqual,
} from 'node:crypto';
import { promisify } from 'node:util';
import { config } from './config.ts';

const run = promisify<string, Buffer, number, object, Buffer>(scrypt as never);
const COST = { N: 2 ** 15, r: 8, p: 1, maxmem: 64 * 1024 * 1024 };

export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(16);
  const key = await run(password, salt, 32, COST);
  return `scrypt$${salt.toString('base64')}$${key.toString('base64')}`;
}
export async function checkPassword(password: string, saved: string): Promise<boolean> {
  const [, salt, key] = saved.split('$');
  const want = Buffer.from(key, 'base64');
  const got = await run(password, Buffer.from(salt, 'base64'), 32, COST);
  return timingSafeEqual(want, got);
}

const derive = (use: string) => Buffer.from(hkdfSync('sha256', config.dataKey, 'krikbuzz-live', use, 32));
const encKey = derive('encrypt'),
  findKey = derive('lookup');

/** AES-256-GCM. Every call uses a new random IV, so the same text never looks the same twice. */
export function encrypt(text: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', encKey, iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64');
}
export function decrypt(data: string): string {
  const b = Buffer.from(data, 'base64');
  const d = createDecipheriv('aes-256-gcm', encKey, b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
/** A keyed fingerprint, so we can find a user by email without saving the plain email. */
export const lookup = (text: string) => createHmac('sha256', findKey).update(text).digest('base64url');
