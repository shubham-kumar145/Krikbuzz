# Krikbuzz Live

A real-time cricket match centre. A simulated match runs all day, and every ball reaches every fan at once, with a 3D stadium that plays each shot.

**Live link:** _add your link here_

## What it does

| Area | Features |
|---|---|
| Live match | Flip scoreboard with projected score, required rate, partnership and the last 12 balls. Win chance bar. Sticky mini score while scrolling |
| Milestones and records | Banners for fifties, hundreds, partnerships, hat-tricks and new league records. "What to watch" notes (needs 4 for 50, on a hat-trick, close finish) |
| Commentary | Filters (fours and sixes, wickets, over summaries), end-of-over cards, milestones marked on the ball |
| Stats | Win chance with the 3 biggest moments, worm, runs per over, partnerships, batter against bowler, pitch map, wagon wheel |
| 3D stadium | Starts as a poster on phones ("Watch live"), so no 3D is downloaded until asked. 5 camera angles, highlights reel (all wickets, sixes, fours, biggest moments), ball tracking for LBWs. A simple top view is used on slow phones |
| Fans | "Who will win?" vote next to the formula, fans' player of the match, emoji reactions that float over the stadium, share the score as a picture |
| Before a match | Head to head, recent form, ground averages, and match alerts |
| Come back any time | Missed balls arrive in order, with a "You missed 14 balls" message. A slider shows the score at any past ball |
| Predictions | Pick the runs in the next over. Live leaderboard, streaks, and friends leagues with a code |
| Chat | Live, 5 messages in 10 seconds, abuse blocked by a word filter and AI |
| AI | Commentary in English and Hindi, "Ask the match" by text or voice with proof (including "What needs to happen?"), innings summary with 3 highlights |
| League | 8 teams with flags, jerseys and 88 players. One past season, one running season, table, stats and records |
| Other | Works offline, match alerts (wickets, milestones, records, close finish, start), compare two players, terms, privacy policy, download or delete your data |

All teams and players are made up.

## Run it on your computer

You need Node 22 or newer, and MongoDB (a free [MongoDB Atlas](https://www.mongodb.com/atlas) database is fine).

```
npm install
npm run setup
```

`npm run setup` makes a `.env` file with safe random secrets and an admin password. Open `.env` and set `MONGO_URL`. Then:

```
npm run build
npm start
```

Open http://localhost:4000. The first start takes a few more seconds, because it creates the league seasons.

While you change code, use `npm run dev` and open http://localhost:5173.

### AI keys (optional, but worth it)

Put a [Gemini key](https://aistudio.google.com/apikey) in `LLM_API_KEY` and a [Groq key](https://console.groq.com/keys) in `LLM2_API_KEY`. Without keys the site still works: commentary uses ready-made lines, chat uses the word filter, and "Ask the match" answers common questions with code.

Free AI limits change often. If the status page shows errors, check the model name and the limits in `.env`.

## Tests

```
npm test                                             20 unit tests, no database needed
npm run test:contract                                13 tests on the running server
npm run load -- http://localhost:4000 50 30          50 fans for 30 seconds
```

To test the live site: `URL=https://your-site npm run test:contract` (on Windows CMD: `set URL=https://your-site` first).

### Load test results

Run on one computer with the server, so real internet delay is not included. **Run it again on the live link and put those numbers here.**

| Fans | Missing balls | Over 1 second | Usual delay | Slowest |
|---|---|---|---|---|
| 400 on 2 servers with Redis | 0 | 0 | 5 ms | 19 ms |
| 1000 on 1 server | 0 | 0 | 6 ms | 13 ms |

## Put it online (Render)

1. Push this folder to GitHub.
2. In MongoDB Atlas, open **Network Access** and allow your host's addresses. If your host has no fixed address, you need `0.0.0.0/0`, so use a long database password.
3. In Render choose **New > Blueprint** and pick the repo. Fill in the values it asks for.
4. Use a plan that does not sleep. On a sleeping plan the demo match stops when nobody visits.
5. Run the contract and load tests on the live link.

**Never change `DATA_KEY` after people sign up.** Saved emails can be read only with the same key.

For two or more servers, set `REDIS_URL` on all of them.

## API

| Address | What it does |
|---|---|
| `GET /api/health` | `{ "status": "ok" }` |
| `POST /api/auth/signup`, `POST /api/auth/login` | `{ token, user }` |
| `GET /api/matches`, `GET /api/matches/:id` | List, or one match |
| `GET /api/matches/:id/balls?since=<seq>` | Every ball after `seq` |
| `WS /ws?matchId=<id>&since=<seq>` | Missed balls first, then live ones |
| `POST /api/matches/:id/predictions` | `{ innings, over, bucket }`. Overs start at 1. 409 when locked or repeated |
| `GET /api/matches/:id/leaderboard` | Add `?scope=match` or `?league=CODE` |
| `POST /api/matches/:id/chat` | `{ text }`. 422 when blocked, 429 when too fast |
| `POST /api/matches/:id/ask` | `{ question }` gives `{ answer, refused, proof }` |
| `POST /api/matches/:id/simulate` | Admin only. `{}` bowls one ball now. Also `{ action: "pause" }`, `"start"`, `{ action: "speed", value: 1000 }`, `{ action: "force", value: "six" }` |

How it works inside: [ARCHITECTURE.md](ARCHITECTURE.md). Built with the help of AI (Claude).
