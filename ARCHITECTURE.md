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

**Timing.** The main match (`demo`) bowls every 1.8 s. After a wicket, six or fifty it pauses at most 1.1 s more, so a ball always comes within 3 s, and there are 10 s between two matches. The next ball is timed from when the last one went out, and the step before a new over starts 0.4 s early so saving the prediction lock does not delay the ball. Two more always-live matches (`demo2`, `demo3`) use a slower pace with longer celebrations and a 30 s break.

The AI is never waited for. Every ball already has a ready-made line. The simulator knows the over in advance, so it asks AI for the whole over in one call. If the AI line is not ready in time, it is sent later as a separate message.

## Data model (MongoDB)

| Collection | Main fields | Indexes and rules |
|---|---|---|
| `users` | name, email (AES-256-GCM encrypted), `emailHash` (keyed HMAC), password hash (scrypt) or Google flag, `role` (`fan` / `admin`), `tokenVersion` | `emailHash` unique |
| `matches` | `_id` (`demo`, `demo2`, `demo3`, league ids), teams, venue, season, stage, `status` (upcoming / live / completed), scores, result, winner, star, `interval`, `loop`, `lastSeq`, `now` (current innings and over: the prediction lock), `nextAt`, paused, final card | `status + startsAt` |
| `balls` | `matchId`, `seq`, `loop`, innings, over, ball, legal, batting, bowling, striker, nonStriker, bowler, runs, batRuns, extra, wicket, shot, `line` (en, hi, hg, by), `at` | `matchId + seq` **unique** (no ball saved twice), `matchId + loop` |
| `predictions` | `matchId`, `loop`, innings, over, `userId`, name, bucket, runs, points, streak, `at` | `matchId + loop + innings + over + userId` **unique** (one per fan per over), `userId + at` |
| `chat` | `matchId`, `userId`, name, text, `at` | `matchId + at`; deleted when the match ends; expires after 30 days |
| `votes` | `matchId`, `loop`, kind (`win` / `potm`), voter, choice, `at` | unique per kind per voter; expires after 30 days |
| `leagues` | name, `code`, `ownerId`, members, `at` | `code` unique, `members` |
| `summaries` | `matchId`, `loop`, innings, text, 3 highlights (real saved balls) | `matchId + loop + innings` unique |
| `pushes` | `userId`, `matchId`, `endpointHash`, `subEnc` (encrypted subscription), `at` | `endpointHash + matchId` unique |
| `locks` | `_id` (`run:<matchId>`), `owner`, `until` | only the owner bowls; expires after 5 s unless renewed |
| `meta` | push keys (private key encrypted), migration markers | |

The scorecard is never stored for a live match: it is rebuilt from the `balls` by one shared function (`shared/scoring.ts`) on the server and in the browser, so the two always agree.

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

**Sending.** One ball every 1.8 seconds to 100,000 fans is about 55,000 messages a second. One Node process can't do that, and its network link fills up too.

- Fix: many servers behind a load balancer, joined with Redis. Each server gets a ball once and sends it to its own fans. This already works with 2 servers.
- Next problem: when a server restarts, thousands of fans reconnect together. The app waits a random time before it reconnects, and most replays come from memory, not from MongoDB.
- Then: "fans watching" and chat go to everyone, so chat would need rooms or a slower speed.
- Then: the leaderboard, which is counted from predictions. It would need a running total for each fan.

## Predictions

- One per fan per over is a **unique index** in MongoDB, so five clicks at once still save one.
- The lock is checked before saving **and again after saving**. A prediction that lands exactly as the over starts is removed.
- The demo repeats, so over 5 comes again and again. Each repeat has its own `loop` number.
- The very first over of a demo match can't be predicted: the break between matches is only 10 seconds (the main match must bowl at least every 3 seconds), so predictions open from over 2.
- If an innings ends in the middle of an over, that over is scored on the runs it had. Predictions for overs that were never bowled are removed.

## Two servers

Only the server that holds a lock in MongoDB bowls. The lock lasts 5 seconds and is renewed. If that server crashes, another one continues from the last saved ball. In our test the gap was about 5 seconds, and no ball was lost. A normal restart gives the lock back at once.

## Security and data

- Passwords: scrypt with a different salt for each user.
- Emails and push addresses: encrypted with AES-256-GCM. A keyed fingerprint is used to find a user by email.
- In production: HTTPS only, HSTS, and a strict content policy.
- Roles are read from the database on each request (kept for 10 seconds). A role sent by the browser is ignored.
- All input is checked with Zod. Requests over 16 KB are refused. Sign-up, login, chat and questions have limits.
- Old demo matches: the last 3 are kept. Chat is deleted when its match ends (and after 30 days at most). Users can download or delete their data.

## Trade-offs

| Choice | Why | What it costs |
|---|---|---|
| Save each ball in MongoDB **before** sending it | A ball a fan has seen can always be replayed; a unique `seq` stops doubles | One database write (about 60 ms) before every ball |
| Ready-made commentary line first, AI line second | The live feed never waits for the AI | Some balls show the ready-made line when the AI is slow or the free quota runs out |
| AI writes **no numbers or names**; code fills them in | The AI cannot invent a stat | Answers are less free-form; the guard throws away some good sentences |
| Plan a whole over before it is bowled | One AI call writes 6 lines, so the free quota lasts six times longer | The over is fixed in advance (an admin "force" replaces the next planned ball) |
| AI commentary only on the main match, and only while someone watches | Keeps the free daily quota for the match judges test | `demo2`, `demo3` and league matches use ready-made lines |
| Main match: 1.8 s balls, short celebrations, 10 s break | Meets "a ball at least every 3 seconds" | Less time to enjoy celebrations; the first over of each match can't be predicted |
| MongoDB (documents) instead of Postgres | A ball is one natural document; unique indexes give the guarantees we need; free Atlas tier | No joins or SQL constraints; totals (tables, stats) are worked out in code |
| Redis is optional | Runs on one free server with no extra service | One server alone can't survive a crash without a short gap |
| One lock holder bowls; every server sends | No double balls, any server can serve fans | About 5 s pause if the lock holder crashes |
| Keep the last 600 balls in memory | Most reconnects need no database read | Memory per match on each server |
| WebSocket with `ws`, not Socket.IO | Smaller and faster; one JSON string is built per ball for all fans | We wrote reconnect, catch-up and keep-alive ourselves |
| Login token in local storage | Simple, works with Bearer auth as the brief asks | A secure cookie would be safer against script injection (a strict content policy lowers the risk) |
| One TypeScript codebase, rules in `shared/` | Server and website can never disagree on the score or timing | Both must be redeployed together |

## Known limits

- The login token is kept in the browser's local storage. The strict content policy lowers the risk, but a secure cookie would be safer.
- There is no email check or password reset yet.
- The AI limit counter is kept in memory for each server, so it starts again after a restart.
- On the free AI plans not every ball gets an AI line; the ready-made line fills the gap without slowing the feed.
- The matches are simulated. A real data feed could replace the runner without changing delivery, predictions or the website.
