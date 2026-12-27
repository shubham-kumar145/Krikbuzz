import { useEffect, useRef, useState, type FormEvent } from 'react';
import { api } from '../lib/api.ts';
import { A, useSession } from '../lib/hooks.tsx';
import { Dialog } from './ui.tsx';

declare global {
  interface Window {
    google?: { accounts: { id: { initialize(o: object): void; renderButton(el: HTMLElement, o: object): void } } };
  }
}
let gsi: Promise<void> | null = null;
const loadGoogle = () =>
  (gsi ??= new Promise<void>((ok, fail) => {
    const s = document.createElement('script');
    s.src = 'https://accounts.google.com/gsi/client';
    s.async = true;
    s.onload = () => ok();
    s.onerror = () => {
      gsi = null;
      fail(new Error('Google sign-in could not load.'));
    };
    document.head.append(s);
  }));

/** Google's own "Continue with Google" button. It only shows when the server has a Google client ID. */
export function GoogleButton({ onError }: { onError(text: string): void }) {
  const { config, enter } = useSession(),
    box = useRef<HTMLDivElement>(null),
    id = config?.googleClientId;
  useEffect(() => {
    if (!id || !box.current) return;
    let gone = false;
    loadGoogle()
      .then(() => {
        if (gone || !box.current || !window.google) return;
        window.google.accounts.id.initialize({
          client_id: id,
          callback: async (r: { credential: string }) => {
            try {
              enter(await api('/auth/google', 'POST', { credential: r.credential }));
            } catch (e) {
              onError((e as Error).message);
            }
          },
        });
        window.google.accounts.id.renderButton(box.current, {
          theme: 'outline',
          size: 'large',
          shape: 'pill',
          text: 'continue_with',
          width: Math.min(360, box.current.clientWidth || 320),
        });
      })
      .catch((e) => onError(e.message));
    return () => {
      gone = true;
    };
  }, [id]);
  if (!id) return null;
  return <div ref={box} className="min-h-11 flex justify-center" />;
}

export function LoginDialog() {
  const { asking, close, enter, config } = useSession(),
    [mode, setMode] = useState<'login' | 'signup'>('login'),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [see, setSee] = useState(false),
    [pass, setPass] = useState(''),
    up = mode === 'signup';
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const f = new FormData(e.currentTarget);
    setBusy(true);
    setError('');
    try {
      enter(
        await api(`/auth/${mode}`, 'POST', {
          email: f.get('email'),
          password: f.get('password'),
          ...(up ? { name: f.get('name'), acceptTerms: f.get('terms') === 'on' } : {}),
        }),
      );
      setPass('');
    } catch (x) {
      setError((x as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const strength = !pass
    ? 0
    : Math.min(
        4,
        (pass.length >= 8 ? 1 : 0) +
          (pass.length >= 12 ? 1 : 0) +
          (/[A-Z]/.test(pass) && /[a-z]/.test(pass) ? 1 : 0) +
          (/\d|[^\w]/.test(pass) ? 1 : 0),
      );
  const switchTo = (m: 'login' | 'signup') => {
    setMode(m);
    setError('');
    setPass('');
  };
  return (
    <Dialog
      open={asking !== null}
      onClose={() => {
        close();
        setError('');
      }}
      title={up ? 'Join Krikbuzz Live' : 'Welcome back'}
    >
      <p className="-mt-2 mb-4 text-soft">
        {asking ||
          (up
            ? 'Predict overs, chat with fans and play in leagues with friends.'
            : 'Log in to predict, chat and climb the leaderboard.')}
      </p>
      <div
        role="tablist"
        aria-label="Account"
        className="grid grid-cols-2 rounded-full bg-plate ring-1 ring-edge p-1 mb-5"
      >
        {(['login', 'signup'] as const).map((m) => (
          <button
            key={m}
            type="button"
            role="tab"
            aria-selected={mode === m}
            onClick={() => switchTo(m)}
            className={`min-h-10 rounded-full font-semibold ${mode === m ? 'bg-white shadow text-leaf' : 'text-soft hover:text-chalk'}`}
          >
            {m === 'login' ? 'Log in' : 'Sign up'}
          </button>
        ))}
      </div>
      {config?.googleClientId && (
        <>
          <GoogleButton onError={setError} />
          {up && (
            <p className="text-center text-soft text-[0.85rem] mt-2">
              By continuing with Google you agree to the{' '}
              <A className="link" href="/terms" onClick={close}>
                terms
              </A>{' '}
              and the{' '}
              <A className="link" href="/privacy" onClick={close}>
                privacy policy
              </A>
              .
            </p>
          )}
          <p className="flex items-center gap-3 my-4 text-soft text-sm" aria-hidden="true">
            <span className="h-px grow bg-edge" />
            or with email
            <span className="h-px grow bg-edge" />
          </p>
        </>
      )}
      <form onSubmit={submit} className="grid gap-4">
        {up && (
          <label className="grid gap-1 font-medium">
            Your name
            <input
              className="field"
              name="name"
              required
              minLength={2}
              maxLength={40}
              autoComplete="nickname"
              placeholder="What other fans will see"
            />
          </label>
        )}
        <label className="grid gap-1 font-medium">
          Email
          <input
            className="field"
            name="email"
            type="email"
            required
            maxLength={254}
            autoComplete="email"
            placeholder="you@example.com"
          />
        </label>
        <label className="grid gap-1 font-medium">
          Password
          <span className="relative">
            <input
              className="field !pr-20"
              name="password"
              type={see ? 'text' : 'password'}
              required
              minLength={up ? 8 : 1}
              maxLength={128}
              value={pass}
              onChange={(e) => setPass(e.target.value)}
              autoComplete={up ? 'new-password' : 'current-password'}
            />
            <button
              type="button"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 px-3 py-1.5 rounded-md text-sm font-semibold text-leaf hover:bg-raised"
              onClick={() => setSee(!see)}
              aria-pressed={see}
            >
              {see ? 'Hide' : 'Show'}
            </button>
          </span>
          {up && (
            <span className="grid gap-1 font-normal">
              <span className="grid grid-cols-4 gap-1" aria-hidden="true">
                {[1, 2, 3, 4].map((i) => (
                  <span
                    key={i}
                    className={`h-1.5 rounded-full ${strength >= i ? ['bg-ball', 'bg-amber-500', 'bg-lime-500', 'bg-leaf'][strength - 1] : 'bg-edge'}`}
                  />
                ))}
              </span>
              <span className="text-soft text-[0.9rem]">
                {pass.length < 8
                  ? 'Use at least 8 characters.'
                  : ['', 'Weak', 'Okay', 'Good', 'Strong'][strength] + ' password.'}
              </span>
            </span>
          )}
        </label>
        {up && (
          <label className="flex gap-3 items-start">
            <input type="checkbox" name="terms" required className="mt-1 size-5 accent-leaf shrink-0" />
            <span>
              I agree to the{' '}
              <A className="link" href="/terms" onClick={close}>
                terms and conditions
              </A>{' '}
              and have read the{' '}
              <A className="link" href="/privacy" onClick={close}>
                privacy policy
              </A>
              .
            </span>
          </label>
        )}
        {error && (
          <p role="alert" className="rounded-lg bg-red-50 ring-1 ring-red-200 text-alarm px-3 py-2">
            {error}
          </p>
        )}
        <button className="btn btn-main !min-h-12 text-[1.05rem]" disabled={busy}>
          {busy ? 'Please wait…' : up ? 'Create my account' : 'Log in'}
        </button>
      </form>
      <p className="mt-4 text-center text-soft">
        {up ? 'Already have an account?' : 'New to Krikbuzz Live?'}{' '}
        <button type="button" className="link min-h-11 font-semibold" onClick={() => switchTo(up ? 'login' : 'signup')}>
          {up ? 'Log in' : 'Create an account'}
        </button>
      </p>
    </Dialog>
  );
}
export const Mail = ({ className = 'link' }: { className?: string }) => {
  const e = useSession().config?.contactEmail;
  return e ? (
    <a className={className} href={`mailto:${e}`}>
      {e}
    </a>
  ) : null;
};
