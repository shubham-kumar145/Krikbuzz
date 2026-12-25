import { useMemo, useState } from 'react';
import { isCaptain, LEAGUE, nameOf, PLAYERS, team, TEAMS } from '../../../shared/teams.ts';
import type { MatchInfo } from '../../../shared/types.ts';
import { A, useData, useSession, useTitle } from '../lib/hooks.tsx';
import { Flag, Jersey } from '../ui/art.tsx';
import { Badges, dayYear, Empty, Loading, MatchCard, MatchRow, PlayerLink, Problem, Section, Tabs } from '../ui/ui.tsx';
import { hash } from '../../../shared/rng.ts';
import { player as playerOf } from '../../../shared/teams.ts';

const SEASONS = ['2026', '2025'];
export const SeasonPick = ({ value, set }: { value: string; set(s: string): void }) => <div role="group" aria-label="Season" className="flex gap-1">{SEASONS.map((s) => <button key={s} type="button" aria-pressed={s === value} onClick={() => set(s)} className={`min-h-10 px-4 rounded-full font-board font-bold text-xl num ${s === value ? 'bg-leaf text-white' : 'bg-white ring-1 ring-edge hover:bg-raised'}`}>{s}</button>)}</div>;

export function MatchesPage() {
  useTitle('Matches');
  const { data, error, reload } = useData<{ matches: MatchInfo[] }>('/matches', 20_000), { config } = useSession();
  const [tab, setTab] = useState<'upcoming' | 'completed'>('completed'), [teamId, setTeam] = useState(''), [season, setSeason] = useState('2026'), [count, setCount] = useState(12);
  const live = data?.matches.filter((m) => m.status === 'live') ?? [];
  const list = useMemo(() => data?.matches.filter((m) => m.status === tab && (!teamId || m.teams.includes(teamId)) && (tab === 'upcoming' || m.season === season)) ?? [], [data, tab, teamId, season]);
  const ordered = tab === 'completed' ? [...list].sort((a, b) => b.startsAt - a.startsAt) : list;
  return (
    <div className="grid gap-6">
      <PageHead title="Matches" text="Live games, results and what is coming up in the league." />
      {error && !data ? <div className="panel"><Problem text={error} retry={reload} /></div> : !data ? <div className="panel"><Loading /></div> : <>
        {live.length > 0 && <section aria-labelledby="on-now"><h2 id="on-now" className="mb-3 flex items-center gap-2"><span className="size-3 rounded-full bg-ball pulse" aria-hidden="true" />On now</h2><ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{live.map((m) => <li key={m.id}><MatchCard m={m} /></li>)}</ul></section>}
        <section aria-label="All matches" className="grid gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <div role="tablist" aria-label="Matches" className="flex rounded-full bg-white ring-1 ring-edge p-1">{([['completed', 'Results'], ['upcoming', 'Coming up']] as const).map(([k, t]) => <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => { setTab(k); setCount(12); }} className={`min-h-10 px-5 rounded-full font-semibold ${tab === k ? 'bg-leaf text-white shadow' : 'text-soft hover:text-chalk'}`}>{t}</button>)}</div>
            {tab === 'completed' && <SeasonPick value={season} set={(s) => { setSeason(s); setCount(12); }} />}
            <label className="flex items-center gap-2"><span className="sr-only">Team</span><select className="field !w-auto !rounded-full" value={teamId} onChange={(e) => setTeam(e.target.value)}><option value="">All teams</option>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></label>
            <span className="text-soft num ml-auto">{list.length} match{list.length === 1 ? '' : 'es'}</span>
          </div>
          {ordered.length > 0 && <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{ordered.slice(0, count).map((m) => <li key={m.id}><MatchCard m={m} /></li>)}</ul>}
          {!list.length && <div className="panel"><Empty>{config && !config.seasonsReady ? 'The league is being set up. This takes a few seconds after the first start.' : 'No matches here. Choose another team or season.'}</Empty></div>}
          {list.length > count && <div className="text-center"><button type="button" className="btn btn-line !rounded-full !px-6" onClick={() => setCount(count + 18)}>Show more</button></div>}
        </section></>}
    </div>
  );
}
/** The title block at the top of a page. */
export const PageHead = ({ title, text, side }: { title: string; text?: string; side?: React.ReactNode }) => <div className="flex flex-wrap items-end justify-between gap-4"><div><h1>{title}</h1>{text && <p className="text-soft mt-1 text-[1.05rem]">{text}</p>}</div>{side}</div>;
interface Row { team: string; played: number; won: number; lost: number; tied: number; points: number; nrr: number; form: string[] }
export interface Bat { id: string; innings: number; runs: number; balls: number; outs: number; fours: number; sixes: number; high: number; highOut: boolean; fifties: number; hundreds: number; average: number | null; strikeRate: number }
export interface Bowl { id: string; innings: number; overs: string; legal: number; runs: number; wickets: number; dots: number; fours: number; fives?: number; average: number | null; economy: number; best: string }
interface Season { season: string; name: string; champion: string | null; final: MatchInfo | null; table: Row[]; stats: { totals: Record<'matches' | 'runs' | 'wickets' | 'fours' | 'sixes', number>; batting: Bat[]; bowling: Bowl[]; records: { highest: Total[]; lowest: Total[]; scores: { id: string; runs: number; balls: number; out: boolean; match: string }[]; figures: { id: string; wickets: number; runs: number; overs: string; match: string }[] } } }
interface Total { team: string; against: string; runs: number; wickets: number; overs: string; match: string }

export function LeaguePage() {
  useTitle(LEAGUE.name);
  const [season, setSeason] = useState('2026'), [tab, setTab] = useState<'bat' | 'bowl' | 'rec'>('bat'), [all, setAll] = useState(false);
  const { data: s, error, reload } = useData<Season>(`/seasons/${season}`, 30_000);
  return (
    <div className="grid gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4"><h1>{LEAGUE.name}</h1><SeasonPick value={season} set={setSeason} /></div>
      {error && !s ? <div className="panel"><Problem text={error} retry={reload} /></div> : !s ? <div className="panel"><Loading rows={9} /></div> : <>
        {s.champion && s.final && <A href={`/match/${s.final.id}`} className="block rounded-lg overflow-hidden" style={{ background: team(s.champion).colors[0], color: s.champion === 'rnh' || s.champion === 'ssl' ? '#13231b' : '#fff' }}><div className="flex flex-wrap items-center gap-5 p-5 sm:p-7"><Flag id={s.champion} className="w-24 sm:w-32 rounded ring-3 ring-white/70" /><div><p className="font-semibold">Champions of {s.season}</p><p className="font-board font-extrabold leading-none text-[clamp(2.2rem,1.5rem+3vw,4rem)] mt-1">{team(s.champion).name}</p><p className="mt-2">Final: {s.final.title}. {s.final.result}.</p></div></div></A>}
        <dl className="flex flex-wrap gap-x-10 gap-y-3">{(['matches', 'runs', 'wickets', 'fours', 'sixes'] as const).map((k) => <div key={k} className="flex flex-col-reverse"><dt className="text-soft">{k === 'matches' ? 'matches played' : k}</dt><dd className="font-board font-extrabold text-4xl leading-none num">{s.stats.totals[k].toLocaleString('en-IN')}</dd></div>)}</dl>
        <Section title="Points table" side={<span className="text-soft">The top 4 go to the playoffs</span>}><div className="scroll-x" tabIndex={0} role="group" aria-label="Table"><table className="grid-table"><thead><tr><th scope="col">Team</th><th scope="col">Played</th><th scope="col">Won</th><th scope="col">Lost</th><th scope="col">Tied</th><th scope="col"><abbr title="Net run rate">NRR</abbr></th><th scope="col">Points</th><th scope="col">Last 5</th></tr></thead>
          <tbody>{s.table.map((r, i) => <tr key={r.team} className={i === 3 ? '[&>td]:border-b-2 [&>td]:border-b-leaf' : ''}><td><A href={`/team/${r.team}`} className="flex items-center gap-3 font-semibold hover:underline underline-offset-3"><span className="w-4 text-soft font-normal">{i + 1}</span><Flag id={r.team} className="w-8" /><span className="max-sm:hidden">{team(r.team).name}</span><span className="sm:hidden">{team(r.team).short}</span></A></td><td>{r.played}</td><td>{r.won}</td><td>{r.lost}</td><td>{r.tied}</td><td>{r.nrr > 0 ? '+' : ''}{r.nrr.toFixed(3)}</td><td><b className="font-board text-xl">{r.points}</b></td><td><span className="inline-flex gap-1">{r.form.map((f, k) => <span key={k} className={`grid place-items-center size-6 rounded-sm text-sm font-bold ${f === 'W' ? 'bg-leaf text-white' : f === 'L' ? 'bg-ball/90 text-white' : 'bg-plate text-chalk'}`}><span aria-hidden="true">{f}</span><span className="sr-only">{{ W: 'won', L: 'lost', T: 'tied' }[f]}</span></span>)}</span></td></tr>)}</tbody></table></div></Section>
        <section className="panel overflow-hidden" aria-label="Player stats"><Tabs label="Stats" idBase="st" value={tab} onChange={(v) => { setTab(v); setAll(false); }} items={[['bat', 'Most runs'], ['bowl', 'Most wickets'], ['rec', 'Records']]} />
          <div id="st-panel" role="tabpanel" aria-labelledby={`st-${tab}`}>
            {!s.stats.totals.matches ? <Empty>No matches have finished yet.</Empty> : tab === 'bat' ? <BatTable rows={s.stats.batting.slice(0, all ? 50 : 10)} /> : tab === 'bowl' ? <BowlTable rows={s.stats.bowling.filter((b) => b.wickets).slice(0, all ? 50 : 10)} /> : <Records s={s} />}
            {tab !== 'rec' && !all && <div className="p-3 text-center border-t border-edge/50"><button type="button" className="btn" onClick={() => setAll(true)}>Show the top 50</button></div>}
          </div></section></>}
    </div>
  );
}
const Who = ({ id, n }: { id: string; n?: number }) => <span className="flex items-center gap-2.5">{n && <span className="w-5 text-soft">{n}</span>}<Jersey player={playerOf(id)} teamId={playerOf(id).team} className="w-9" /><span><PlayerLink id={id} className="font-semibold" /><span className="block text-soft text-[0.92rem]">{team(playerOf(id).team).name}</span></span></span>;
export const BatTable = ({ rows }: { rows: Bat[] }) => <div className="scroll-x" tabIndex={0} role="group" aria-label="Table"><table className="grid-table"><thead><tr><th scope="col">Batter</th><th scope="col">Runs</th><th scope="col">Innings</th><th scope="col">Highest</th><th scope="col">Average</th><th scope="col">Strike rate</th><th scope="col">50s</th><th scope="col">100s</th><th scope="col">Fours</th><th scope="col">Sixes</th></tr></thead><tbody>{rows.map((b, i) => <tr key={b.id}><td><Who id={b.id} n={i + 1} /></td><td><b className="font-board text-xl">{b.runs}</b></td><td>{b.innings}</td><td>{b.high}{b.highOut ? '' : '*'}</td><td>{b.average?.toFixed(2) ?? '-'}</td><td>{b.strikeRate.toFixed(1)}</td><td>{b.fifties}</td><td>{b.hundreds}</td><td>{b.fours}</td><td>{b.sixes}</td></tr>)}</tbody></table></div>;
export const BowlTable = ({ rows }: { rows: Bowl[] }) => <div className="scroll-x" tabIndex={0} role="group" aria-label="Table"><table className="grid-table"><thead><tr><th scope="col">Bowler</th><th scope="col">Wickets</th><th scope="col">Innings</th><th scope="col">Overs</th><th scope="col">Runs</th><th scope="col">Best</th><th scope="col">Average</th><th scope="col">Economy</th></tr></thead><tbody>{rows.map((b, i) => <tr key={b.id}><td><Who id={b.id} n={i + 1} /></td><td><b className="font-board text-xl">{b.wickets}</b></td><td>{b.innings}</td><td>{b.overs}</td><td>{b.runs}</td><td>{b.best}</td><td>{b.average?.toFixed(2) ?? '-'}</td><td>{b.economy.toFixed(2)}</td></tr>)}</tbody></table></div>;
function Records({ s }: { s: Season }) {
  const r = s.stats.records, Row = ({ href, a, b, c }: { href: string; a: string; b: string; c: string }) => <li><A href={href} className="flex items-baseline gap-3 py-2 border-t border-edge/50 hover:bg-raised/50"><b className="font-board text-2xl num w-24 whitespace-nowrap">{a}</b><span className="font-semibold">{b}</span><span className="ml-auto text-soft text-right">{c}</span></A></li>;
  return <div className="grid gap-x-10 gap-y-6 p-4 md:grid-cols-2">
    <div><h3 className="mb-2">Highest team scores</h3><ul>{r.highest.map((t) => Row({ href: `/match/${t.match}`, a: `${t.runs}/${t.wickets}`, b: team(t.team).name, c: `against ${team(t.against).short}` })).map((x, i) => <span key={i} className="contents">{x}</span>)}</ul></div>
    <div><h3 className="mb-2">Lowest scores, all out</h3>{r.lowest.length ? <ul>{r.lowest.map((t, i) => <span key={i} className="contents">{Row({ href: `/match/${t.match}`, a: `${t.runs}`, b: team(t.team).name, c: `against ${team(t.against).short}` })}</span>)}</ul> : <p className="text-soft">No team has been all out yet.</p>}</div>
    <div><h3 className="mb-2">Best batting in a match</h3><ul>{r.scores.map((t, i) => <span key={i} className="contents">{Row({ href: `/match/${t.match}`, a: `${t.runs}${t.out ? '' : '*'}`, b: nameOf(t.id), c: `${t.balls} balls` })}</span>)}</ul></div>
    <div><h3 className="mb-2">Best bowling in a match</h3><ul>{r.figures.map((t, i) => <span key={i} className="contents">{Row({ href: `/match/${t.match}`, a: `${t.wickets}/${t.runs}`, b: nameOf(t.id), c: `${t.overs} overs` })}</span>)}</ul></div>
  </div>;
}
export function TeamsPage() {
  useTitle('Teams');
  return <div className="grid gap-5"><h1>Teams</h1><ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">{TEAMS.map((t) => <li key={t.id}><A href={`/team/${t.id}`} className="group block panel overflow-hidden h-full card-hover"><div className="flex items-end justify-between px-4 pt-4" style={{ background: `linear-gradient(${t.colors[0]}, ${t.colors[0]}) top/100% 58% no-repeat` }}><Flag id={t.id} className="w-28 rounded ring-2 ring-white/70 my-3" /><Jersey teamId={t.id} className="w-24 -mb-2" /></div><div className="p-4"><h2>{t.name}</h2><p className="text-soft mt-1">{t.about}</p></div></A></li>)}</ul></div>;
}
interface TeamData { team: { id: string }; players: ReturnType<typeof playerOf>[]; titles: string[]; seasons: { season: string; place: number; row: Row }[]; next: MatchInfo[]; recent: MatchInfo[] }
export function TeamPage({ id }: { id: string }) {
  const t = TEAMS.find((x) => x.id === id); useTitle(t?.name ?? 'Team');
  const { data, error, reload } = useData<TeamData>(t ? `/teams/${id}` : null);
  if (!t) return <div className="panel"><Problem text="This team does not exist." /></div>;
  const dark = !(['rnh', 'ssl'].includes(id));
  return (
    <div className="grid gap-5">
      <section className="rounded-lg overflow-hidden flex flex-wrap items-center gap-x-8 gap-y-4 p-5 sm:p-8" style={{ background: t.colors[0], color: dark ? '#fff' : '#13231b' }}><Flag id={id} className="w-32 sm:w-44 rounded ring-3 ring-white/70" /><div className="grow basis-64"><h1>{t.name}</h1><p className="mt-2">{t.about} Home ground: {t.ground}, {t.city}.</p>{!!data?.titles.length && <p className="mt-2 font-semibold">Champions in {data.titles.join(' and ')}</p>}</div></section>
      {error && !data ? <div className="panel"><Problem text={error} retry={reload} /></div> : !data ? <div className="panel"><Loading /></div> : <>
        <dl className="flex flex-wrap gap-x-10 gap-y-4">{data.seasons.map((s) => <div key={s.season}><dt className="text-soft">{s.season} league table</dt><dd className="num"><b className="font-board text-4xl leading-none">{s.place}{['st', 'nd', 'rd'][s.place - 1] ?? 'th'}</b> <span>{s.row.won} won, {s.row.lost} lost{s.row.tied ? `, ${s.row.tied} tied` : ''}</span></dd></div>)}</dl>
        <Section title="Players"><ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-edge/40 mt-2">{data.players.map((p) => <li key={p.id} className="bg-board"><A href={`/player/${p.id}`} className="block p-3 text-center h-full hover:bg-raised focus-visible:-outline-offset-3"><Jersey player={p} teamId={id} name className="w-full max-w-28 mx-auto" /><span className="block font-semibold mt-1 leading-tight">{p.name}</span><span className="block text-soft text-[0.92rem]">{p.role}<Badges id={p.id} /></span></A></li>)}</ul></Section>
        <div className="grid gap-5 xl:grid-cols-2 items-start"><Section title="Last results">{data.recent.map((m) => <MatchRow key={m.id} m={m} />)}</Section><Section title="Next matches">{data.next.length ? data.next.map((m) => <MatchRow key={m.id} m={m} />) : <Empty>No matches are planned.</Empty>}</Section></div></>}
    </div>
  );
}
interface PlayerData { player: ReturnType<typeof playerOf>; seasons: { season: string; matches: number; batting: Bat | null; bowling: Bowl | null }[]; recent: { match: MatchInfo; bat: { runs: number; balls: number; out: boolean } | null; bowl: { wickets: number; runs: number; overs: string } | null }[] }

// Made-up personal details, fixed for each player (the same every time), like the rest of the league.
const TOWNS: Record<string, string[]> = { rnh: ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro'], gom: ['Panaji', 'Margao', 'Vasco da Gama', 'Mapusa'], jpf: ['Jaipur', 'Jodhpur', 'Udaipur', 'Bikaner'], kcs: ['Kochi', 'Thrissur', 'Kozhikode', 'Kollam'], ngm: ['Nagpur', 'Wardha', 'Amravati', 'Chandrapur'], ssl: ['Shimla', 'Mandi', 'Dharamshala', 'Solan'], vnt: ['Varanasi', 'Prayagraj', 'Gorakhpur', 'Mirzapur'], gwb: ['Guwahati', 'Dibrugarh', 'Jorhat', 'Tezpur'] };
const STATE: Record<string, string> = { rnh: 'Jharkhand', gom: 'Goa', jpf: 'Rajasthan', kcs: 'Kerala', ngm: 'Maharashtra', ssl: 'Himachal Pradesh', vnt: 'Uttar Pradesh', gwb: 'Assam' };
const ABROAD = new Set(['Ferrand', 'Hollis', 'Brannigan', 'Whitlow', 'Oakhurst', 'Calloway', 'Merrow', 'Rowley', 'Thornbury']);
const FAR = ['Perth, Australia', 'Auckland, New Zealand', 'Cape Town, South Africa', 'Bristol, England', 'Durban, South Africa', 'Hobart, Australia', 'Leeds, England', 'Christchurch, New Zealand', 'Adelaide, Australia'];
function bio(p: ReturnType<typeof playerOf>) {
  const h = hash(p.id), age = 20 + (h % 15), month = (h >>> 4) % 12, dayN = 1 + ((h >>> 8) % 28), last = p.name.split(' ').at(-1)!;
  const arm = (h >>> 12) % 5 === 0 ? 'Left-arm' : 'Right-arm';
  const style = p.bowls && ({ Fast: `${arm} fast`, 'Medium pace': `${arm} medium`, 'Off spin': 'Right-arm off break', 'Leg spin': 'Right-arm leg break', 'Left-arm spin': 'Left-arm orthodox' } as Record<string, string>)[p.bowls];
  return {
    born: new Date(Date.UTC(2026 - age, month, dayN)).toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }), age,
    place: ABROAD.has(last) ? FAR[h % FAR.length] : `${TOWNS[p.team][(h >>> 6) % 4]}, ${STATE[p.team]}`, overseas: ABROAD.has(last),
    height: `${168 + ((h >>> 10) % 22)} cm`, batting: `${p.hand}-hand bat`, bowling: style ?? null,
  };
}
const legalOf2 = (o: string) => { const [a, b] = o.split('.').map(Number); return a * 6 + (b || 0); };

export function PlayerPage({ id }: { id: string }) {
  const { data, error, reload } = useData<PlayerData>(`/players/${id}`); useTitle(data?.player.name ?? 'Player');
  if (error && !data) return <div className="panel"><Problem text={error} retry={reload} /></div>;
  if (!data) return <div className="panel"><Loading /></div>;
  const p = data.player, t = team(p.team), b = bio(p), seasons = [...data.seasons].reverse(), c = career(data);
  const M = (s: PlayerData['seasons'][number]) => Math.max(s.matches, s.batting?.innings ?? 0, s.bowling?.innings ?? 0);
  const allM = data.seasons.reduce((n, s) => n + M(s), 0);
  const bats = data.seasons.map((s) => s.batting).filter((x): x is Bat => !!x), bowls = data.seasons.map((s) => s.bowling).filter((x): x is Bowl => !!x);
  const tot = { inn: c.bat.innings, no: bats.reduce((n, x) => n + x.innings - x.outs, 0), runs: c.bat.runs, bf: bats.reduce((n, x) => n + x.balls, 0), f: bats.reduce((n, x) => n + x.fours, 0), s: c.bat.sixes };
  const btot = { inn: c.bowl.innings, balls: bowls.reduce((n, x) => n + legalOf2(x.overs), 0), runs: bowls.reduce((n, x) => n + x.runs, 0), w: c.bowl.wickets, w4: bowls.reduce((n, x) => n + x.fours, 0), w5: bowls.reduce((n, x) => n + (x.fives ?? 0), 0) };
  const form = data.recent.filter((r) => r.bat).slice(0, 6);
  const TH = 'py-2 px-2 text-right font-semibold text-[0.78rem] uppercase tracking-wide text-soft whitespace-nowrap';
  const td = 'py-2.5 px-2 text-right num whitespace-nowrap';
  const role = `${p.role}${p.keeper ? ' and wicketkeeper' : ''}`.toLowerCase();
  const text = `${p.name} is a ${p.hand.toLowerCase()}-handed ${role} from ${b.place.split(',')[0]} who plays for ${t.name}${isCaptain(p.id) ? ' and leads the side as captain' : ''}. ` +
    (tot.runs ? `Across ${data.seasons.length} league seasons, ${p.name.split(' ')[0]} has made ${tot.runs} runs at a strike rate of ${c.bat.strikeRate?.toFixed(1)}, with a best of ${c.bat.high}. ` : '') +
    (btot.w ? `With the ball: ${btot.w} wickets at an economy of ${c.bowl.economy?.toFixed(2)}, best figures ${c.bowl.best}. ` : '') +
    (b.overseas ? `One of the overseas players in the ${LEAGUE.name}.` : `Came through the ${STATE[p.team]} junior system.`);
  return (
    <div className="grid gap-5">
      <section className="panel overflow-hidden !border-0">
        <div className="relative band flex flex-wrap items-end gap-5 sm:gap-7 px-5 sm:px-8 pt-6" style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${t.colors[0]} 55%, #0a5c33), #07462a)` }}>
          <div className="rounded-t-2xl bg-white/12 ring-1 ring-white/20 px-4 pt-4"><Jersey player={p} teamId={p.team} name className="w-36 sm:w-44" /></div>
          <div className="pb-6 grow min-w-0">
            <p className="flex items-center gap-2 text-soft"><Flag id={p.team} className="w-7 rounded-sm" /><A href={`/team/${p.team}`} className="hover:underline font-semibold text-white">{t.name}</A><span>· #{p.number}</span></p>
            <h1 className="text-white mt-1 flex flex-wrap items-center gap-x-3">{p.name}<span className="text-[1.2rem] font-sans"><Badges id={p.id} /></span></h1>
            <p className="text-soft mt-1">{p.role}{p.keeper ? ' · Wicketkeeper' : ''} · {b.overseas ? b.place.split(', ')[1] : 'India'}</p>
          </div>
          <div className="pb-6 flex gap-2 flex-wrap">
            <A href={`/compare?a=${p.id}`} className="btn !bg-white !text-deep hover:!bg-white/90">Compare</A>
          </div>
        </div>
        <dl className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-edge border-t border-edge">{([['Matches', allM], ['Runs', tot.runs], ['Highest', c.bat.high ? `${c.bat.high}` : '-'], ['Strike rate', c.bat.strikeRate?.toFixed(1) ?? '-'], ['Wickets', btot.w], ['Economy', c.bowl.economy?.toFixed(2) ?? '-']] as const).map(([k, v]) => <div key={k} className="p-3 sm:p-4 text-center flex flex-col-reverse"><dt className="text-soft text-sm">{k}</dt><dd className="font-board font-extrabold text-2xl sm:text-3xl leading-none num text-leaf">{v}</dd></div>)}</dl>
      </section>

      <div className="grid gap-5 lg:grid-cols-[19rem_minmax(0,1fr)] items-start">
        <aside className="grid gap-5">
          <Section title="Personal information"><dl className="px-4 pb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[0.97rem]">
            {([['Born', `${b.born} (${b.age} years)`], ['Birth place', b.place], ['Height', b.height], ['Role', p.role + (p.keeper ? ' (wicketkeeper)' : '')], ['Batting style', b.batting], ['Bowling style', b.bowling ?? 'Does not bowl'], ['Shirt', `Number ${p.number}`]] as const).map(([k, v]) => <div key={k} className="contents"><dt className="text-soft">{k}</dt><dd className="font-medium">{v}</dd></div>)}
          </dl></Section>
          <Section title="Teams"><ul className="px-4 pb-4 grid gap-2"><li><A href={`/team/${p.team}`} className="flex items-center gap-3 hover:underline"><Flag id={p.team} className="w-8 rounded-sm" /><span className="font-semibold">{t.name}</span>{isCaptain(p.id) && <span className="ml-auto text-sm text-leaf font-semibold">Captain</span>}</A></li><li className="text-soft text-sm">{LEAGUE.name}, {SEASONS.slice().reverse().join(' and ')}</li></ul></Section>
          {form.length > 0 && <Section title="Recent form"><p className="px-4 pb-4 flex flex-wrap gap-1.5">{form.map((r) => <A key={r.match.id} href={`/match/${r.match.id}`} title={r.match.title} className={`grid place-items-center min-w-11 h-11 px-1.5 rounded-lg font-board font-bold text-lg num ${r.bat!.runs >= 50 ? 'bg-leaf text-white' : r.bat!.runs >= 25 ? 'bg-raised text-chalk ring-1 ring-edge' : 'bg-plate text-soft ring-1 ring-edge'}`}>{r.bat!.runs}{r.bat!.out ? '' : '*'}</A>)}</p><p className="px-4 pb-4 -mt-2 text-soft text-sm">Newest first. * means not out.</p></Section>}
        </aside>
        <div className="grid gap-5 min-w-0">
          <Section title="Batting career summary"><div className="scroll-x" tabIndex={0} role="group" aria-label="Batting career summary"><table className="w-full text-[0.95rem]">
            <thead className="bg-plate"><tr>{['', 'M', 'Inn', 'NO', 'Runs', 'HS', 'Avg', 'BF', 'SR', '100', '50', '4s', '6s'].map((h, i) => <th key={i} scope="col" className={`${TH} ${i === 0 ? '!text-left pl-4' : ''}`}>{h}</th>)}</tr></thead>
            <tbody>{seasons.map((s) => { const x = s.batting; return <tr key={s.season} className="border-t border-edge/70"><th scope="row" className="py-2.5 pl-4 pr-2 text-left font-semibold">KSL {s.season}</th>{x ? <><td className={td}>{M(s)}</td><td className={td}>{x.innings}</td><td className={td}>{x.innings - x.outs}</td><td className={td}><b>{x.runs}</b></td><td className={td}>{x.high}{x.highOut ? '' : '*'}</td><td className={td}>{x.average?.toFixed(2) ?? '-'}</td><td className={td}>{x.balls}</td><td className={td}>{x.strikeRate.toFixed(2)}</td><td className={td}>{x.hundreds}</td><td className={td}>{x.fifties}</td><td className={td}>{x.fours}</td><td className={`${td} pr-4`}>{x.sixes}</td></> : <td colSpan={12} className="py-2.5 px-2 text-soft">Did not bat</td>}</tr>; })}
              <tr className="border-t-2 border-edge bg-raised/60 font-semibold"><th scope="row" className="py-2.5 pl-4 pr-2 text-left">Career</th><td className={td}>{allM}</td><td className={td}>{tot.inn}</td><td className={td}>{tot.no}</td><td className={td}>{tot.runs}</td><td className={td}>{c.bat.high || '-'}</td><td className={td}>{c.bat.average?.toFixed(2) ?? '-'}</td><td className={td}>{tot.bf}</td><td className={td}>{c.bat.strikeRate?.toFixed(2) ?? '-'}</td><td className={td}>{c.bat.hundreds}</td><td className={td}>{c.bat.fifties}</td><td className={td}>{tot.f}</td><td className={`${td} pr-4`}>{tot.s}</td></tr></tbody></table></div></Section>
          <Section title="Bowling career summary">{!p.bowls && !btot.w ? <p className="px-4 pb-4 text-soft">{p.name.split(' ')[0]} is a specialist batter and has not bowled in the league.</p> : <div className="scroll-x" tabIndex={0} role="group" aria-label="Bowling career summary"><table className="w-full text-[0.95rem]">
            <thead className="bg-plate"><tr>{['', 'M', 'Inn', 'Balls', 'Runs', 'Wkts', 'BBI', 'Econ', 'Avg', 'SR', '4W', '5W'].map((h, i) => <th key={i} scope="col" className={`${TH} ${i === 0 ? '!text-left pl-4' : ''}`}>{h}</th>)}</tr></thead>
            <tbody>{seasons.map((s) => { const x = s.bowling, balls = x ? legalOf2(x.overs) : 0; return <tr key={s.season} className="border-t border-edge/70"><th scope="row" className="py-2.5 pl-4 pr-2 text-left font-semibold">KSL {s.season}</th>{x ? <><td className={td}>{M(s)}</td><td className={td}>{x.innings}</td><td className={td}>{balls}</td><td className={td}>{x.runs}</td><td className={td}><b>{x.wickets}</b></td><td className={td}>{x.best}</td><td className={td}>{x.economy.toFixed(2)}</td><td className={td}>{x.average?.toFixed(2) ?? '-'}</td><td className={td}>{x.wickets ? (balls / x.wickets).toFixed(1) : '-'}</td><td className={td}>{x.fours}</td><td className={`${td} pr-4`}>{x.fives ?? 0}</td></> : <td colSpan={11} className="py-2.5 px-2 text-soft">Did not bowl</td>}</tr>; })}
              <tr className="border-t-2 border-edge bg-raised/60 font-semibold"><th scope="row" className="py-2.5 pl-4 pr-2 text-left">Career</th><td className={td}>{allM}</td><td className={td}>{btot.inn}</td><td className={td}>{btot.balls}</td><td className={td}>{btot.runs}</td><td className={td}>{btot.w}</td><td className={td}>{c.bowl.best ?? '-'}</td><td className={td}>{c.bowl.economy?.toFixed(2) ?? '-'}</td><td className={td}>{c.bowl.average?.toFixed(2) ?? '-'}</td><td className={td}>{btot.w ? (btot.balls / btot.w).toFixed(1) : '-'}</td><td className={td}>{btot.w4}</td><td className={`${td} pr-4`}>{btot.w5}</td></tr></tbody></table></div>}</Section>
          <Section title="Profile"><p className="px-4 pb-5 max-w-[75ch] leading-relaxed">{text}</p></Section>
          <Section title="Last matches"><ul>{data.recent.map((r) => { const o = r.match.teams.find((x) => x !== p.team)!, won = r.match.winner === p.team; return <li key={r.match.id}><A href={`/match/${r.match.id}`} className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 border-t border-edge/70 hover:bg-raised/60 focus-visible:-outline-offset-3"><span className={`grid place-items-center size-7 rounded-full text-xs font-bold ${won ? 'bg-leaf text-white' : r.match.winner ? 'bg-ball/90 text-white' : 'bg-plate'}`}>{won ? 'W' : r.match.winner ? 'L' : 'T'}</span><span className="min-w-0"><span className="flex items-center gap-2 font-semibold"><span className="text-soft font-normal">vs</span><Flag id={o} className="w-6 rounded-sm" />{team(o).name}</span><span className="block text-soft text-sm truncate">{r.match.stage} · {dayYear(r.match.startsAt)}</span></span><span className="num text-right">{r.bat ? <b>{r.bat.runs}{r.bat.out ? '' : '*'} <span className="text-soft font-normal">({r.bat.balls})</span></b> : <span className="text-soft">Did not bat</span>}{r.bowl && <span className="block text-soft text-sm">{r.bowl.wickets}/{r.bowl.runs} in {r.bowl.overs}</span>}</span></A></li>; })}</ul></Section>
        </div>
      </div>
    </div>
  );
}

// ---- Compare two players ----
const legalOf = (o: string) => { const [a, b] = o.split('.').map(Number); return a * 6 + (b || 0); };
/** All seasons added together. The average needs the number of outs, which is runs divided by the season average. */
function career(d: PlayerData) {
  const bat = d.seasons.map((s) => s.batting).filter((x): x is Bat => !!x), bowl = d.seasons.map((s) => s.bowling).filter((x): x is Bowl => !!x);
  const runs = bat.reduce((s, b) => s + b.runs, 0), balls = bat.reduce((s, b) => s + b.balls, 0), outs = bat.reduce((s, b) => s + (b.average ? Math.round(b.runs / b.average) : 0), 0);
  const wk = bowl.reduce((s, b) => s + b.wickets, 0), given = bowl.reduce((s, b) => s + b.runs, 0), legal = bowl.reduce((s, b) => s + legalOf(b.overs), 0);
  const best = bowl.map((b) => b.best.split('/').map(Number)).sort((x, y) => y[0] - x[0] || x[1] - y[1])[0];
  return {
    bat: { innings: bat.reduce((s, b) => s + b.innings, 0), runs, high: Math.max(0, ...bat.map((b) => b.high)), average: outs ? runs / outs : null, strikeRate: balls ? (runs * 100) / balls : null, fifties: bat.reduce((s, b) => s + b.fifties, 0), hundreds: bat.reduce((s, b) => s + b.hundreds, 0), sixes: bat.reduce((s, b) => s + b.sixes, 0) },
    bowl: { innings: bowl.reduce((s, b) => s + b.innings, 0), wickets: wk, average: wk ? given / wk : null, economy: legal ? (given * 6) / legal : null, best: best ? `${best[0]}/${best[1]}` : null },
  };
}
type CmpRow = [label: string, a: number | null, b: number | null, more: 'high' | 'low', digits?: number];
export function ComparePage() {
  const q = new URLSearchParams(location.search), [a, setA] = useState(q.get('a') ?? PLAYERS[0].id), [b, setB] = useState(q.get('b') ?? PLAYERS.find((p) => p.team !== playerOf(q.get('a') ?? PLAYERS[0].id)?.team)!.id);
  useTitle(`${nameOf(a)} vs ${nameOf(b)}`);
  const pa = useData<PlayerData>(`/players/${a}`).data, pb = useData<PlayerData>(`/players/${b}`).data;
  const set = (k: 'a' | 'b', id: string) => { (k === 'a' ? setA : setB)(id); const n = new URLSearchParams({ a, b, [k]: id }); history.replaceState(null, '', `/compare?${n}`); };
  // Two steps for each player: choose the team, then a player from that team.
  const pickers = (['a', 'b'] as const).map((k) => {
    const id = k === 'a' ? a : b, tm = playerOf(id).team;
    return (
      <fieldset key={k} className="rounded-xl ring-1 ring-edge bg-plate/60 p-3 grid gap-2">
        <legend className="px-1 font-semibold">Player {k === 'a' ? 1 : 2}</legend>
        <label className="grid gap-1"><span className="text-soft text-sm">Team</span>
          <span className="flex items-center gap-2"><Flag id={tm} className="w-9 rounded-sm" /><select className="field" value={tm} onChange={(e) => set(k, PLAYERS.find((x) => x.team === e.target.value)!.id)}>{TEAMS.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select></span></label>
        <label className="grid gap-1"><span className="text-soft text-sm">Player</span>
          <select className="field" value={id} onChange={(e) => set(k, e.target.value)}>{PLAYERS.filter((x) => x.team === tm).map((x) => <option key={x.id} value={x.id}>{x.name} ({x.role}{x.keeper ? ', WK' : ''})</option>)}</select></label>
      </fieldset>
    );
  });
  const ca = pa && career(pa), cb = pb && career(pb);
  const bat: CmpRow[] = ca && cb ? [['Innings', ca.bat.innings, cb.bat.innings, 'high'], ['Runs', ca.bat.runs, cb.bat.runs, 'high'], ['Highest', ca.bat.high, cb.bat.high, 'high'], ['Average', ca.bat.average, cb.bat.average, 'high', 2], ['Strike rate', ca.bat.strikeRate, cb.bat.strikeRate, 'high', 1], ['50s', ca.bat.fifties, cb.bat.fifties, 'high'], ['100s', ca.bat.hundreds, cb.bat.hundreds, 'high'], ['Sixes', ca.bat.sixes, cb.bat.sixes, 'high']] : [];
  const bowl: CmpRow[] = ca && cb ? [['Innings', ca.bowl.innings, cb.bowl.innings, 'high'], ['Wickets', ca.bowl.wickets, cb.bowl.wickets, 'high'], ['Average', ca.bowl.average, cb.bowl.average, 'low', 2], ['Economy', ca.bowl.economy, cb.bowl.economy, 'low', 2]] : [];
  const Table = ({ rows, extra }: { rows: CmpRow[]; extra?: React.ReactNode }) => (
    <table className="grid-table"><thead><tr><th scope="col">All seasons</th><th scope="col">{nameOf(a)}</th><th scope="col">{nameOf(b)}</th></tr></thead>
      <tbody>{rows.map(([k, x, y, more, d = 0]) => { const win = x === null || y === null || x === y ? 0 : (more === 'high' ? x > y : x < y) ? 1 : 2; return <tr key={k}><td>{k}</td>{[x, y].map((v, i) => <td key={i} className={win === i + 1 ? 'font-bold text-leaf' : ''}>{v === null ? '-' : v.toFixed(d)}</td>)}</tr>; })}{extra}</tbody></table>
  );
  return (
    <div className="grid gap-5">
      <section className="panel p-5"><h1>Compare players</h1><p className="text-soft mt-1">Numbers from every league season. The better number is green.</p><div className="grid gap-4 sm:grid-cols-2 mt-4">{pickers}</div></section>
      {!ca || !cb ? <div className="panel"><Loading rows={6} /></div> : <>
        <section className="panel overflow-hidden grid grid-cols-2">{[pa!, pb!].map((d) => <A key={d.player.id} href={`/player/${d.player.id}`} className="p-4 flex flex-col items-center gap-2 hover:bg-raised/50"><Jersey player={d.player} teamId={d.player.team} className="w-24" /><b className="text-center">{d.player.name}</b><span className="text-soft text-sm">{team(d.player.team).name}, {d.player.role}</span></A>)}</section>
        <Section title="Batting"><div className="scroll-x" tabIndex={0} role="group" aria-label="Batting"><Table rows={bat} /></div></Section>
        <Section title="Bowling"><div className="scroll-x" tabIndex={0} role="group" aria-label="Bowling"><Table rows={bowl} extra={<tr><td>Best</td><td>{ca.bowl.best ?? '-'}</td><td>{cb.bowl.best ?? '-'}</td></tr>} /></div></Section>
      </>}
    </div>
  );
}

// ---- Stats leaders: top run scorer, top wicket taker and more ----
const minBalls = 60, minOvers = 8;
interface Leader { id: string; value: string; note: string }
function LeaderCard({ title, l, tone }: { title: string; l: Leader | undefined; tone: string }) {
  if (!l) return null;
  const p = playerOf(l.id);
  return (
    <A href={`/player/${l.id}`} className="panel card-hover overflow-hidden flex flex-col">
      <span className={`flex items-center justify-between gap-3 px-4 py-2.5 text-white font-semibold ${tone}`}>{title}<span aria-hidden="true">★</span></span>
      <span className="flex items-center gap-4 p-4">
        <Jersey player={p} teamId={p.team} className="w-16" />
        <span className="min-w-0"><span className="block font-semibold truncate">{p.name}</span><span className="flex items-center gap-1.5 text-soft text-sm"><Flag id={p.team} className="w-5" />{team(p.team).name}</span></span>
        <span className="ml-auto text-right"><b className="block font-board text-4xl leading-none num">{l.value}</b><span className="text-soft text-sm">{l.note}</span></span>
      </span>
    </A>
  );
}
function TopList({ title, rows, unit }: { title: string; rows: { id: string; v: number; shown?: string; sub: string }[]; unit: string }) {
  const max = Math.max(1, ...rows.map((r) => r.v));
  return (
    <section className="panel overflow-hidden">
      <h2 className="px-4 pt-4 pb-2 !text-2xl">{title}</h2>
      {!rows.length ? <Empty>Nobody yet.</Empty> : <ol>{rows.map((r, i) => { const p = playerOf(r.id); return (
        <li key={r.id}><A href={`/player/${r.id}`} className={`grid grid-cols-[1.75rem_2.25rem_1fr_auto] items-center gap-3 px-4 py-2.5 border-t border-edge/70 hover:bg-raised/60 ${i === 0 ? 'bg-raised/50' : ''}`}>
          <b className={`grid place-items-center size-7 rounded-full text-sm ${i < 3 ? ['bg-amber-400 text-amber-950', 'bg-slate-300 text-slate-800', 'bg-orange-300 text-orange-950'][i] : 'text-soft'}`}>{i + 1}</b>
          <Jersey player={p} teamId={p.team} className="w-9" />
          <span className="min-w-0"><span className="block font-semibold truncate">{p.name}</span><span className="block h-1.5 mt-1 rounded-full bg-edge/60 overflow-hidden"><span className="block h-full rounded-full bg-leaf" style={{ width: `${(r.v / max) * 100}%` }} /></span><span className="block text-soft text-[0.85rem] truncate mt-0.5">{team(p.team).short} · {r.sub}</span></span>
          <span className="text-right"><b className="font-board text-2xl leading-none num">{r.shown ?? r.v}</b><span className="block text-soft text-[0.8rem]">{unit}</span></span>
        </A></li>); })}</ol>}
    </section>
  );
}
export function StatsPage() {
  useTitle('Stats');
  const [season, setSeason] = useState('2026');
  const { data: s, error, reload } = useData<Season>(`/seasons/${season}`, 30_000);
  const st = s?.stats, bat = st?.batting ?? [], bowl = (st?.bowling ?? []).filter((b) => b.wickets);
  const top = <T,>(l: T[], by: (x: T) => number, n = 10) => [...l].sort((a, b) => by(b) - by(a)).slice(0, n);
  const legal = (o: string) => { const [a, b] = o.split('.').map(Number); return a * 6 + (b || 0); };
  const hs = st?.records.scores[0], bf = st?.records.figures[0];
  const sr = top(bat.filter((b) => b.balls >= minBalls), (b) => b.strikeRate), eco = top(bowl.filter((b) => legal(b.overs) >= minOvers * 6), (b) => -b.economy);
  return (
    <div className="grid gap-6">
      <PageHead title="Stats" text={`The leading players of the ${LEAGUE.name}.`} side={<SeasonPick value={season} set={setSeason} />} />
      {error && !s ? <div className="panel"><Problem text={error} retry={reload} /></div> : !s || !st ? <div className="panel"><Loading rows={8} /></div> : !st.totals.matches ? <div className="panel"><Empty>No matches have finished in this season yet.</Empty></div> : <>
        <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3">{(['matches', 'runs', 'wickets', 'fours', 'sixes'] as const).map((k) => <div key={k} className="panel px-4 py-3 flex flex-col-reverse"><dt className="text-soft capitalize">{k}</dt><dd className="font-board font-extrabold text-4xl leading-none num text-leaf">{st.totals[k].toLocaleString('en-IN')}</dd></div>)}</dl>
        <section aria-label="Leaders" className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <LeaderCard title="Top run scorer" tone="bg-gradient-to-r from-orange-500 to-amber-500" l={bat[0] && { id: bat[0].id, value: String(bat[0].runs), note: `runs in ${bat[0].innings} innings` }} />
          <LeaderCard title="Top wicket taker" tone="bg-gradient-to-r from-violet-600 to-fuchsia-500" l={bowl[0] && { id: bowl[0].id, value: String(bowl[0].wickets), note: `wickets, economy ${bowl[0].economy.toFixed(2)}` }} />
          <LeaderCard title="Most sixes" tone="bg-gradient-to-r from-sky-600 to-cyan-500" l={(() => { const x = top(bat, (b) => b.sixes, 1)[0]; return x && { id: x.id, value: String(x.sixes), note: 'sixes' }; })()} />
          <LeaderCard title="Highest score" tone="band" l={hs && { id: hs.id, value: `${hs.runs}${hs.out ? '' : '*'}`, note: `from ${hs.balls} balls` }} />
          <LeaderCard title="Best bowling" tone="bg-gradient-to-r from-rose-600 to-red-500" l={bf && { id: bf.id, value: `${bf.wickets}/${bf.runs}`, note: `in ${bf.overs} overs` }} />
          <LeaderCard title="Best strike rate" tone="bg-gradient-to-r from-emerald-600 to-teal-500" l={sr[0] && { id: sr[0].id, value: sr[0].strikeRate.toFixed(1), note: `${minBalls}+ balls faced` }} />
        </section>
        <div className="grid gap-4 lg:grid-cols-2 items-start">
          <TopList title="Most runs" unit="runs" rows={bat.slice(0, 10).map((b) => ({ id: b.id, v: b.runs, sub: `avg ${b.average?.toFixed(1) ?? '-'}, SR ${b.strikeRate.toFixed(0)}` }))} />
          <TopList title="Most wickets" unit="wickets" rows={bowl.slice(0, 10).map((b) => ({ id: b.id, v: b.wickets, sub: `econ ${b.economy.toFixed(2)}, best ${b.best}` }))} />
          <TopList title="Most sixes" unit="sixes" rows={top(bat, (b) => b.sixes).map((b) => ({ id: b.id, v: b.sixes, sub: `${b.fours} fours` }))} />
          <TopList title="Most fours" unit="fours" rows={top(bat, (b) => b.fours).map((b) => ({ id: b.id, v: b.fours, sub: `${b.sixes} sixes` }))} />
          <TopList title="Best strike rate" unit="per 100 balls" rows={sr.map((b) => ({ id: b.id, v: b.strikeRate, shown: b.strikeRate.toFixed(1), sub: `${b.runs} runs, ${b.balls} balls` }))} />
          <TopList title="Best economy" unit="runs an over" rows={eco.map((b) => ({ id: b.id, v: 12 - b.economy, shown: b.economy.toFixed(2), sub: `${b.overs} overs, ${b.wickets} wickets` }))} />
        </div>
        <p className="text-soft">Strike rate needs {minBalls} balls faced, economy needs {minOvers} overs bowled. <A href="/league" className="link">Full tables and records</A> · <A href="/compare" className="link">Compare two players</A></p>
      </>}
    </div>
  );
}
