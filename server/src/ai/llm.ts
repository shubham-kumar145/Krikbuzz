// Talks to the AI. Works with any provider that has an OpenAI-style API (Gemini and Groq both do).
import { config } from '../config.ts';

interface Use {
  minute: number[];
  day: number[];
  restUntil: number;
  calls: number;
  errors: number;
  lastError: string;
  ms: number[];
}
const uses: Use[] = config.llms.map(() => ({
  minute: [],
  day: [],
  restUntil: 0,
  calls: 0,
  errors: 0,
  lastError: '',
  ms: [],
}));
export const hasLlm = () => config.llms.length > 0;

/** "fan" = a person is waiting (questions, chat). "feed" = commentary, which may use only part of the free quota. */
export async function askLlm<T>(o: {
  system: string;
  user: string;
  who: 'fan' | 'feed';
  timeoutMs: number;
  maxTokens?: number;
}): Promise<T | null> {
  for (const [i, p] of config.llms.entries()) {
    const u = uses[i],
      now = Date.now();
    u.minute = u.minute.filter((t) => t > now - 60_000);
    u.day = u.day.filter((t) => t > now - 86_400_000);
    const share = o.who === 'fan' ? 1 : 0.6; // always keep 40% for fans
    if (u.restUntil > now || u.minute.length >= p.perMinute * share || u.day.length >= p.perDay * share) continue;
    u.minute.push(now);
    u.day.push(now);
    u.calls++;
    try {
      const res = await fetch(`${p.base}/chat/completions`, {
        method: 'POST',
        signal: AbortSignal.timeout(o.timeoutMs),
        headers: { 'content-type': 'application/json', authorization: `Bearer ${p.key}` },
        body: JSON.stringify({
          model: p.model,
          temperature: o.who === 'feed' ? 0.9 : 0.1,
          max_tokens: o.maxTokens ?? 800,
          response_format: { type: 'json_object' },
          ...(p.model.includes('gpt-oss') ? { reasoning_effort: 'low' } : {}),
          messages: [
            { role: 'system', content: o.system },
            { role: 'user', content: o.user },
          ],
        }),
      });
      if (!res.ok) {
        if (res.status === 429 || res.status >= 500) u.restUntil = now + 30_000;
        if (res.status === 401 || res.status === 403 || res.status === 404) u.restUntil = now + 300_000;
        throw new Error(`HTTP ${res.status}`);
      }
      const data = (await res.json()) as { choices?: { message?: { content?: string } }[] };
      const text = data.choices?.[0]?.message?.content ?? '';
      const json = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1)) as T;
      u.ms.push(Date.now() - now);
      if (u.ms.length > 50) u.ms.shift();
      return json;
    } catch (e) {
      u.errors++;
      u.lastError = (e as Error).name === 'TimeoutError' ? 'took too long' : (e as Error).message.slice(0, 80);
    }
  }
  return null; // the caller always has a plan without AI
}
export const llmStatus = () =>
  config.llms.map((p, i) => ({
    model: p.model,
    calls: uses[i].calls,
    errors: uses[i].errors,
    lastError: uses[i].lastError,
    usedToday: uses[i].day.length,
    perDay: p.perDay,
    averageMs: Math.round(uses[i].ms.reduce((a, b) => a + b, 0) / (uses[i].ms.length || 1)),
  }));
