import { randomBytes } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const env = process.env;
export const PROD = env.NODE_ENV === 'production';
export const ROOT = fileURLToPath(new URL('../../', import.meta.url));

/** In production every secret must be set. On your own computer we make one and keep it in a git-ignored file. */
function secret(name: string): string {
  const v = env[name];
  if (v && v.length >= 24) return v;
  if (PROD) throw new Error(`${name} is missing or shorter than 24 characters. Set it before starting the server.`);
  const file = ROOT + '.dev-secrets.json';
  const saved = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
  if (!saved[name]) {
    saved[name] = randomBytes(32).toString('hex');
    writeFileSync(file, JSON.stringify(saved), { mode: 0o600 });
  }
  return saved[name];
}
const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d);

const llm = (p: string, base: string, model: string, perMinute: number, perDay: number) => ({
  key: env[`${p}_API_KEY`] ?? '',
  base: (env[`${p}_BASE_URL`] || base).replace(/\/$/, ''),
  model: env[`${p}_MODEL`] || model,
  perMinute: num(env[`${p}_PER_MINUTE`], perMinute),
  perDay: num(env[`${p}_PER_DAY`], perDay),
});

export const config = {
  port: num(env.PORT, 4000),
  mongoUrl: env.MONGO_URL || 'mongodb://127.0.0.1:27017',
  mongoDb: env.MONGO_DB || 'krikbuzz',
  redisUrl: env.REDIS_URL || '',
  jwtSecret: secret('JWT_SECRET'),
  dataKey: secret('DATA_KEY'),
  adminEmail: (env.ADMIN_EMAIL ?? '').trim().toLowerCase(),
  adminPassword: env.ADMIN_PASSWORD ?? '',
  contactEmail: env.CONTACT_EMAIL || 'support@example.com',
  googleClientId: (env.GOOGLE_CLIENT_ID ?? '').trim(), // turns on "Continue with Google"
  ballMs: Math.min(3000, Math.max(300, num(env.BALL_MS, 2600))),
  instance: `${env.RENDER_INSTANCE_ID ?? env.HOSTNAME ?? 'local'}-${randomBytes(3).toString('hex')}`,
  llms: [
    llm('LLM', 'https://generativelanguage.googleapis.com/v1beta/openai', 'gemini-3.5-flash-lite', 12, 480),
    llm('LLM2', 'https://api.groq.com/openai/v1', 'openai/gpt-oss-20b', 9, 900),
  ].filter((x) => x.key),
};
