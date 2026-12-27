// Everything the match page needs: loads the match, stays connected, and gets missed balls back after a break.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { scorecard } from '../../../shared/scoring.ts';
import type { Ball, Bucket, MatchInfo, Summary } from '../../../shared/types.ts';
import { api, ApiError, store } from './api.ts';

export interface ChatMessage {
  id: string;
  userId: string;
  name: string;
  text: string;
  at: number;
}
export interface Missed {
  balls: number;
  runs: number;
  wickets: number;
}
export interface VoteCounts {
  win: Record<string, number>;
  potm: { id: string; votes: number }[];
  total: { win: number; potm: number };
}
/** Emoji reactions, by position. The server only counts positions 0 to 5. */
export const REACTIONS = ['🔥', '👏', '😮', '😂', '💔', '🏏'] as const;
export type Link = 'loading' | 'live' | 'reconnecting' | 'offline' | 'done';
interface Saved {
  match: MatchInfo;
  balls: Ball[];
  at: number;
}
const byLoop = (list: Ball[]) => {
  const loop = list.at(-1)?.loop;
  return list.filter((b) => b.loop === loop);
};

export function useMatch(id: string) {
  const [match, setMatch] = useState<MatchInfo | null>(null),
    [balls, setBalls] = useState<Ball[]>([]),
    [link, setLink] = useState<Link>('loading'),
    [error, setError] = useState('');
  const [summaries, setSummaries] = useState<Summary[]>([]),
    [messages, setMessages] = useState<ChatMessage[]>([]),
    [shares, setShares] = useState<{ innings: number; over: number; shares: Record<Bucket, number> } | null>(null);
  const [votes, setVotes] = useState<VoteCounts | null>(null),
    onReactRef = useRef(new Set<(r: number[]) => void>());
  const [fans, setFans] = useState(0),
    [delay, setDelay] = useState<number | null>(null),
    [missed, setMissed] = useState<Missed | null>(null),
    [scored, setScored] = useState(0),
    [savedAt, setSavedAt] = useState(0);
  const sock = useRef<WebSocket | null>(null),
    all = useRef<Ball[]>([]),
    onLive = useRef(new Set<(b: Ball) => void>()),
    onCheer = useRef(new Set<(n: number) => void>()),
    matchRef = useRef<MatchInfo | null>(null);

  useEffect(() => {
    let dead = false,
      tries = 0,
      timer = 0,
      flush = 0,
      ping = 0,
      offset = 0,
      synced = false,
      catchUpTo = 0,
      seenSeq = 0,
      sleptAt = 0;
    const key = `kb:match:${id}`;
    all.current = [];
    setMatch(null);
    setBalls([]);
    setLink('loading');
    setError('');
    setMissed(null);
    setMessages([]);
    setSummaries([]);
    setDelay(null);
    const put = (m: MatchInfo) => {
      matchRef.current = m;
      setMatch(m);
    };
    const show = () => {
      if (!flush)
        flush = window.setTimeout(() => {
          flush = 0;
          if (!dead) setBalls(all.current.slice());
        }, 16);
    };
    const tellMissed = (from: number) => {
      const l = all.current.filter((b) => b.seq > from);
      if (from <= 0 || l.length < 5) return;
      setMissed({
        balls: l.length,
        runs: l.reduce((s, b) => s + b.runs, 0),
        wickets: l.filter((b) => b.wicket).length,
      });
    };
    const add = (b: Ball) => {
      const last = all.current.at(-1);
      if (last && b.seq <= last.seq) return; // never show a ball twice
      if (last && b.loop !== last.loop) {
        all.current = [];
        setSummaries([]);
        setShares(null);
      } // a new match has started
      all.current.push(b);
      show();
      if (b.seq === catchUpTo) {
        tellMissed(seenSeq);
        catchUpTo = 0;
      }
      if (b.seq > catchUpTo && !document.hidden) {
        if (synced) setDelay(Math.max(1, Math.round(Date.now() + offset - b.at)));
        onLive.current.forEach((f) => f(b));
      }
    };
    const load = async () => {
      const r = await api<{ match: MatchInfo; summaries: Summary[]; fans: number }>(`/matches/${id}`);
      if (dead) return;
      put(r.match);
      setSummaries(r.summaries);
      setFans(r.fans);
      const from = Math.max(all.current.at(-1)?.seq ?? 0, r.match.loopStartSeq - 1);
      const list = (await api<{ balls: Ball[] }>(`/matches/${id}/balls?since=${from}`)).balls;
      if (dead) return;
      const old = store.get<number>(`kb:seen:${id}`, 0);
      all.current = byLoop([...all.current, ...list.filter((b) => b.seq > from)]);
      show();
      if (old >= r.match.loopStartSeq && !sleptAt) tellMissed(old);
      if (r.match.status === 'completed') {
        setLink('done');
        return;
      }
      if (r.match.status === 'live')
        api<{ messages: ChatMessage[] }>(`/matches/${id}/chat`)
          .then((c) => {
            if (!dead) setMessages(c.messages);
          })
          .catch(() => {});
      connect();
    };
    const connect = () => {
      if (dead || (sock.current && sock.current.readyState <= 1)) return;
      const last = all.current.at(-1)?.seq ?? 0;
      const ws = new WebSocket(
        `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws?matchId=${encodeURIComponent(id)}&since=${last || Math.max(0, (matchRef.current?.loopStartSeq ?? 1) - 1)}`,
      );
      sock.current = ws;
      let first = true,
        heard = Date.now();
      ws.onmessage = (e) => {
        heard = Date.now();
        const m = JSON.parse(e.data);
        switch (m.type) {
          case 'ball':
            add(m);
            break;
          case 'hello':
            tries = 0;
            setLink('live');
            if (first && m.lastSeq > last) {
              seenSeq = last;
              catchUpTo = m.lastSeq;
            }
            first = false;
            ws.send(JSON.stringify({ type: 'ping', t: Date.now() }));
            break;
          case 'pong': {
            const now = Date.now();
            offset = m.now - (m.t + now) / 2;
            synced = true;
            break;
          }
          case 'commentary': {
            const l = new Map<number, Ball['line']>(
              m.lines.map((x: { seq: number; line: Ball['line'] }) => [x.seq, x.line]),
            );
            all.current = all.current.map((b) => (l.has(b.seq) ? { ...b, line: l.get(b.seq)! } : b));
            show();
            break;
          }
          case 'match':
            put(m.match);
            if (m.match.status === 'completed') setLink('done');
            break;
          case 'chat-clear':
            setMessages([]);
            break;
          case 'chat':
            setMessages((x) => (x.some((y) => y.id === m.message.id) ? x : [...x.slice(-99), m.message]));
            break;
          case 'summary':
            setSummaries((x) =>
              [...x.filter((s) => s.innings !== m.summary.innings && s.loop === m.summary.loop), m.summary].sort(
                (a, b) => a.innings - b.innings,
              ),
            );
            break;
          case 'shares':
            setShares(m);
            break;
          case 'over':
            setScored((n) => n + 1);
            break;
          case 'crowd':
            setFans(m.fans);
            onCheer.current.forEach((f) => f(m.cheers));
            if (m.reacts?.some(Boolean)) onReactRef.current.forEach((f) => f(m.reacts));
            break;
          case 'votes':
            setVotes(m.counts);
            break;
        }
      };
      ping = window.setInterval(() => {
        if (ws.readyState === 1) ws.send(JSON.stringify({ type: 'ping', t: Date.now() }));
        if (Date.now() - heard > 12_000) ws.close(); // the line is dead even if the browser has not noticed
      }, 5000);
      ws.onclose = () => {
        clearInterval(ping);
        if (dead || sock.current !== ws) return;
        sock.current = null;
        if (matchRef.current?.status === 'completed') return;
        setLink(navigator.onLine ? 'reconnecting' : 'offline');
        setDelay(null);
        timer = window.setTimeout(connect, Math.min(8000, 400 * 2 ** tries++) * (0.7 + Math.random() * 0.6)); // spread out, so all fans don't return at once
      };
    };
    const start = () =>
      load().catch((e) => {
        if (dead) return;
        if (e instanceof ApiError && e.status === 404) return setError(e.message);
        const s = store.get<Saved | null>(key, null);
        if (s && !all.current.length) {
          put(s.match);
          all.current = s.balls;
          setBalls(s.balls);
          setSavedAt(s.at);
        }
        if (s || all.current.length) setLink('offline');
        else setError(e.message);
        timer = window.setTimeout(start, 4000);
      });
    void start();

    const online = () => {
      clearTimeout(timer);
      tries = 0;
      if (matchRef.current && all.current.length) connect();
      else void start();
    };
    const offline = () => {
      setLink('offline');
      sock.current?.close();
    };
    const vis = () => {
      const last = all.current.at(-1)?.seq ?? 0;
      if (document.hidden) {
        sleptAt = Date.now();
        seenSeq = last;
        store.set(`kb:seen:${id}`, last);
        save();
      } else {
        if (Date.now() - sleptAt > 15_000 && !catchUpTo) tellMissed(seenSeq);
        if (matchRef.current?.status !== 'completed') connect();
      }
    };
    const save = () => {
      const m = matchRef.current;
      if (m && all.current.length) {
        store.set(key, { match: m, balls: all.current, at: Date.now() } satisfies Saved);
        store.set(`kb:seen:${id}`, all.current.at(-1)!.seq);
      }
    };
    const saver = window.setInterval(() => {
      if (!document.hidden) save();
    }, 10_000);
    addEventListener('online', online);
    addEventListener('offline', offline);
    addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', vis);
    return () => {
      dead = true;
      save();
      clearTimeout(timer);
      clearTimeout(flush);
      clearInterval(ping);
      clearInterval(saver);
      const s = sock.current;
      sock.current = null;
      s?.close();
      removeEventListener('online', online);
      removeEventListener('offline', offline);
      removeEventListener('pagehide', save);
      document.removeEventListener('visibilitychange', vis);
    };
  }, [id]);

  const card = useMemo(() => scorecard(balls), [balls]);
  const cheer = useCallback(() => {
    if (sock.current?.readyState === 1) sock.current.send('{"type":"cheer"}');
  }, []);
  const onBall = useCallback((f: (b: Ball) => void) => {
    onLive.current.add(f);
    return () => {
      onLive.current.delete(f);
    };
  }, []);
  const react = useCallback((e: number) => {
    if (sock.current?.readyState === 1) sock.current.send(JSON.stringify({ type: 'react', e }));
  }, []);
  const onReact = useCallback((f: (r: number[]) => void) => {
    onReactRef.current.add(f);
    return () => {
      onReactRef.current.delete(f);
    };
  }, []);
  const onCrowd = useCallback((f: (n: number) => void) => {
    onCheer.current.add(f);
    return () => {
      onCheer.current.delete(f);
    };
  }, []);
  return {
    id,
    match,
    balls,
    card,
    link,
    error,
    summaries,
    messages,
    shares,
    fans,
    delay,
    missed,
    clearMissed: () => setMissed(null),
    scored,
    savedAt,
    cheer,
    onBall,
    onCrowd,
    votes,
    setVotes,
    react,
    onReact,
  };
}
export type MatchState = ReturnType<typeof useMatch>;
