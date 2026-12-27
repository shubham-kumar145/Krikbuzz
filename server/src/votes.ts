// Fan votes: "Who will win?" while a match is live, and the fans' player of the match.
// A logged-in fan votes as their account. Everyone else votes with a random id kept on their device.
// A vote can be changed, but each voter has only one vote of each kind per match.
import { z } from 'zod';
import { tell } from './bus.ts';
import { votes, type MatchDoc, type UserDoc } from './db.ts';
import { HttpError, parse } from './http.ts';
import { squad } from '../../shared/teams.ts';

export type VoteKind = 'win' | 'potm';
export interface VoteCounts {
  win: Record<string, number>;
  potm: { id: string; votes: number }[];
  total: { win: number; potm: number };
}

const voterOf = (u: UserDoc | undefined, device: string | undefined) => {
  if (u) return `u:${u._id}`;
  if (device && /^[a-z0-9-]{16,64}$/i.test(device)) return `d:${device}`;
  throw new HttpError(400, 'Log in, or allow this site to save a little data on your device, to vote.', 'NO_VOTER');
};

export async function counts(m: MatchDoc): Promise<VoteCounts> {
  const rows = await votes
    .aggregate<{ _id: { kind: VoteKind; choice: string }; n: number }>([
      { $match: { matchId: m.id, loop: m.loop } },
      { $group: { _id: { kind: '$kind', choice: '$choice' }, n: { $sum: 1 } } },
    ])
    .toArray();
  const win: Record<string, number> = Object.fromEntries((m.teams.filter(Boolean) as string[]).map((t) => [t, 0]));
  const potm: { id: string; votes: number }[] = [];
  for (const r of rows)
    if (r._id.kind === 'win') win[r._id.choice] = r.n;
    else potm.push({ id: r._id.choice, votes: r.n });
  potm.sort((a, b) => b.votes - a.votes);
  return {
    win,
    potm: potm.slice(0, 5),
    total: { win: Object.values(win).reduce((s, n) => s + n, 0), potm: potm.reduce((s, p) => s + p.votes, 0) },
  };
}

export async function mine(m: MatchDoc, u: UserDoc | undefined, device: string | undefined) {
  let voter: string;
  try {
    voter = voterOf(u, device);
  } catch {
    return {};
  }
  const list = await votes.find({ matchId: m.id, loop: m.loop, voter }).toArray();
  return Object.fromEntries(list.map((v) => [v.kind, v.choice])) as Partial<Record<VoteKind, string>>;
}

const body = z.object({
  kind: z.enum(['win', 'potm']),
  choice: z.string().max(40),
  device: z.string().max(64).optional(),
});
const waiting = new Set<string>();
export async function vote(m: MatchDoc, u: UserDoc | undefined, data: unknown) {
  const { kind, choice, device } = parse(body, data);
  const voter = voterOf(u, device);
  if (kind === 'win') {
    if (m.status !== 'live' || m.result)
      throw new HttpError(409, 'Voting on the winner is closed: the match is over.', 'CLOSED');
    if (!m.teams.includes(choice)) throw new HttpError(400, 'Pick one of the two teams.', 'BAD_INPUT');
  } else {
    if (m.status === 'upcoming')
      throw new HttpError(409, 'Player of the match voting opens when the match starts.', 'CLOSED');
    if (!(m.teams.filter(Boolean) as string[]).some((t) => squad(t).some((p) => p.id === choice)))
      throw new HttpError(400, 'Pick a player from this match.', 'BAD_INPUT');
  }
  await votes.updateOne(
    { matchId: m.id, loop: m.loop, kind, voter },
    { $set: { choice, at: new Date() } },
    { upsert: true },
  );
  // Many fans vote at once, so the new totals go out at most once a second for each match.
  if (!waiting.has(m.id)) {
    waiting.add(m.id);
    setTimeout(async () => {
      waiting.delete(m.id);
      try {
        tell(m.id, { type: 'votes', counts: await counts(m) });
      } catch (e) {
        console.error('[votes]', (e as Error).message);
      }
    }, 1000);
  }
  return { kind, choice };
}
