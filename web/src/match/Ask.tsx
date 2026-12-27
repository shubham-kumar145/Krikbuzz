import { useEffect, useRef, useState } from 'react';
import { ballLabel } from '../../../shared/scoring.ts';
import type { Ball } from '../../../shared/types.ts';
import { api } from '../lib/api.ts';
import { useSettings } from '../lib/hooks.tsx';
import { Icon } from '../ui/art.tsx';

interface Reply {
  answer: string;
  refused: boolean;
  by: 'ai' | 'code';
  proof: { label: string; value: string; seqs: number[] }[];
}
interface Item {
  id: number;
  q: string;
  r?: Reply;
  error?: string;
}
const IDEAS = [
  'What needs to happen?',
  'Who is the top scorer?',
  'Who has the most wickets?',
  'What was the biggest over?',
  'How many runs are needed?',
];
type Rec = {
  lang: string;
  onresult(e: { results: { transcript: string }[][] }): void;
  onend(): void;
  onerror(e: { error: string }): void;
  start(): void;
  stop(): void;
};

export function Ask({ id, balls, replay }: { id: string; balls: Ball[]; replay(b: Ball[]): void }) {
  const [items, setItems] = useState<Item[]>([]),
    [text, setText] = useState(''),
    [hearing, setHearing] = useState(false),
    [note, setNote] = useState(''),
    rec = useRef<Rec | null>(null),
    { lang } = useSettings();
  const Speech =
    (window as unknown as Record<string, new () => Rec>).SpeechRecognition ??
    (window as unknown as Record<string, new () => Rec>).webkitSpeechRecognition;
  useEffect(() => () => rec.current?.stop(), []);
  const busy = items.some((x) => !x.r && !x.error);
  const send = async (q: string) => {
    q = q.trim();
    if (q.length < 2 || busy) return;
    const n = Date.now();
    setText('');
    setNote('');
    setItems((l) => [{ id: n, q }, ...l].slice(0, 12));
    let add: Partial<Item>;
    try {
      add = { r: await api<Reply>(`/matches/${id}/ask`, 'POST', { question: q }) };
    } catch (e) {
      add = { error: (e as Error).message };
    }
    setItems((l) => l.map((x) => (x.id === n ? { ...x, ...add } : x)));
  };
  const listen = () => {
    if (hearing) return rec.current?.stop();
    const r = new Speech();
    rec.current = r;
    r.lang = lang === 'hi' ? 'hi-IN' : 'en-IN';
    r.onresult = (e) => {
      void send(e.results[0][0].transcript);
    };
    r.onend = () => setHearing(false);
    r.onerror = (e) => {
      setHearing(false);
      setNote(
        e.error === 'not-allowed'
          ? 'Allow the microphone in your browser to ask by voice.'
          : 'I could not hear that. Try again, or type it.',
      );
    };
    setHearing(true);
    setNote('Listening...');
    r.start();
  };
  return (
    <div className="p-4">
      <h2>Ask the match</h2>
      <p className="text-soft mt-1">Answers come only from this match's saved balls.</p>
      <form
        className="mt-3 flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send(text);
        }}
      >
        <label htmlFor="ask" className="sr-only">
          Your question
        </label>
        <input
          id="ask"
          className="field"
          value={text}
          maxLength={300}
          onChange={(e) => setText(e.target.value)}
          placeholder="Type your question"
          autoComplete="off"
        />
        {Speech && (
          <button
            type="button"
            className={`btn ${hearing ? 'btn-main' : ''}`}
            aria-pressed={hearing}
            aria-label="Ask by voice"
            onClick={listen}
          >
            <Icon name="mic" />
          </button>
        )}
        <button className="btn btn-main" disabled={busy}>
          Ask
        </button>
      </form>
      {note && (
        <p aria-live="polite" className="mt-2 text-soft">
          {note}
        </p>
      )}
      <div className="flex flex-wrap gap-2 mt-3">
        {IDEAS.map((q) => (
          <button key={q} type="button" className="btn btn-line !font-normal" disabled={busy} onClick={() => send(q)}>
            {q}
          </button>
        ))}
      </div>
      <ul className="mt-4 space-y-5" aria-live="polite">
        {items.map((x) => (
          <li key={x.id}>
            <p className="font-semibold">{x.q}</p>
            {x.error ? (
              <p className="text-alarm mt-1">{x.error}</p>
            ) : !x.r ? (
              <p className="text-soft mt-1 pulse">Looking through the balls</p>
            ) : (
              <>
                <p className="mt-1.5 bg-plate rounded-lg rounded-tl-none px-3.5 py-2.5 wrap-anywhere">{x.r.answer}</p>
                {x.r.proof.length > 0 && <Proof r={x.r} balls={balls} replay={replay} />}
              </>
            )}
          </li>
        ))}
      </ul>
    </div>
  );
}
function Proof({ r, balls, replay }: { r: Reply; balls: Ball[]; replay(b: Ball[]): void }) {
  const seqs = new Set(r.proof.flatMap((p) => p.seqs)),
    list = balls.filter((b) => seqs.has(b.seq));
  return (
    <details className="mt-1.5">
      <summary className="link min-h-11 inline-flex items-center cursor-pointer">Show the proof</summary>
      <dl className="grid grid-cols-[1fr_auto] gap-x-4 gap-y-1 num">
        {r.proof.map((p) => (
          <div key={p.label} className="contents">
            <dt className="text-soft">{p.label}</dt>
            <dd className="font-semibold text-right">{p.value}</dd>
          </div>
        ))}
      </dl>
      {list.length > 0 && (
        <>
          <p className="mt-2">
            Counted from {list.length} ball{list.length === 1 ? '' : 's'}. Tap one to watch it.
          </p>
          <div className="flex flex-wrap gap-1 mt-1.5 max-h-44 overflow-y-auto">
            {list.map((b) => (
              <button
                key={b.seq}
                type="button"
                onClick={() => replay([b])}
                className="num bg-raised hover:bg-edge rounded px-2 min-h-9 text-[0.92rem]"
                aria-label={`Innings ${b.innings}, ball ${ballLabel(b)}, watch`}
              >
                {ballLabel(b)}
              </button>
            ))}
          </div>
        </>
      )}
    </details>
  );
}
