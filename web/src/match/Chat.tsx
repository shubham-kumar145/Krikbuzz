import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/hooks.tsx';
import type { MatchState } from '../lib/useMatch.ts';
import { Icon } from '../ui/art.tsx';
import { clock, Empty } from '../ui/ui.tsx';

export function Chat({ m }: { m: MatchState }) {
  const { user, ask } = useSession(),
    [text, setText] = useState(''),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false);
  const box = useRef<HTMLDivElement>(null),
    stick = useRef(true);
  useEffect(() => {
    const b = box.current;
    if (b && stick.current) b.scrollTop = b.scrollHeight;
  }, [m.messages]);
  const send = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return ask('Log in to join the chat.');
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setError('');
    try {
      await api(`/matches/${m.id}/chat`, 'POST', { text: t });
      setText('');
      stick.current = true;
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex flex-col">
      <div
        ref={box}
        onScroll={(e) => {
          const b = e.currentTarget;
          stick.current = b.scrollHeight - b.scrollTop - b.clientHeight < 60;
        }}
        tabIndex={0}
        role="log"
        aria-label="Fan chat"
        className="h-[46dvh] min-h-72 overflow-y-auto px-4 py-3 space-y-3 focus-visible:-outline-offset-3"
      >
        {!m.messages.length && (
          <Empty>
            No messages yet. Say hello to the other fans. Chat is only for this match and is cleared when it ends.
          </Empty>
        )}
        {m.messages.map((x) => {
          const me = x.userId === user?.id;
          return (
            <div key={x.id} className={`max-w-[85%] w-fit ${me ? 'ml-auto' : ''}`}>
              <p className="text-[0.88rem] text-soft">
                {me ? 'You' : x.name}, <time dateTime={new Date(x.at).toISOString()}>{clock(x.at)}</time>
              </p>
              <p
                className={`px-3 py-2 rounded-lg wrap-anywhere ${me ? 'bg-leaf text-white rounded-tr-none' : 'bg-raised rounded-tl-none'}`}
              >
                {x.text}
              </p>
            </div>
          );
        })}
      </div>
      <form onSubmit={send} className="p-3 border-t border-edge">
        <label htmlFor="chat-text" className="sr-only">
          Message
        </label>
        <div className="flex gap-2">
          <input
            id="chat-text"
            className="field"
            value={text}
            maxLength={300}
            onChange={(e) => setText(e.target.value)}
            placeholder={user ? 'Write a message' : 'Log in to write a message'}
            autoComplete="off"
            enterKeyHint="send"
          />
          <button className="btn btn-main" disabled={busy} aria-label="Send">
            <Icon name="send" />
          </button>
        </div>
        <p aria-live="polite" className={`mt-2 text-[0.92rem] ${error ? 'text-alarm' : 'text-soft'}`}>
          {error || 'Be kind. Abusive messages are blocked. Chat is deleted when the match ends.'}
        </p>
      </form>
    </div>
  );
}
