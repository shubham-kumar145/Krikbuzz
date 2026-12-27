import type { ObjectId } from 'mongodb';
import { z } from 'zod';
import { tell } from './bus.ts';
import { isDuplicate, leagues, matches, predictions, type MatchDoc, type UserDoc } from './db.ts';
import { HttpError, parse } from './http.ts';
import { pointsFor, type Card } from '../../shared/scoring.ts';
import { OVERS } from '../../shared/teams.ts';
import { BUCKETS } from '../../shared/types.ts';

const body = z.object({
  innings: z.coerce.number().int().min(1).max(2),
  over: z.coerce.number().int().min(1).max(OVERS),
  bucket: z.enum(BUCKETS as [string, ...string[]], 'must be 0-5, 6-10 or 11+'),
});
/** An over is locked as soon as its first ball starts. */
const started = (m: MatchDoc, innings: number, over: number) =>
  innings < m.now.innings || (innings === m.now.innings && over <= m.now.over);
const LOCKED = () => new HttpError(409, 'This over has already started, so predictions are locked.', 'LOCKED');

export async function predict(m: MatchDoc, u: UserDoc, data: unknown) {
  const p = parse(body, data) as { innings: number; over: number; bucket: (typeof BUCKETS)[number] };
  if (m.status !== 'live') throw new HttpError(409, 'You can predict only while the match is live.', 'NOT_LIVE');
  if (started(m, p.innings, p.over)) throw LOCKED();
  const doc = {
    matchId: m.id,
    loop: m.loop,
    innings: p.innings,
    over: p.over,
    userId: u._id,
    name: u.name,
    bucket: p.bucket,
    at: new Date(),
    points: null,
    runs: null,
    streak: 0,
  };
  let id: ObjectId;
  try {
    id = (await predictions.insertOne(doc)).insertedId;
  } catch (e) {
    if (isDuplicate(e)) throw new HttpError(409, 'You have already predicted this over.', 'ALREADY_PREDICTED');
    throw e;
  }
  // Check the lock again after saving. If the over started in between, the late prediction is removed.
  const now = await matches.findOne({ _id: m.id }, { projection: { loop: 1, now: 1, status: 1 } });
  if (!now || now.loop !== m.loop || started(now as MatchDoc, p.innings, p.over)) {
    await predictions.deleteOne({ _id: id });
    throw LOCKED();
  }
  shareSoon(m.id, m.loop, p.innings, p.over);
  return { innings: p.innings, over: p.over, bucket: p.bucket, loop: m.loop };
}

export async function shares(matchId: string, loop: number, innings: number, over: number) {
  const rows = await predictions
    .aggregate<{ _id: string; n: number }>([
      { $match: { matchId, loop, innings, over } },
      { $group: { _id: '$bucket', n: { $sum: 1 } } },
    ])
    .toArray();
  return Object.fromEntries(BUCKETS.map((b) => [b, rows.find((r) => r._id === b)?.n ?? 0]));
}
const waiting = new Set<string>();
/** Many fans predict at once, so the new totals are sent at most once a second. */
function shareSoon(matchId: string, loop: number, innings: number, over: number) {
  const k = `${matchId}:${loop}:${innings}:${over}`;
  if (waiting.has(k)) return;
  waiting.add(k);
  setTimeout(async () => {
    waiting.delete(k);
    try {
      tell(matchId, { type: 'shares', innings, over, shares: await shares(matchId, loop, innings, over) });
    } catch {
      /* not important */
    }
  }, 1000);
}

/** Scores every finished over that still has unscored predictions. It is safe to run many times. */
export async function settle(matchId: string, loop: number, card: Card): Promise<boolean> {
  const open = await predictions
    .aggregate<{ _id: { i: number; o: number } }>([
      { $match: { matchId, loop, points: null } },
      { $group: { _id: { i: '$innings', o: '$over' } } },
    ])
    .toArray();
  let changed = false;
  for (const {
    _id: { i, o },
  } of open) {
    const inn = card.innings[i - 1],
      row = inn?.overs[o - 1];
    const finished = row && (row.legal === 6 || inn.done);
    const neverPlayed = !row && (inn?.done || card.done);
    if (!finished && !neverPlayed) continue;
    const key = { matchId, loop, innings: i, over: o, points: null };
    if (neverPlayed) {
      await predictions.deleteMany(key);
      changed = true;
      continue;
    } // no over, no points, no broken streak
    for (const b of BUCKETS) {
      const points = pointsFor(b, row!.runs);
      if (points < 10) {
        await predictions.updateMany({ ...key, bucket: b }, { $set: { points, runs: row!.runs, streak: 0 } });
        continue;
      }
      for await (const p of predictions.find({ ...key, bucket: b })) {
        const prev = await predictions.findOne(
          { userId: p.userId, matchId, points: { $ne: null }, at: { $lt: p.at } },
          { sort: { at: -1 }, projection: { streak: 1 } },
        );
        await predictions.updateOne(
          { _id: p._id, points: null },
          { $set: { points, runs: row!.runs, streak: (prev?.streak ?? 0) + 1 } },
        );
      }
    }
    changed = true;
  }
  if (changed) boards.clear();
  return changed;
}

export interface Row {
  rank: number;
  userId: string;
  name: string;
  points: number;
  right: number;
  played: number;
  streak: number;
}
const boards = new Map<string, { at: number; rows: Promise<Row[]> }>();
export async function leaderboard(
  matchId: string,
  o: { loop?: number; members?: ObjectId[]; key?: string } = {},
): Promise<Row[]> {
  const k = `${matchId}:${o.loop ?? 'all'}:${o.key ?? ''}`;
  const hit = boards.get(k);
  if (hit && Date.now() - hit.at < 1000) return hit.rows;
  const rows = predictions
    .aggregate(
      [
        {
          $match: {
            matchId,
            points: { $ne: null },
            ...(o.loop ? { loop: o.loop } : {}),
            ...(o.members ? { userId: { $in: o.members } } : {}),
          },
        },
        { $sort: { at: 1 } },
        {
          $group: {
            _id: '$userId',
            name: { $last: '$name' },
            points: { $sum: '$points' },
            right: { $sum: { $cond: [{ $eq: ['$points', 10] }, 1, 0] } },
            played: { $sum: 1 },
            streak: { $last: '$streak' },
            last: { $max: '$at' },
          },
        },
        { $sort: { points: -1, right: -1, last: 1 } },
        { $limit: 100 },
      ],
      { allowDiskUse: true },
    )
    .toArray()
    .then((l) =>
      l.map(
        (r, i) =>
          ({
            rank: i + 1,
            userId: String(r._id),
            name: r.name,
            points: r.points,
            right: r.right,
            played: r.played,
            streak: r.streak,
          }) as Row,
      ),
    );
  if (boards.size > 500) boards.clear();
  boards.set(k, { at: Date.now(), rows });
  rows.catch(() => boards.delete(k));
  return rows;
}
export const mine = (matchId: string, loop: number, userId: ObjectId) =>
  predictions
    .find({ matchId, loop, userId }, { projection: { _id: 0, userId: 0, name: 0, matchId: 0 } })
    .sort({ at: -1 })
    .limit(40)
    .toArray();

// ---- Friends leagues ----
const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O or 1/I/L, so codes are easy to read out
const newCode = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(6)), (b) => LETTERS[b % LETTERS.length]).join('');
const view = (l: { code: string; name: string; members: ObjectId[] }) => ({
  code: l.code,
  name: l.name,
  members: l.members.length,
});

export async function createLeague(u: UserDoc, data: unknown) {
  const { name } = parse(
    z.object({
      name: z
        .string()
        .trim()
        .min(2)
        .max(30)
        .regex(/^[^<>{}]*$/),
    }),
    data,
  );
  if ((await leagues.countDocuments({ members: u._id })) >= 20)
    throw new HttpError(400, 'You can be in 20 leagues at most.', 'TOO_MANY');
  const l = { code: newCode(), name, ownerId: u._id, members: [u._id], at: new Date() };
  await leagues.insertOne(l);
  return view(l);
}
export async function joinLeague(u: UserDoc, data: unknown) {
  const { code } = parse(
    z.object({ code: z.string().trim().toUpperCase().length(6, 'The code has 6 letters or numbers') }),
    data,
  );
  const l = await leagues.findOneAndUpdate(
    { code, 'members.199': { $exists: false } },
    { $addToSet: { members: u._id } },
    { returnDocument: 'after' },
  );
  if (!l) throw new HttpError(404, 'No open league has this code. Check it and try again.', 'NOT_FOUND');
  return view(l);
}
export const myLeagues = async (u: UserDoc) =>
  (await leagues.find({ members: u._id }).sort({ at: 1 }).toArray()).map(view);
export async function leagueBoard(matchId: string, u: UserDoc | undefined, code: string) {
  const l = await leagues.findOne({ code: code.toUpperCase() });
  if (!l || !u || !l.members.some((m) => m.equals(u._id)))
    throw new HttpError(403, 'Only members can see this league.', 'NOT_MEMBER');
  return leaderboard(matchId, { members: l.members, key: l.code });
}
