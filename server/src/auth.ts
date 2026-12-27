import type { Request, RequestHandler } from 'express';
import jwt from 'jsonwebtoken';
import { ObjectId } from 'mongodb';
import { z } from 'zod';
import { config } from './config.ts';
import { checkPassword, decrypt, encrypt, hashPassword, lookup } from './crypto.ts';
import { chat, isDuplicate, leagues, predictions, pushes, users, type UserDoc } from './db.ts';
import { HttpError, parse } from './http.ts';
import { allow } from './limits.ts';

const email = z.string().trim().toLowerCase().max(254).pipe(z.email('Enter a valid email address'));
export const signupBody = z.object({
  email,
  password: z.string().min(8, 'Use at least 8 characters').max(128),
  name: z
    .string()
    .trim()
    .min(2, 'Use at least 2 characters')
    .max(40)
    .regex(/^[^<>{}]*$/, 'These characters are not allowed: < > { }'),
  acceptTerms: z.boolean().optional(),
});
const loginBody = z.object({ email, password: z.string().min(1).max(128) });

export const publicUser = (u: UserDoc) => ({
  id: u._id.toHexString(),
  name: u.name,
  email: decrypt(u.emailEnc),
  role: u.role,
  google: !!u.google,
  hasPassword: !!u.passHash,
  since: u.createdAt.getTime(),
});
const tokenFor = (u: UserDoc) =>
  jwt.sign({ v: u.tokenVersion }, config.jwtSecret, {
    subject: u._id.toHexString(),
    expiresIn: '7d',
    algorithm: 'HS256',
  });

async function create(body: z.infer<typeof signupBody>, role: UserDoc['role']) {
  const u: UserDoc = {
    _id: new ObjectId(),
    emailHash: lookup(body.email),
    emailEnc: encrypt(body.email),
    name: body.name,
    passHash: await hashPassword(body.password),
    role,
    tokenVersion: 1,
    createdAt: new Date(),
    termsAt: body.acceptTerms ? new Date() : null,
  };
  await users.insertOne(u);
  return u;
}
export async function signup(data: unknown) {
  const body = parse(signupBody, data); // any "role" sent by the user is ignored
  try {
    const u = await create(body, 'fan');
    return { token: tokenFor(u), user: publicUser(u) };
  } catch (e) {
    if (isDuplicate(e)) throw new HttpError(409, 'This email already has an account. Log in instead.', 'EMAIL_TAKEN');
    throw e;
  }
}
let decoy: Promise<string> | null = null;
export async function login(data: unknown, ip = '') {
  const body = parse(loginBody, data);
  const id = lookup(body.email);
  const u = await users.findOne({ emailHash: id });
  // Check a password even when the user does not exist, so timing doesn't reveal which emails are registered.
  const ok = await checkPassword(body.password, u?.passHash || (await (decoy ??= hashPassword('not a real password'))));
  if (u && u.passHash && ok) return { token: tokenFor(u), user: publicUser(u) };
  if (u && !u.passHash) throw new HttpError(401, 'This account uses Google. Use "Continue with Google".', 'USE_GOOGLE');
  if (!(await allow(`login:${id}:${ip}`, 10, 15 * 60_000)))
    throw new HttpError(429, 'Too many wrong tries. Wait 15 minutes and try again.', 'RATE_LIMIT');
  throw new HttpError(401, 'Email or password is wrong.', 'BAD_LOGIN');
}

// The role always comes from the database, never from the token or the browser.
const cache = new Map<string, { u: UserDoc | null; until: number }>();
export const forgetUser = (id: string) => cache.delete(id);
async function userFrom(req: Request): Promise<UserDoc | null> {
  const raw = req.headers.authorization?.match(/^Bearer (.+)$/i)?.[1];
  if (!raw) return null;
  try {
    const t = jwt.verify(raw, config.jwtSecret, { algorithms: ['HS256'] }) as jwt.JwtPayload;
    let hit = cache.get(t.sub!);
    if (!hit || hit.until < Date.now()) {
      if (cache.size > 5000) cache.clear();
      hit = { u: await users.findOne({ _id: new ObjectId(t.sub) }), until: Date.now() + 10_000 };
      cache.set(t.sub!, hit);
    }
    return hit.u && hit.u.tokenVersion === t.v ? hit.u : null;
  } catch {
    return null;
  }
}
declare global {
  namespace Express {
    interface Request {
      user?: UserDoc;
    }
  }
}
export const maybeUser: RequestHandler = async (req, _res, next) => {
  req.user = (await userFrom(req)) ?? undefined;
  next();
};
export const needUser: RequestHandler = async (req, _res, next) => {
  const u = await userFrom(req);
  if (!u) return next(new HttpError(401, 'Please log in first.', 'LOGIN_NEEDED'));
  req.user = u;
  next();
};
export const needAdmin: RequestHandler = async (req, _res, next) => {
  const u = await userFrom(req);
  if (!u) return next(new HttpError(401, 'Please log in first.', 'LOGIN_NEEDED'));
  if (u.role !== 'admin') return next(new HttpError(403, 'Only an admin can do this.', 'ADMIN_ONLY'));
  req.user = u;
  next();
};

/** Makes the admin from .env. Changing ADMIN_PASSWORD and restarting also changes it here. */
export async function ensureAdmin() {
  const { adminEmail, adminPassword } = config;
  if (!adminEmail || !adminPassword)
    return console.log('[admin] ADMIN_EMAIL or ADMIN_PASSWORD is empty, so no admin was made.');
  if (adminPassword.length < 8) throw new Error('ADMIN_PASSWORD must have at least 8 characters.');
  const u = await users.findOne({ emailHash: lookup(adminEmail) });
  if (!u) {
    await create({ email: adminEmail, password: adminPassword, name: 'Match Admin' }, 'admin').catch((e) => {
      if (!isDuplicate(e)) throw e;
    });
    return;
  }
  if (u.role !== 'admin' || !(await checkPassword(adminPassword, u.passHash)))
    await users.updateOne(
      { _id: u._id },
      { $set: { role: 'admin', passHash: await hashPassword(adminPassword) }, $inc: { tokenVersion: 1 } },
    );
}

// ---- The user's own data ----
export async function logoutEverywhere(u: UserDoc) {
  await users.updateOne({ _id: u._id }, { $inc: { tokenVersion: 1 } });
  forgetUser(u._id.toHexString());
}
export async function exportData(u: UserDoc) {
  const mine = { userId: u._id };
  const [p, c, l, n] = await Promise.all([
    predictions.find(mine, { projection: { _id: 0, userId: 0 } }).toArray(),
    chat.find(mine, { projection: { _id: 0, userId: 0 } }).toArray(),
    leagues.find({ members: u._id }, { projection: { _id: 0, code: 1, name: 1 } }).toArray(),
    pushes.countDocuments(mine),
  ]);
  return {
    account: { ...publicUser(u), createdAt: u.createdAt, acceptedTermsAt: u.termsAt },
    predictions: p,
    chat: c,
    leagues: l,
    wicketAlertDevices: n,
  };
}
export async function deleteAccount(u: UserDoc, password: unknown) {
  if (u.role === 'admin')
    throw new HttpError(400, 'The admin account is set in the server settings and cannot be deleted here.', 'ADMIN');
  // Google-only accounts have no password, so they confirm by typing DELETE.
  if (!u.passHash) {
    if (password !== 'DELETE') throw new HttpError(400, 'Type DELETE to confirm.', 'CONFIRM');
  } else if (typeof password !== 'string' || !(await checkPassword(password, u.passHash)))
    throw new HttpError(401, 'The password is wrong.', 'BAD_LOGIN');
  const mine = { userId: u._id };
  await Promise.all([
    predictions.deleteMany(mine),
    chat.deleteMany(mine),
    pushes.deleteMany(mine),
    leagues.deleteMany({ ownerId: u._id }),
  ]);
  await leagues.updateMany({ members: u._id }, { $pull: { members: u._id } });
  await users.deleteOne({ _id: u._id });
  forgetUser(u._id.toHexString());
}

// ---- Continue with Google ----
// The browser gets a signed ID token from Google. We ask Google to check it, then make sure it was made for this site.
const googleBody = z.object({ credential: z.string().min(20).max(4096) });
interface GoogleInfo {
  aud: string;
  iss: string;
  email: string;
  email_verified: string | boolean;
  name?: string;
  exp: string;
}
export async function google(data: unknown) {
  if (!config.googleClientId) throw new HttpError(404, 'Google sign-in is not set up on this server.', 'NO_GOOGLE');
  const { credential } = parse(googleBody, data);
  const r = await fetch(`https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(credential)}`, {
    signal: AbortSignal.timeout(8000),
  }).catch(() => null);
  if (!r?.ok) throw new HttpError(401, 'Google could not confirm this sign-in. Try again.', 'BAD_GOOGLE');
  const g = (await r.json()) as GoogleInfo;
  const fresh = Number(g.exp) * 1000 > Date.now(),
    verified = g.email_verified === true || g.email_verified === 'true';
  if (
    g.aud !== config.googleClientId ||
    !['accounts.google.com', 'https://accounts.google.com'].includes(g.iss) ||
    !fresh ||
    !verified
  )
    throw new HttpError(401, 'Google could not confirm this sign-in. Try again.', 'BAD_GOOGLE');
  const mail = parse(email, g.email),
    hash = lookup(mail);
  let u = await users.findOne({ emailHash: hash });
  if (u) {
    if (!u.google) await users.updateOne({ _id: u._id }, { $set: { google: true } });
  } else {
    const name = (g.name ?? mail.split('@')[0])
      .replace(/[<>{}]/g, '')
      .trim()
      .slice(0, 40)
      .padEnd(2, '_');
    u = {
      _id: new ObjectId(),
      emailHash: hash,
      emailEnc: encrypt(mail),
      name,
      passHash: '',
      role: 'fan',
      tokenVersion: 1,
      createdAt: new Date(),
      termsAt: new Date(),
      google: true,
    };
    try {
      await users.insertOne(u);
    } catch (e) {
      if (!isDuplicate(e)) throw e;
      u = (await users.findOne({ emailHash: hash }))!;
    }
  }
  return { token: tokenFor(u), user: publicUser(u) };
}

// ---- Profile ----
const nameBody = signupBody.pick({ name: true });
export async function rename(u: UserDoc, data: unknown) {
  const { name } = parse(nameBody, data);
  await users.updateOne({ _id: u._id }, { $set: { name } });
  await predictions.updateMany({ userId: u._id }, { $set: { name } }); // the leaderboard shows the new name
  forgetUser(u._id.toHexString());
  return publicUser({ ...u, name });
}
/** Numbers for the profile page: prediction record, best streak, rank among all fans, and leagues. */
export async function myStats(u: UserDoc) {
  const done = await predictions
    .find(
      { userId: u._id, points: { $ne: null } },
      { projection: { _id: 0, points: 1, streak: 1, at: 1, matchId: 1, innings: 1, over: 1, bucket: 1, runs: 1 } },
    )
    .sort({ at: -1 })
    .toArray();
  const points = done.reduce((s, p) => s + (p.points ?? 0), 0);
  const ahead = points
    ? ((
        await predictions
          .aggregate<{ n: number }>([
            { $match: { points: { $ne: null } } },
            { $group: { _id: '$userId', p: { $sum: '$points' } } },
            { $match: { p: { $gt: points } } },
            { $count: 'n' },
          ])
          .toArray()
      )[0]?.n ?? 0)
    : null;
  return {
    played: done.length,
    right: done.filter((p) => p.points === 10).length,
    close: done.filter((p) => p.points === 3).length,
    points,
    bestStreak: Math.max(0, ...done.map((p) => p.streak ?? 0)),
    rank: ahead === null ? null : ahead + 1,
    leagues: await leagues.countDocuments({ members: u._id }),
    recent: done.slice(0, 8).map((p) => ({
      matchId: p.matchId,
      innings: p.innings,
      over: p.over,
      bucket: p.bucket,
      runs: p.runs,
      points: p.points,
      at: p.at.getTime(),
    })),
  };
}
