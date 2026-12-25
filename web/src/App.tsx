import { lazy, Suspense, useEffect } from 'react';
import { A, useMedia, usePath, useSession, useTitle } from './lib/hooks.tsx';
import { MatchPage } from './pages/Match.tsx';
import { Icon } from './ui/art.tsx';
import { LoginDialog, Mail } from './ui/Login.tsx';
import { setTheme, useTheme } from './lib/theme.ts';
import { Loading } from './ui/ui.tsx';

const from = <K extends string>(load: () => Promise<Record<K, React.ComponentType<any>>>, k: K) => lazy(() => load().then((m) => ({ default: m[k] })));
const league = () => import('./pages/League.tsx'), account = () => import('./pages/Account.tsx'), legal = () => import('./pages/Legal.tsx');
const Matches = from(league, 'MatchesPage'), League = from(league, 'LeaguePage'), Stats = from(league, 'StatsPage'), Teams = from(league, 'TeamsPage'), Team = from(league, 'TeamPage'), Player = from(league, 'PlayerPage'), Compare = from(league, 'ComparePage');
const Account = from(account, 'AccountPage'), Status = from(account, 'StatusPage'), Terms = from(legal, 'TermsPage'), Privacy = from(legal, 'PrivacyPage');

const NAV = [['/', 'Live', 'live'], ['/matches', 'Matches', 'matches'], ['/league', 'League', 'league'], ['/stats', 'Stats', 'stats'], ['/teams', 'Teams', 'teams']] as const;
function Page({ path }: { path: string }) {
  const [, a, b] = path.split('/').map((x) => { try { return decodeURIComponent(x); } catch { return x; } });
  switch (a) {
    case '': return <MatchPage key="demo" id="demo" />;
    case 'match': return <MatchPage key={b} id={b ?? ''} />;
    case 'matches': return <Matches />; case 'league': return <League />; case 'stats': return <Stats />; case 'teams': return <Teams />;
    case 'team': return <Team key={b} id={b} />; case 'player': return <Player key={b} id={b} />; case 'compare': return <Compare />;
    case 'account': return <Account />; case 'status': return <Status />; case 'terms': return <Terms />; case 'privacy': return <Privacy />;
    default: return <NotFound />;
  }
}
function NotFound() { useTitle('Page not found'); return <section className="panel p-8 max-w-xl"><h1>Page not found</h1><p className="mt-3">This page does not exist, or the link is wrong.</p><A href="/" className="btn btn-main mt-5">Go to the live match</A></section>; }

export function App() {
  const path = usePath(), { user, ask, toast } = useSession(), wide = useMedia('(min-width: 768px)');
  useEffect(() => { document.getElementById('main')?.focus({ preventScroll: true }); }, [path]);
  const on = (p: string) => (p === '/' ? path === '/' || path === '/match/demo' : path.startsWith(p) || (p === '/teams' && /^\/(team|player)\b/.test(path)) || (p === '/stats' && /^\/compare\b/.test(path)) || (p === '/matches' && /^\/match\/(?!demo)/.test(path)));
  const mobile = [...NAV, ['/account', 'You', 'me'] as const];
  return (
    <div className="min-h-dvh flex flex-col">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:z-50 focus:top-2 focus:left-2 btn btn-main">Skip to the page</a>
      <header className="band sticky top-0 z-30 shadow-[0_2px_12px_-4px_rgb(7_70_42/.45)]"><div className="max-w-[88rem] mx-auto px-3 sm:px-4 h-15 flex items-center gap-2 sm:gap-7 min-w-0">
        <A href="/" className="flex items-center gap-2 sm:gap-2.5 font-board font-extrabold text-[1.4rem] sm:text-[1.65rem] leading-none whitespace-nowrap shrink-0"><img src="/icon.svg" alt="" className="size-7 sm:size-8 rounded ring-2 ring-white/40" /><span>Krikbuzz<span className="max-[359px]:hidden"> Live</span></span></A>
        {wide && <nav aria-label="Main" className="flex gap-1">{NAV.map(([h, t]) => <A key={h} href={h} aria-current={on(h) ? 'page' : undefined} className={`px-3.5 min-h-10 inline-flex items-center rounded-full font-semibold ${on(h) ? 'bg-white text-deep' : 'text-white/85 hover:bg-white/12 hover:text-white'}`}>{t}</A>)}</nav>}
        <ThemeSwitch />
        <div className="shrink-0">{user ? <A href="/account" aria-label={`Your account: ${user.name}`} className="btn max-sm:!px-2.5 !bg-white/12 hover:!bg-white/20 !text-white ring-1 ring-white/30"><Icon name="me" /><span className="max-w-36 truncate max-sm:hidden">{user.name}</span></A> : <button type="button" className="btn max-sm:!px-3 !bg-white !text-deep hover:!bg-white/90 whitespace-nowrap" onClick={() => ask()}>Log in</button>}</div>
      </div></header>
      <main id="main" tabIndex={-1} className="grow w-full max-w-[88rem] mx-auto px-3 sm:px-4 py-4 sm:py-6 !outline-none"><Suspense fallback={<div className="panel"><Loading /></div>}><Page path={path} /></Suspense></main>
      <footer className="border-t border-edge mt-10 pb-24 md:pb-8 bg-white/70"><div className="max-w-[88rem] mx-auto px-4 pt-7 grid gap-6 md:grid-cols-[1.4fr_1fr_1fr]">
        <div><p className="font-board font-extrabold text-2xl">Krikbuzz Live</p><p className="text-soft mt-1 max-w-[46ch]">A hackathon project. All matches, teams and players here are made up. No betting, no prizes.</p></div>
        <div><h2 className="!text-xl">Contact</h2><p className="mt-1.5"><Mail className="link inline-block py-1.5 wrap-anywhere" /></p></div>
        <nav aria-label="Legal and status"><h2 className="!text-xl">About this site</h2><ul className="mt-1.5">{[['/terms', 'Terms and conditions'], ['/privacy', 'Privacy policy'], ['/status', 'Live status']].map(([h, t]) => <li key={h}><A href={h} className="link inline-block py-1.5">{t}</A></li>)}</ul></nav>
      </div></footer>
      {!wide && <nav aria-label="Main" className="fixed bottom-0 inset-x-0 z-30 bg-white border-t border-edge shadow-[0_-4px_16px_-8px_rgb(16_48_31/.2)] grid grid-cols-6 pb-[env(safe-area-inset-bottom)]">{mobile.map(([h, t, i]) => <A key={h} href={h} aria-current={on(h) ? 'page' : undefined} className={`flex flex-col items-center justify-center gap-0.5 h-15 text-[0.82rem] font-medium focus-visible:-outline-offset-3 ${on(h) ? 'text-leaf font-semibold' : 'text-soft'}`}><Icon name={i} className="size-6" />{t}</A>)}</nav>}
      <div role="status" aria-live="polite" className="fixed z-40 bottom-20 md:bottom-6 inset-x-4 flex justify-center pointer-events-none">{toast && <p key={toast} className="moment-in relative overflow-hidden bg-chalk text-white font-semibold px-4 py-3 rounded-lg shadow-xl max-w-lg">{toast}<span aria-hidden="true" className="moment-timer absolute left-0 bottom-0 h-1 w-full origin-left bg-leaf" style={{ animationDuration: '4500ms' }} /></p>}</div>
      <LoginDialog />
    </div>
  );
}

/** Light or dark. Light is the default; the choice is kept on this device. */
function ThemeSwitch() {
  const t = useTheme(), dark = t === 'dark';
  return <button type="button" role="switch" aria-checked={dark} aria-label="Dark mode" title={dark ? 'Switch to light mode' : 'Switch to dark mode'} onClick={() => setTheme(dark ? 'light' : 'dark')}
    className="ml-auto relative inline-flex items-center h-9 w-[4.25rem] rounded-full bg-white/12 ring-1 ring-white/30 hover:bg-white/20 transition-colors shrink-0">
    <span className={`absolute top-1 size-7 rounded-full bg-white text-deep grid place-items-center shadow transition-transform duration-200 ${dark ? 'translate-x-[2.1rem]' : 'translate-x-1'}`}><Icon name={dark ? 'moon' : 'sun'} className="size-4" /></span>
    <Icon name="sun" className={`size-4 absolute left-2.5 text-white/70 ${dark ? '' : 'opacity-0'}`} /><Icon name="moon" className={`size-4 absolute right-2.5 text-white/70 ${dark ? 'opacity-0' : ''}`} />
  </button>;
}
