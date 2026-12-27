// Wicket alerts, sent to the phone even when the site is closed.
import * as webpush from 'web-push';
import { z } from 'zod';
import { config } from './config.ts';
import { decrypt, encrypt, lookup } from './crypto.ts';
import { meta, pushes, type UserDoc } from './db.ts';
import { HttpError, parse } from './http.ts';
import { howShort } from './pushText.ts';
import type { Ball } from '../../shared/types.ts';

let publicKey = '';
export async function startPush() {
  let k = (await meta.findOne({ _id: 'vapid' })) as { pub: string; privEnc: string } | null;
  if (!k) {
    const made = webpush.generateVAPIDKeys();
    await meta.updateOne(
      { _id: 'vapid' },
      { $setOnInsert: { pub: made.publicKey, privEnc: encrypt(made.privateKey) } },
      { upsert: true },
    );
    k = (await meta.findOne({ _id: 'vapid' })) as unknown as { pub: string; privEnc: string };
  }
  webpush.setVapidDetails(`mailto:${config.contactEmail}`, k.pub, decrypt(k.privEnc));
  publicKey = k.pub;
}
export const pushKey = () => publicKey;

// We only send to real push services. Without this check, someone could make our server call any address.
const HOSTS = /(^|\.)(googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com|push\.apple\.com)$/;
const sub = z.object({
  matchId: z.string().max(40),
  subscription: z.object({
    endpoint: z.url().max(1000),
    keys: z.object({ p256dh: z.string().max(200), auth: z.string().max(60) }),
  }),
});
export async function subscribe(u: UserDoc, data: unknown) {
  const { matchId, subscription: s } = parse(sub, data);
  const url = new URL(s.endpoint);
  if (url.protocol !== 'https:' || !HOSTS.test(url.hostname))
    throw new HttpError(400, 'This browser push service is not supported.', 'BAD_PUSH');
  await pushes.updateOne(
    { endpointHash: lookup(s.endpoint), matchId },
    { $set: { userId: u._id, subEnc: encrypt(JSON.stringify(s)), at: new Date() } },
    { upsert: true },
  );
}
export async function unsubscribe(u: UserDoc, data: unknown) {
  const { endpoint } = parse(z.object({ endpoint: z.string().max(1000) }), data);
  await pushes.deleteMany({ endpointHash: lookup(endpoint), userId: u._id });
}
export const pushWicket = (b: Ball) => pushAlert(b.matchId, howShort(b), 'wicket');
/** Sends one alert to every fan who turned on alerts for this match. kind keeps one alert of each kind on screen. */
export async function pushAlert(matchId: string, msg: { title: string; body: string }, kind: string) {
  const text = JSON.stringify({ ...msg, tag: `${kind}-${matchId}`, url: `/match/${matchId}` });
  const list = await pushes.find({ matchId }).limit(5000).toArray();
  for (let i = 0; i < list.length; i += 50)
    await Promise.all(
      list.slice(i, i + 50).map(async (p) => {
        try {
          await webpush.sendNotification(JSON.parse(decrypt(p.subEnc)), text, {
            TTL: 60,
            urgency: 'high',
            timeout: 8000,
          });
        } catch (e) {
          const code = (e as { statusCode?: number }).statusCode;
          if (code === 404 || code === 410) await pushes.deleteOne({ _id: p._id }); // the fan turned alerts off in the browser
        }
      }),
    );
}
