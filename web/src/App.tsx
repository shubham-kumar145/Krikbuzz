import { lazy, Suspense, useEffect, useState } from 'react';
import { A, useMedia, usePath, useSession, useTitle } from './lib/hooks.tsx';
import { MatchPage } from './pages/Match.tsx';
import { Icon } from './ui/art.tsx';
import { LoginDialog, Mail } from './ui/Login.tsx';
import { setTheme, useTheme } from './lib/theme.ts';
import { Loading } from './ui/ui.tsx';

const from = <K extends string>(load: () => Promise<Record<K, React.ComponentType<any>>>, k: K) =>
  lazy(() => load().then((m) => ({ default: m[k] })));
const hub = () => import('./pages/Hub.tsx'),
  league = () => import('./pages/League.tsx'),
  account = () => import('./pages/Account.tsx'),
  legal = () => import('./pages/Legal.tsx');
const Matches = from(league, 'MatchesPage'),
  League = from(league, 'LeaguePage'),
  Stats = from(league, 'StatsPage'),
  Teams = from(league, 'TeamsPage'),
  Team = from(league, 'TeamPage'),
  Player = from(league, 'PlayerPage'),
  Compare = from(league, 'ComparePage');
const Scores = from(hub, 'ScoresPage'),
  Schedule = from(hub, 'SchedulePage'),
  Series = from(hub, 'SeriesPage'),
  Points = from(hub, 'PointsPage'),
  Rankings = from(hub, 'RankingsPage');
const Account = from(account, 'AccountPage'),
  Status = from(account, 'StatusPage'),
  Terms = from(legal, 'TermsPage'),
  Privacy = from(legal, 'PrivacyPage');

const NAV = [
  ['/', 'Home', 'home'],
  ['/scores', 'Live Scores', 'live'],
  ['/schedule', 'Schedule', 'calendar'],
  ['/matches', 'Matches', 'matches'],
  ['/teams', 'Teams', 'teams'],
  ['/rankings', 'Rankings', 'rank'],
  ['/series', 'Series', 'league'],
  ['/points', 'Points', 'table'],
  ['/stats', 'Stats', 'stats'],
] as const;
const PHONE = [
  ['/', 'Home', 'home'],
  ['/scores', 'Scores', 'live'],
  ['/matches', 'Matches', 'matches'],
  ['/points', 'Points', 'table'],
] as const;
function Page({ path }: { path: string }) {
  const [, a, b] = path.split('/').map((x) => {
    try {
      return decodeURIComponent(x);
    } catch {
      return x;
    }
  });
  switch (a) {
    case '':
      return <MatchPage key="demo" id="demo" />;
    case 'match':
      return <MatchPage key={b} id={b ?? ''} />;
    case 'matches':
      return <Matches />;
    case 'league':
      return <League />;
    case 'stats':
      return <Stats />;
    case 'teams':
      return <Teams />;
    case 'scores':
      return <Scores />;
    case 'schedule':
      return <Schedule />;
    case 'series':
      return <Series />;
    case 'points':
      return <Points />;
    case 'rankings':
      return <Rankings />;
    case 'team':
      return <Team key={b} id={b} />;
    case 'player':
      return <Player key={b} id={b} />;
    case 'compare':
      return <Compare />;
    case 'account':
      return <Account />;
    case 'status':
      return <Status />;
    case 'terms':
      return <Terms />;
    case 'privacy':
      return <Privacy />;
    default:
      return <NotFound />;
  }
}
function NotFound() {
  useTitle('Page not found');
  return (
    <section className="panel p-8 max-w-xl">
      <h1>Page not found</h1>
      <p className="mt-3">This page does not exist, or the link is wrong.</p>
      <A href="/" className="btn btn-main mt-5">
        Go to the live match
      </A>
    </section>
  );
}

export function App() {
  const path = usePath(),
    { user, ask, toast } = useSession(),
    wide = useMedia('(min-width: 768px)'),
    full = useMedia('(min-width: 1280px)'),
    [menu, setMenu] = useState(false);
  useEffect(() => {
    document.getElementById('main')?.focus({ preventScroll: true });
    setMenu(false);
  }, [path]);
  useEffect(() => {
    if (!menu) return;
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenu(false);
    };
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, [menu]);
  const on = (p: string) =>
    p === '/'
      ? path === '/' || path === '/match/demo'
      : path.startsWith(p) ||
        (p === '/teams' && /^\/(team|player)\b/.test(path)) ||
        (p === '/stats' && /^\/compare\b/.test(path)) ||
        (p === '/series' && path.startsWith('/league')) ||
        (p === '/matches' && /^\/match\/(?!demo)/.test(path));
  const home = path === '/' || path.startsWith('/match/');
  return (
    <div className="min-h-dvh flex flex-col">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-2 focus:left-2 btn btn-main"
      >
        Skip to the page
      </a>
      <header className="glass sticky top-0 z-30 border-b border-edge/80 shadow-[0_4px_20px_-12px_rgb(16_48_31/.35)]">
        <div className="max-w-[88rem] mx-auto px-3 sm:px-4 h-15 flex items-center gap-2 sm:gap-4 min-w-0">
          <A
            href="/"
            className="flex items-center gap-2 sm:gap-2.5 font-board font-extrabold text-[1.4rem] sm:text-[1.6rem] leading-none whitespace-nowrap shrink-0 tracking-wide"
          >
            <img src="/icon.svg" alt="" className="size-7 sm:size-8 rounded-lg shadow" />
            <span>
              KRIKBUZZ
              <span className="max-[359px]:hidden bg-gradient-to-r from-leaf to-info bg-clip-text text-transparent">
                {' '}
                LIVE
              </span>
            </span>
          </A>
          {full && (
            <nav aria-label="Main" className="flex gap-0.5 ml-2">
              {NAV.map(([h, t]) => (
                <A
                  key={h}
                  href={h}
                  aria-current={on(h) ? 'page' : undefined}
                  className={`px-2.5 2xl:px-3 min-h-10 inline-flex items-center rounded-lg font-semibold text-[0.97rem] whitespace-nowrap transition-colors ${on(h) ? 'bg-[color-mix(in_srgb,var(--color-leaf)_14%,transparent)] text-leaf' : 'text-chalk/80 hover:bg-raised hover:text-chalk'}`}
                >
                  {t}
                </A>
              ))}
            </nav>
          )}
          <ThemeSwitch />
          {!home && (
            <A href="/" className="btn btn-main !min-h-10 !rounded-xl !px-3.5 shrink-0 max-[1439px]:hidden">
              <span className="size-2 rounded-full bg-white pulse" aria-hidden="true" />
              Watch live
            </A>
          )}
          <div className="shrink-0">
            {user ? (
              <A
                href="/account"
                aria-label={`Your account: ${user.name}`}
                className="btn btn-line max-sm:!px-2.5 !rounded-xl"
              >
                <Icon name="me" />
                <span className="max-w-32 truncate max-sm:hidden xl:max-2xl:hidden">{user.name}</span>
              </A>
            ) : (
              <button
                type="button"
                className="btn btn-line max-sm:!px-3 !rounded-xl whitespace-nowrap"
                onClick={() => ask()}
              >
                Log in
              </button>
            )}
          </div>
          {!full && wide && (
            <button
              type="button"
              aria-expanded={menu}
              aria-controls="site-menu"
              onClick={() => setMenu(!menu)}
              className="btn btn-line !rounded-xl shrink-0"
            >
              <Icon name={menu ? 'close' : 'menu'} />
              Menu
            </button>
          )}
        </div>
      </header>
      {menu && <SiteMenu on={on} close={() => setMenu(false)} />}
      <main
        id="main"
        tabIndex={-1}
        className="grow w-full max-w-[88rem] mx-auto px-3 sm:px-4 py-4 sm:py-6 !outline-none"
      >
        <Suspense
          fallback={
            <div className="panel">
              <Loading />
            </div>
          }
        >
          <Page path={path} />
        </Suspense>
      </main>
      <footer className="border-t border-edge mt-10 pb-24 md:pb-8 glass">
        <div className="max-w-[88rem] mx-auto px-4 pt-7 grid gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
          <div>
            <p className="font-board font-extrabold text-2xl">Krikbuzz Live</p>
            <p className="text-soft mt-1 max-w-[46ch]">
              A hackathon project. All matches, teams and players here are made up. No betting, no prizes.
            </p>
          </div>
          <div>
            <h2 className="!text-xl">Contact</h2>
            <p className="mt-1.5">
              <Mail className="link inline-block py-1.5 wrap-anywhere" />
            </p>
          </div>
          <nav aria-label="Legal and status">
            <h2 className="!text-xl">About this site</h2>
            <ul className="mt-1.5">
              {[
                ['/terms', 'Terms and conditions'],
                ['/privacy', 'Privacy policy'],
                ['/status', 'Live status'],
              ].map(([h, t]) => (
                <li key={h}>
                  <A href={h} className="link inline-block py-1.5">
                    {t}
                  </A>
                </li>
              ))}
            </ul>
          </nav>
        </div>
      </footer>
      {!wide && (
        <nav
          aria-label="Main"
          className="glass fixed bottom-0 inset-x-0 z-30 border-t border-edge shadow-[0_-4px_16px_-8px_rgb(16_48_31/.2)] grid grid-cols-5 pb-[env(safe-area-inset-bottom)]"
        >
          {PHONE.map(([h, t, i]) => (
            <A
              key={h}
              href={h}
              aria-current={on(h) ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 h-15 text-[0.8rem] font-medium focus-visible:-outline-offset-3 ${on(h) ? 'text-leaf font-semibold' : 'text-soft'}`}
            >
              <Icon name={i} className="size-6" />
              {t}
            </A>
          ))}
          <button
            type="button"
            aria-expanded={menu}
            aria-controls="site-menu"
            onClick={() => setMenu(!menu)}
            className={`flex flex-col items-center justify-center gap-0.5 h-15 text-[0.8rem] font-medium ${menu ? 'text-leaf font-semibold' : 'text-soft'}`}
          >
            <Icon name={menu ? 'close' : 'menu'} className="size-6" />
            More
          </button>
        </nav>
      )}
      <div
        role="status"
        aria-live="polite"
        className="fixed z-40 bottom-20 md:bottom-6 inset-x-4 flex justify-center pointer-events-none"
      >
        {toast && (
          <p
            key={toast}
            className="moment-in relative overflow-hidden bg-chalk text-white font-semibold px-4 py-3 rounded-lg shadow-xl max-w-lg"
          >
            {toast}
            <span
              aria-hidden="true"
              className="moment-timer absolute left-0 bottom-0 h-1 w-full origin-left bg-leaf"
              style={{ animationDuration: '4500ms' }}
            />
          </p>
        )}
      </div>
      <LoginDialog />
    </div>
  );
}

/** Every page, for screens too narrow for the full menu bar: drops down under the header, or up from the phone's bottom bar. */
function SiteMenu({ on, close }: { on(p: string): boolean; close(): void }) {
  return (
    <>
      <div className="fixed inset-0 z-20 bg-black/25 backdrop-blur-[2px]" onClick={close} aria-hidden="true" />
      <nav
        id="site-menu"
        aria-label="All pages"
        className="moment fixed z-30 inset-x-3 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] md:bottom-auto md:top-[4.25rem] md:left-auto md:right-4 md:w-[26rem] panel !bg-board p-3"
      >
        <ul className="grid grid-cols-3 gap-1.5">
          {[...NAV, ['/league', 'League', 'league'] as const, ['/account', 'You', 'me'] as const].map(([h, t, i]) => (
            <li key={h}>
              <A
                href={h}
                aria-current={on(h) && h !== '/league' ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-1 rounded-xl min-h-18 px-1 text-center text-[0.9rem] font-semibold ${on(h) && h !== '/league' ? 'mint' : 'hover:bg-raised'}`}
              >
                <Icon name={i} className="size-6" />
                {t}
              </A>
            </li>
          ))}
        </ul>
      </nav>
    </>
  );
}

/** Light or dark. Light is the default; the choice is kept on this device. */
function ThemeSwitch() {
  const t = useTheme(),
    dark = t === 'dark';
  return (
    <button
      type="button"
      role="switch"
      aria-checked={dark}
      aria-label="Dark mode"
      title={dark ? 'Switch to light mode' : 'Switch to dark mode'}
      onClick={() => setTheme(dark ? 'light' : 'dark')}
      className="ml-auto relative inline-flex items-center h-10 w-10 sm:w-[4.6rem] rounded-full bg-plate ring-1 ring-edge hover:ring-leaf/40 transition-colors shrink-0"
    >
      <span
        className={`absolute top-1 size-8 rounded-full grid place-items-center shadow transition-transform duration-200 ${dark ? 'translate-x-1 sm:translate-x-[2.35rem] bg-[#1f3a5c] text-[#cfe0ff]' : 'translate-x-1 bg-[#ffd43b] text-[#7a4b00]'}`}
      >
        <Icon name={dark ? 'moon' : 'sun'} className="size-4.5" />
      </span>
      <Icon name="sun" className={`size-4 absolute left-3 text-soft max-sm:hidden ${dark ? '' : 'opacity-0'}`} />
      <Icon name="moon" className={`size-4 absolute right-3 text-soft max-sm:hidden ${dark ? 'opacity-0' : ''}`} />
    </button>
  );
}
