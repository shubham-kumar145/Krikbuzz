# How Krikbuzz Live works

```
 Browser (React, Three.js)
   |  HTTPS: login, predictions, chat, ask        |  WebSocket: balls, chat, leaderboard
   v                                              v
 Express API ----------------------------------- WebSocket hub
   |                                              ^
   |            Runner (ball simulator) -> bus ---+   bus = memory, or Redis with many servers
   v                  |
 MongoDB <------------+            AI (Gemini, then Groq)
```

| Folder | What is inside |
|---|---|
| `shared/` | Scoring rules, teams, types. Used by the server **and** the website, so they can't disagree |
| `server/src/engine.ts` | Decides what happens on each ball |
| `server/src/runner.ts` | Runs a match: save, send, score |
| `server/src/hub.ts` | WebSocket sending and catching up |
| `server/src/ai/` | Commentary, answers, chat checks, and the guard |
| `web/src/stadium/` | 3D stadium and the 2D top view |
| `web/src/lib/useMatch.ts` | Loads the match, reconnects, works offline |

## The life of one ball

1. The runner takes the next ball. For the first ball of an over it first closes predictions for that over.
2. It **saves** the ball in MongoDB with the next `seq`. The database refuses a repeated `seq`.
3. It **sends** the ball on the bus. Every hub makes the JSON text once and sends it to all its fans.
4. After the last ball of an over, predictions are scored and the leaderboard updates.

The AI is never waited for. Every ball already has a ready-made line. The simulator knows the over in advance, so it asks AI for the whole over in one call. If the AI line is not ready in time, it is sent later as a separate message.

## Question 1: how does a fan get missed balls?

The app remembers the last `seq` it showed and opens `/ws?matchId=demo&since=<seq>`. The hub:

1. marks the fan as "not ready", so live balls are not sent to him yet
2. sends every ball after `since`, from memory (last 600 balls) or from MongoDB for older ones
3. sends any ball that arrived in the meantime, then marks him "ready"

There is no wait between the last two actions, so no ball can slip in between. The app also drops any `seq` it already has. If a message between servers is lost, the hub sees the gap in `seq` and reads the missing balls from MongoDB.

## Question 2: how do you stop AI from inventing stats?

**AI is never allowed to write a number.**

- `facts.ts` counts every fact from the saved balls, such as `leader.runs.count = 45`.
- The AI gets that list and writes a sentence with places: "The top scorer is {{leader.runs.name}} with {{leader.runs.count}} runs."
- `guard.ts` throws the sentence away if it has a digit, a number word, a player's name, or a fact that does not exist. Then our code fills in the values.
- If the facts can't answer, the reply is a clear refusal.
- Commentary uses the same idea. The words must also match the ball: "six" is allowed only on a six.
- Every answer comes with proof: the exact balls it was counted from.

One limit: the guard checks numbers, names and events. The AI could still pick a fact that does not fit the question, so the proof is always shown.

## Question 3: what breaks first at 100,000 fans?

**Sending.** One ball every 2.6 seconds to 100,000 fans is about 38,000 messages a second. One Node process can't do that, and its network link fills up too.

- Fix: many servers behind a load balancer, joined with Redis. Each server gets a ball once and sends it to its own fans. This already works with 2 servers.
- Next problem: when a server restarts, thousands of fans reconnect together. The app waits a random time before it reconnects, and most replays come from memory, not from MongoDB.
- Then: "fans watching" and chat go to everyone, so chat would need rooms or a slower speed.
- Then: the leaderboard, which is counted from predictions. It would need a running total for each fan.

## Predictions

- One per fan per over is a **unique index** in MongoDB, so five clicks at once still save one.
- The lock is checked before saving **and again after saving**. A prediction that lands exactly as the over starts is removed.
- The demo repeats, so over 5 comes again and again. Each repeat has its own `loop` number.
- The very first over of a demo match can't be predicted, because the matches follow each other without a break.
- If an innings ends in the middle of an over, that over is scored on the runs it had. Predictions for overs that were never bowled are removed.

## Two servers

Only the server that holds a lock in MongoDB bowls. The lock lasts 5 seconds and is renewed. If that server crashes, another one continues from the last saved ball. In our test the gap was about 5 seconds, and no ball was lost. A normal restart gives the lock back at once.

## Security and data

- Passwords: scrypt with a different salt for each user.
- Emails and push addresses: encrypted with AES-256-GCM. A keyed fingerprint is used to find a user by email.
- In production: HTTPS only, HSTS, and a strict content policy.
- Roles are read from the database on each request (kept for 10 seconds). A role sent by the browser is ignored.
- All input is checked with Zod. Requests over 16 KB are refused. Sign-up, login, chat and questions have limits.
- Old demo matches: the last 3 are kept. Chat is deleted after 30 days. Users can download or delete their data.

## Known limits

- The login token is kept in the browser's local storage. The strict content policy lowers the risk, but a secure cookie would be safer.
- There is no email check or password reset yet.
- The AI limit counter is kept in memory for each server, so it starts again after a restart.
