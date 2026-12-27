import dns from 'node:dns';
import http from 'node:http';
import { makeApp } from './app.ts';
import { ensureAdmin } from './auth.ts';
import { busMode, listen, startBus, stopBus } from './bus.ts';
import { config } from './config.ts';
import { hasLlm } from './ai/llm.ts';
import { pruneChat } from './chat.ts';
import { closeDb, connectDb } from './db.ts';
import { startHub } from './hub.ts';
import { startPush } from './push.ts';
import { renameTeams } from './rename.ts';
import { ALWAYS } from '../../shared/teams.ts';
import { Runner } from './runner.ts';
import { ensureDemo, ensureSeasons, startSeasonClock } from './season.ts';

// Some networks can't look up mongodb+srv:// addresses. DNS_SERVERS=8.8.8.8,1.1.1.1 in .env makes Node use those servers.
if (process.env.DNS_SERVERS)
  dns.setServers(
    process.env.DNS_SERVERS.split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );

try {
  await connectDb();
} catch (e) {
  console.error(`Could not connect to MongoDB. Check MONGO_URL in .env.\n${(e as Error).message}`);
  process.exit(1);
}
await startBus();
await ensureAdmin();
await startPush();
await ensureDemo();
await renameTeams().catch((e) => console.error('[rename]', e.message));
await pruneChat().catch(() => {});

const server = http.createServer(makeApp());
const stopHub = startHub(server);
const runners = ALWAYS.map((a) => new Runner(a.id)); // the always-live matches, all at once
listen('command', (c) => {
  for (const r of runners) r.command(c).catch((e) => console.error('[admin]', e.message));
});
server.listen(config.port, () => {
  console.log(
    `Krikbuzz Live is on http://localhost:${config.port}  (${busMode()}, AI ${hasLlm() ? 'on' : 'off: no key in .env'})`,
  );
});
for (const r of runners) r.start();
const stopClock = startSeasonClock();
ensureSeasons()
  .then(() => console.log('League seasons are ready.'))
  .catch((e) => console.error('[season]', e));

let closing = false;
async function close() {
  if (closing) return;
  closing = true;
  setTimeout(() => process.exit(1), 8000).unref();
  await Promise.all([...runners.map((r) => r.stop()), stopClock()]).catch(() => {}); // gives the lock back, so another server starts at once
  stopHub();
  server.close();
  stopBus();
  await closeDb();
  process.exit(0);
}
process.on('SIGTERM', close);
process.on('SIGINT', close);
process.on('unhandledRejection', (e) => console.error('[unhandled]', e));
