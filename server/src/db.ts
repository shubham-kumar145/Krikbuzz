import { MongoClient, type Collection, type Db, type ObjectId } from 'mongodb';
import { config } from './config.ts';
import type { Ball, Bucket, MatchInfo, Summary } from '../../shared/types.ts';
import type { Card } from '../../shared/scoring.ts';

export interface UserDoc {
  _id: ObjectId;
  emailHash: string;
  emailEnc: string;
  name: string;
  passHash: string;
  role: 'fan' | 'admin';
  tokenVersion: number;
  createdAt: Date;
  termsAt: Date | null;
  google?: boolean; // signed in with Google at least once. passHash is '' if they never set a password
}
export type MatchDoc = MatchInfo & { _id: string; order: number; card?: Card };
export interface PredictionDoc {
  _id?: ObjectId;
  matchId: string;
  loop: number;
  innings: number;
  over: number;
  userId: ObjectId;
  name: string;
  bucket: Bucket;
  at: Date;
  points: number | null;
  runs: number | null;
  streak: number;
}
export interface ChatDoc {
  _id?: ObjectId;
  matchId: string;
  userId: ObjectId;
  name: string;
  text: string;
  at: Date;
}
export interface LeagueDoc {
  _id?: ObjectId;
  code: string;
  name: string;
  ownerId: ObjectId;
  members: ObjectId[];
  at: Date;
}
export interface VoteDoc {
  _id?: ObjectId;
  matchId: string;
  loop: number;
  kind: 'win' | 'potm';
  voter: string;
  choice: string;
  at: Date;
}
export interface PushDoc {
  _id?: ObjectId;
  userId: ObjectId;
  matchId: string;
  endpointHash: string;
  subEnc: string;
  at: Date;
}

const client = new MongoClient(config.mongoUrl, {
  serverSelectionTimeoutMS: 8000,
  maxPoolSize: 30,
  ignoreUndefined: true,
});
let db: Db;
export let users: Collection<UserDoc>,
  matches: Collection<MatchDoc>,
  balls: Collection<Ball>,
  predictions: Collection<PredictionDoc>,
  chat: Collection<ChatDoc>,
  leagues: Collection<LeagueDoc>,
  pushes: Collection<PushDoc>,
  summaries: Collection<Summary>,
  votes: Collection<VoteDoc>,
  locks: Collection<{ _id: string; owner: string; until: number }>,
  meta: Collection<{ _id: string; [k: string]: unknown }>;

export async function connectDb() {
  await client.connect();
  db = client.db(config.mongoDb);
  users = db.collection('users');
  matches = db.collection('matches');
  balls = db.collection('balls');
  predictions = db.collection('predictions');
  chat = db.collection('chat');
  leagues = db.collection('leagues');
  pushes = db.collection('pushes');
  summaries = db.collection('summaries');
  locks = db.collection('locks');
  meta = db.collection('meta');
  votes = db.collection('votes');
  await Promise.all([
    users.createIndex({ emailHash: 1 }, { unique: true }),
    balls.createIndex({ matchId: 1, seq: 1 }, { unique: true }), // two servers can never save the same seq
    balls.createIndex({ matchId: 1, loop: 1 }),
    predictions.createIndex({ matchId: 1, loop: 1, innings: 1, over: 1, userId: 1 }, { unique: true }), // one per fan per over
    predictions.createIndex({ matchId: 1, points: 1 }),
    predictions.createIndex({ userId: 1, at: -1 }),
    chat.createIndex({ matchId: 1, at: -1 }),
    chat.createIndex({ at: 1 }, { expireAfterSeconds: 30 * 86400 }), // chat is deleted after 30 days
    leagues.createIndex({ code: 1 }, { unique: true }),
    leagues.createIndex({ members: 1 }),
    pushes.createIndex({ endpointHash: 1, matchId: 1 }, { unique: true }),
    summaries.createIndex({ matchId: 1, loop: 1, innings: 1 }, { unique: true }),
    matches.createIndex({ status: 1, startsAt: 1 }),
    votes.createIndex({ matchId: 1, loop: 1, kind: 1, voter: 1 }, { unique: true }), // one vote of each kind per fan
    votes.createIndex({ at: 1 }, { expireAfterSeconds: 30 * 86400 }),
  ]);
}
export const closeDb = () => client.close();
export const pingDb = () => db.command({ ping: 1 });
export const isDuplicate = (e: unknown) => (e as { code?: number })?.code === 11000;

/** Only one server at a time may hold a lock. It must be renewed before it runs out. */
export async function takeLock(id: string, ms: number): Promise<boolean> {
  const now = Date.now();
  try {
    await locks.updateOne(
      { _id: id, $or: [{ owner: config.instance }, { until: { $lt: now } }] },
      { $set: { owner: config.instance, until: now + ms } },
      { upsert: true },
    );
    return true;
  } catch (e) {
    if (isDuplicate(e)) return false;
    throw e;
  }
}
export const freeLock = (id: string) => locks.deleteOne({ _id: id, owner: config.instance });

/** The demo match repeats for ever, so matches are sent without the big scorecard field. */
export const matchInfo = ({ _id, order, card, ...m }: MatchDoc): MatchInfo => m;
