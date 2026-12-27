import { useState } from 'react';
import { api } from '../lib/api.ts';
import { useSession } from '../lib/hooks.tsx';
import type { MatchState } from '../lib/useMatch.ts';

export function Admin({ m }: { m: MatchState }) {
  const { say } = useSession(),
    [speed, setSpeed] = useState(m.match!.interval);
  const run = async (body: object, text: string) => {
    try {
      await api(`/matches/${m.id}/simulate`, 'POST', body);
      say(text);
    } catch (e) {
      say((e as Error).message);
    }
  };
  return (
    <section className="panel p-4" aria-label="Match controls">
      <h2>Match controls</h2>
      <p className="text-soft">
        Only admins can see this.
        {m.delay !== null && (
          <>
            {' '}
            Ball delay to this browser: <b className="num">{m.delay} ms</b>.
          </>
        )}
      </p>
      <div className="flex flex-wrap gap-2 mt-3">
        {m.match!.paused ? (
          <button
            type="button"
            className="btn btn-main"
            onClick={() => run({ action: 'start' }, 'The match is running.')}
          >
            Start
          </button>
        ) : (
          <button
            type="button"
            className="btn btn-main"
            onClick={() => run({ action: 'pause' }, 'The match is paused. It starts again by itself after 2 minutes.')}
          >
            Pause
          </button>
        )}
        {(['six', 'four', 'wicket', 'dot', 'wide'] as const).map((v) => (
          <button
            key={v}
            type="button"
            className="btn"
            onClick={() => run({ action: 'force', value: v }, `Next ball: ${v}.`)}
          >
            {v[0].toUpperCase() + v.slice(1)}
          </button>
        ))}
      </div>
      <label className="block mt-3">
        Seconds between balls: <b className="num">{(speed / 1000).toFixed(1)}</b>
        <input
          type="range"
          className="block w-full"
          min={600}
          max={3000}
          step={200}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          onPointerUp={() => run({ action: 'speed', value: speed }, 'Speed changed.')}
          onKeyUp={() => run({ action: 'speed', value: speed }, 'Speed changed.')}
        />
      </label>
    </section>
  );
}
