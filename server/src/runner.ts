// Runs one live match, ball by ball. Many servers may have a runner, but only the one holding the lock bowls.
import { writeLines } from './ai/commentary.ts';
import { saveSummary } from './ai/summary.ts';
import { publish, tell, type Command } from './bus.ts';
import { balls, freeLock, isDuplicate, matches, matchInfo, summaries, takeLock, type MatchDoc } from './db.ts';
import { bowl, type Force, type Setup } from './engine.ts';
import { dropBefore, fansOf } from './hub.ts';
import { settle } from './predictions.ts';
import { clearChat } from './chat.ts';
import { pushAlert, pushWicket } from './push.ts';
import { BREAK, holdFor, MAIN, momentsOf, partyOf, type Records } from '../../shared/insights.ts';
import { isAlways, team } from '../../shared/teams.ts';
import {
  addBall,
  bucketOf,
  MAX_BALLS,
  resultOf,
  starOf,
  targetOf,
  winChance,
  type Card,
} from '../../shared/scoring.ts';
import type { Ball } from '../../shared/types.ts';

const LOCK_MS = 5000;
const KEEP_LOOPS = 3; // the demo never ends, so only its last 3 matches stay in the database
const AUTO_RESUME_MS = 120_000; // the demo must always be live, so a forgotten pause ends after 2 minutes
// League records for milestone alerts. season.ts imports this file, so it is loaded when first needed, then kept 5 minutes.
let rec: { at: number; value: Records | null } = { at: 0, value: null };
async function leagueRecords() {
  if (Date.now() - rec.at > 300_000) {
    rec = { at: Date.now(), value: rec.value };
    try {
      rec.value = await (await import('./season.ts')).records();
    } catch {
      /* keep the old ones */
    }
  }
  return rec.value;
}
export const scoresOf = (card: Card) =>
  card.innings.map((i) => ({ team: i.batting, runs: i.runs, wickets: i.wickets, legal: i.legal }));

export class Runner {
  private leader = false;
  private stopped = false;
  private lockAt = 0;
  private pausedAt = 0;
  private m!: MatchDoc;
  private card: Card = { innings: [], done: false };
  private played: Ball[] = [];
  private plan: Ball[] = [];
  private closeSent = -1;
  private hold = 0;
  private ballAt = 0; // when the last ball went out
  private force: Force | undefined;
  private oneMore = false;
  private timer?: NodeJS.Timeout;
  private running: Promise<void> = Promise.resolve();
  constructor(
    readonly id: string,
    private onEnd?: () => void,
  ) {}

  start() {
    this.next(0);
  }
  async stop() {
    this.stopped = true;
    clearTimeout(this.timer);
    await this.running;
    if (this.leader) await freeLock(`run:${this.id}`);
  }
  get isLeader() {
    return this.leader;
  }
  private next(ms: number) {
    if (this.stopped) return;
    clearTimeout(this.timer);
    // One step always waits for the one before it, so two balls can never be bowled together.
    this.timer = setTimeout(
      () => {
        this.running = this.running.then(() => this.step());
      },
      Math.max(0, ms),
    );
  }

  private async step() {
    try {
      if (!(await this.keepLock())) return this.next(1000);
      if (this.m.paused && !this.force && !this.oneMore) {
        if (Date.now() - this.pausedAt > AUTO_RESUME_MS && isAlways(this.id)) await this.set({ paused: false });
        else return this.next(500);
      }
      // Still in the celebration or the break (also right after a restart, or when another server takes over): wait for it.
      if (this.card.done && this.m.nextAt && Date.now() < this.m.nextAt && !this.force)
        return this.next(this.m.nextAt - Date.now());
      this.oneMore = false;
      await this.playBall();
      if (this.m.status === 'completed') return void (await this.stopQuietly());
      // After the last ball of a demo match: wait for the celebration and the break. Otherwise: the usual gap, plus time to celebrate.
      if (this.card.done && this.m.nextAt) return this.next(this.m.nextAt - Date.now());
      // Time the next ball from when this one went out. The next step has work to do before its ball
      // (the lock, and at a new over the prediction lock in the database), so it starts a little early.
      const newOver = !this.plan.length || this.plan[0].over !== this.m.now.over;
      this.next(this.m.interval + this.hold - (Date.now() - this.ballAt) - (newOver ? 400 : 100));
    } catch (e) {
      console.error(`[match ${this.id}]`, (e as Error).message);
      this.leader = false; // read everything again from the database before the next ball
      this.next(1000);
    }
  }
  private async stopQuietly() {
    this.stopped = true;
    await freeLock(`run:${this.id}`);
    this.onEnd?.();
  }

  private async keepLock(): Promise<boolean> {
    if (this.leader && Date.now() - this.lockAt < 2000) return true;
    const asked = Date.now();
    if (!(await takeLock(`run:${this.id}`, LOCK_MS))) {
      this.leader = false;
      return false;
    }
    this.lockAt = asked;
    if (!this.leader) {
      await this.load();
      this.leader = true;
    }
    return true;
  }
  /** Rebuilds the match from saved balls, so a restart continues from the same ball. */
  private async load() {
    this.m = (await matches.findOne({ _id: this.id }))!;
    this.played = await balls
      .find({ matchId: this.id, loop: this.m.loop }, { projection: { _id: 0 } })
      .sort({ seq: 1 })
      .toArray();
    this.card = this.played.reduce(addBall, { innings: [], done: false } as Card);
    this.m.lastSeq = this.played.at(-1)?.seq ?? this.m.lastSeq;
    this.plan = [];
    this.pausedAt = Date.now();
    if (this.m.status === 'upcoming') await this.set({ status: 'live' });
    await settle(this.id, this.m.loop, this.card);
  }
  private async set(change: Partial<MatchDoc>) {
    Object.assign(this.m, change);
    await matches.updateOne({ _id: this.id }, { $set: change });
    tell(this.id, { type: 'match', match: matchInfo(this.m) });
  }
  private setup(): Setup {
    const [a, b] = this.m.teams as [string, string];
    return {
      matchId: this.id,
      loop: this.m.loop,
      batFirst: this.m.batFirst!,
      bowlFirst: this.m.batFirst === a ? b : a,
    };
  }

  /** Decides the balls up to the end of this over. They stay in this server's memory and are never sent early. */
  private planOver() {
    const card = structuredClone(this.card);
    const list: Ball[] = [];
    let seq = this.m.lastSeq;
    while (!card.done) {
      const b = bowl(card, this.setup(), ++seq, Math.random);
      const inn = b.innings;
      addBall(card, b);
      list.push(b);
      const now = card.innings[inn - 1];
      if (now.done || now.overs.at(-1)!.legal === 6) break;
    }
    this.plan = list;
    // AI writes only for the main match, and only when someone is watching, so the free quota lasts.
    // The other matches use the ready-made lines.
    if (this.id === MAIN.id && fansOf(this.id) > 0)
      writeLines(list.slice(), (s) => s <= this.m.lastSeq).catch((e) => console.error('[commentary]', e.message));
  }

  private async playBall() {
    if (this.card.done) await this.nextLoop();
    if (this.force) {
      this.plan = [bowl(this.card, this.setup(), this.m.lastSeq + 1, Math.random, this.force)];
      this.force = undefined;
      if (this.id === MAIN.id) writeLines(this.plan.slice(), (s) => s <= this.m.lastSeq).catch(() => {});
    }
    if (!this.plan.length) this.planOver();
    const b = this.plan.shift()!;
    // The lock for predictions closes before the ball exists.
    if (b.innings !== this.m.now.innings || b.over !== this.m.now.over) {
      this.m.now = { innings: b.innings, over: b.over };
      await matches.updateOne({ _id: this.id }, { $set: { now: this.m.now } });
    }
    b.at = Date.now();
    this.ballAt = b.at;
    try {
      await balls.insertOne({ ...b });
    } catch (e) {
      // save first, then send
      if (isDuplicate(e)) throw new Error('another server already bowled this ball');
      throw e;
    }
    publish('ball', b);
    this.hold = holdFor(this.id, b, partyOf(this.played, b));
    this.m.lastSeq = b.seq;
    addBall(this.card, b);
    this.played.push(b);
    this.m.scores = scoresOf(this.card);
    await matches.updateOne({ _id: this.id }, { $set: { lastSeq: b.seq, scores: this.m.scores } });

    if (b.wicket) pushWicket(b).catch((e) => console.error('[push]', e.message));
    this.alerts(b).catch((e) => console.error('[push]', e.message));
    const inn = this.card.innings[b.innings - 1],
      row = inn.overs.at(-1)!;
    if (row.legal === 6 || inn.done) {
      const changed = await settle(this.id, this.m.loop, this.card);
      tell(this.id, {
        type: 'over',
        innings: b.innings,
        over: b.over,
        runs: row.runs,
        bucket: bucketOf(row.runs),
        scored: changed,
      });
    }
    if (inn.done)
      saveSummary(matchInfo(this.m), this.played.slice(), b.innings).catch((e) =>
        console.error('[summary]', e.message),
      );
    if (this.card.done) await this.finish();
  }

  /** Alerts beyond wickets: big milestones, a close finish (once a match), and the start of a league match. */
  private async alerts(b: Ball) {
    const [x, y] = this.m.teams as [string, string];
    if (this.played.length === 1 && !isAlways(this.id))
      await pushAlert(
        this.id,
        { title: 'The match has started', body: `${team(x).name} vs ${team(y).name} is live at ${this.m.venue}.` },
        'start',
      );
    for (const m of momentsOf(this.played, await leagueRecords()).filter(
      (m) => m.seq === b.seq && (m.big || m.kind === 'fifty'),
    ))
      await pushAlert(this.id, { title: m.title, body: m.text }, 'milestone');
    const inn = this.card.innings[1],
      target = targetOf(this.card);
    if (!inn || target === null || this.card.done || this.closeSent === this.m.loop) return;
    const need = target - inn.runs,
      left = MAX_BALLS - inn.legal,
      c = winChance(this.card);
    if (left <= 18 && need > 0 && c >= 25 && c <= 75) {
      this.closeSent = this.m.loop;
      await pushAlert(
        this.id,
        {
          title: 'Close finish!',
          body: `${team(inn.batting).name} need ${need} from ${left} balls. Win chance: ${team(inn.bowling).short} ${c}%, ${team(inn.batting).short} ${100 - c}%.`,
        },
        'close',
      );
    }
  }

  private async finish() {
    const r = resultOf(this.card)!;
    const end = { result: r.text, winner: r.winner, star: starOf(this.card) };
    if (isAlways(this.id))
      await this.set({
        ...end,
        // stays live; the next match starts after the break. The main match: 10 s in all, so the tests never wait long.
        nextAt: Date.now() + (this.id === MAIN.id ? MAIN.gap : this.hold + BREAK.celebrate + BREAK.rest),
      });
    else await this.set({ ...end, status: 'completed', card: this.card });
    clearChat(this.id).catch((e) => console.error('[chat]', e.message)); // chat is only for the match being played
  }
  private async nextLoop() {
    const loop = this.m.loop + 1,
      [a, b] = this.m.teams as [string, string];
    await this.set({
      loop,
      loopStartSeq: this.m.lastSeq + 1,
      batFirst: this.m.batFirst === a ? b : a,
      scores: [],
      result: null,
      winner: null,
      star: null,
      nextAt: null,
      now: { innings: 1, over: 0 },
    });
    this.card = { innings: [], done: false };
    this.played = [];
    this.plan = [];
    const old = await balls.findOne(
      { matchId: this.id, loop: loop - KEEP_LOOPS + 1 },
      { sort: { seq: 1 }, projection: { seq: 1 } },
    );
    if (old) {
      await balls.deleteMany({ matchId: this.id, seq: { $lt: old.seq } });
      dropBefore(this.id, old.seq);
    }
    await summaries.deleteMany({ matchId: this.id, loop: { $lte: loop - KEEP_LOOPS } });
  }

  async command(c: Command) {
    if (!this.leader || c.matchId !== this.id) return;
    if (c.action === 'pause') {
      this.pausedAt = Date.now();
      await this.set({ paused: true });
    }
    if (c.action === 'start') await this.set({ paused: false });
    if (c.action === 'speed') await this.set({ interval: Math.min(3000, Math.max(600, Number(c.value))) });
    if (c.action === 'force') {
      this.force = c.value as Force;
      this.next(0);
    }
    if (c.action === 'ball') {
      this.oneMore = true;
      this.next(0);
    }
  }
}
