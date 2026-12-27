import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type AnchorHTMLAttributes,
  type ReactNode,
} from 'react';
import { api, ApiError, hasToken, setToken, store, whenExpired } from './api.ts';

// ---- Page addresses ----
const listeners = new Set<() => void>();
const changed = () => listeners.forEach((f) => f());
addEventListener('popstate', changed);
export const usePath = () =>
  useSyncExternalStore(
    (f) => {
      listeners.add(f);
      return () => listeners.delete(f);
    },
    () => location.pathname,
  );
export function go(to: string) {
  if (to === location.pathname) return scrollTo(0, 0);
  history.pushState(null, '', to);
  changed();
  scrollTo(0, 0);
}
export function A({ href, onClick, ...p }: AnchorHTMLAttributes<HTMLAnchorElement> & { href: string }) {
  return (
    <a
      href={href}
      {...p}
      onClick={(e) => {
        onClick?.(e);
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return;
        e.preventDefault();
        go(href);
      }}
    />
  );
}
export function useTitle(t: string) {
  useEffect(() => {
    document.title = t ? `${t} | Krikbuzz Live` : 'Krikbuzz Live';
  }, [t]);
}

// ---- Loading data ----
export function useData<T>(path: string | null, every = 0) {
  const [s, set] = useState<{ path: string | null; data: T | null; error: string }>({ path, data: null, error: '' });
  const load = useCallback(async () => {
    if (!path) return;
    try {
      const data = await api<T>(path);
      set({ path, data, error: '' });
    } catch (e) {
      set((o) => ({ path, data: o.path === path ? o.data : null, error: (e as Error).message }));
    }
  }, [path]);
  useEffect(() => {
    void load();
    if (!every) return;
    const t = setInterval(() => {
      if (!document.hidden) void load();
    }, every);
    return () => clearInterval(t);
  }, [load, every]);
  const mine = s.path === path;
  return { data: mine ? s.data : null, error: mine ? s.error : '', reload: load };
}
export function useMedia(q: string) {
  return useSyncExternalStore(
    (f) => {
      const m = matchMedia(q);
      m.addEventListener('change', f);
      return () => m.removeEventListener('change', f);
    },
    () => matchMedia(q).matches,
  );
}
export function useNow(ms: number) {
  const [n, set] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => set(Date.now()), ms);
    return () => clearInterval(t);
  }, [ms]);
  return n;
}

// ---- Settings, kept on this device ----
export type Lang = 'en' | 'hi' | 'hg'; // English, Hindi, Hinglish
/** night: the stadium under floodlights. replays: an instant replay after each wicket and six. caller: the commentator calls the big moments out loud. */
export interface Settings {
  view: '3d' | '2d' | 'off' | 'auto';
  sound: boolean;
  speak: boolean;
  lang: Lang;
  cam: 'tv' | 'bowler' | 'side' | 'stump' | 'top';
  night: boolean;
  replays: boolean;
  caller: boolean;
}
let settings: Settings = {
  view: 'auto',
  sound: false,
  speak: false,
  lang: 'en',
  cam: 'tv',
  night: false,
  replays: true,
  caller: false,
  ...store.get('kb:settings', {}),
};
/** The line in the chosen language. Old balls have no Hinglish line, so they fall back to English. */
export const lineIn = (l: { en: string; hi: string; hg?: string }, lang: Lang) =>
  lang === 'hg' ? (l.hg ?? l.en) : l[lang];
const subs = new Set<() => void>();
export const saveSettings = (c: Partial<Settings>) => {
  settings = { ...settings, ...c };
  store.set('kb:settings', settings);
  subs.forEach((f) => f());
};
export const useSettings = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => settings,
  );

// ---- Who is logged in ----
export interface User {
  id: string;
  name: string;
  email: string;
  role: 'fan' | 'admin';
  google?: boolean;
  hasPassword?: boolean;
  since?: number;
}
export interface SiteConfig {
  contactEmail: string;
  googleClientId: string | null;
  pushKey: string;
  seasonsReady: boolean;
  seasons: string[];
}
interface Session {
  user: User | null;
  ready: boolean;
  config: SiteConfig | null;
  ask(reason?: string): void;
  asking: string | null;
  close(): void;
  enter(r: { token: string; user: User }): void;
  update(u: User): void;
  leave(): void;
  say(text: string): void;
  toast: string;
}
const Ctx = createContext<Session>(null!);
export const useSession = () => useContext(Ctx);
export function SessionProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(() => (hasToken() ? store.get<User | null>('kb:user', null) : null)),
    [ready, setReady] = useState(!hasToken()),
    [asking, setAsking] = useState<string | null>(null),
    [toast, setToast] = useState('');
  const [config, setConfig] = useState<SiteConfig | null>(null),
    timer = useRef(0);
  const say = useCallback((t: string) => {
    setToast(t);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(''), 4500);
  }, []);
  const leave = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);
  useEffect(() => store.set('kb:user', user), [user]); // so a page opened offline still knows who you are
  useEffect(() => {
    whenExpired(() => {
      setUser(null);
      say('You have been logged out. Please log in again.');
    });
    api<SiteConfig>('/config')
      .then(setConfig)
      .catch(() => {});
    if (hasToken())
      api('/me')
        .then((r) => setUser(r.user))
        .catch((e) => {
          if (e instanceof ApiError && e.status === 401) setUser(null);
        })
        .finally(() => setReady(true));
  }, [say]);
  return (
    <Ctx.Provider
      value={{
        user,
        ready,
        config,
        asking,
        toast,
        say,
        leave,
        update: setUser,
        ask: (r = '') => setAsking(r),
        close: () => setAsking(null),
        enter: (r) => {
          setToken(r.token);
          setUser(r.user);
          setAsking(null);
          say(`Welcome, ${r.user.name}.`);
        },
      }}
    >
      {children}
    </Ctx.Provider>
  );
}
