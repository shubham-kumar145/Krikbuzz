import { z } from 'zod';
import { isAllowed } from './ai/moderate.ts';
import { tell } from './bus.ts';
import { chat, matches, type ChatDoc, type MatchDoc, type UserDoc } from './db.ts';
import { HttpError, parse } from './http.ts';
import { allow } from './limits.ts';

const body = z.object({
  text: z.string().trim().min(1, 'Write a message first').max(300, 'Use 300 characters or fewer'),
});
const view = (d: ChatDoc) => ({
  id: String(d._id),
  userId: String(d.userId),
  name: d.name,
  text: d.text,
  at: d.at.getTime(),
});

// Chat belongs to the match being played. When it ends, the messages are deleted, so no chat history is kept.
const open = (m: MatchDoc) => m.status === 'live' && !m.result;

export async function postChat(m: MatchDoc, u: UserDoc, data: unknown) {
  const { text } = parse(body, data),
    matchId = m._id;
  if (!open(m))
    throw new HttpError(
      409,
      'The chat is closed because the match is over. It opens again with the next match.',
      'CHAT_CLOSED',
    );
  if (!(await allow(`chat:${u._id}`, 5, 10_000)))
    throw new HttpError(429, 'You can send 5 messages every 10 seconds. Wait a moment.', 'RATE_LIMIT');
  if (!(await isAllowed(text)))
    throw new HttpError(422, 'This message was blocked because it looks abusive. Please rewrite it.', 'BLOCKED');
  const doc: ChatDoc = { matchId, userId: u._id, name: u.name, text, at: new Date() };
  doc._id = (await chat.insertOne(doc)).insertedId;
  const message = view(doc);
  tell(matchId, { type: 'chat', message });
  return message;
}
export const listChat = async (m: MatchDoc) =>
  open(m) ? (await chat.find({ matchId: m._id }).sort({ at: -1 }).limit(60).toArray()).reverse().map(view) : [];
/** Called when a match ends: every message goes, and open pages empty their chat. */
export async function clearChat(matchId: string) {
  await chat.deleteMany({ matchId });
  tell(matchId, { type: 'chat-clear' });
}
/** On start: removes chat left from matches that ended while the server was off. */
export async function pruneChat() {
  const ids = await chat.distinct('matchId');
  if (!ids.length) return;
  const live = new Set(
    (await matches.find({ _id: { $in: ids }, status: 'live', result: null }, { projection: { _id: 1 } }).toArray()).map(
      (m) => m._id,
    ),
  );
  const gone = ids.filter((id) => !live.has(id));
  if (gone.length) await chat.deleteMany({ matchId: { $in: gone } });
}
