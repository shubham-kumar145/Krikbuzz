// One player's page: made-up personal details, season stats and recent form.
import { isCaptain, LEAGUE, player as playerOf, team } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { hash } from '../../../../shared/rng.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Flag, Jersey } from '../../ui/art.tsx';
import { Badges, dayYear, Loading, Problem, Section } from '../../ui/ui.tsx';
import { SEASONS, type Bat, type Bowl } from './common.tsx';

export interface PlayerData {
  player: ReturnType<typeof playerOf>;
  seasons: { season: string; matches: number; batting: Bat | null; bowling: Bowl | null }[];
  recent: {
    match: MatchInfo;
    bat: { runs: number; balls: number; out: boolean } | null;
    bowl: { wickets: number; runs: number; overs: string } | null;
  }[];
}

// Made-up personal details, fixed for each player (the same every time), like the rest of the league.
const TOWNS: Record<string, string[]> = {
  rnh: ['Ranchi', 'Jamshedpur', 'Dhanbad', 'Bokaro'],
  gom: ['Panaji', 'Margao', 'Vasco da Gama', 'Mapusa'],
  jpf: ['Jaipur', 'Jodhpur', 'Udaipur', 'Bikaner'],
  kcs: ['Kochi', 'Thrissur', 'Kozhikode', 'Kollam'],
  ngm: ['Nagpur', 'Wardha', 'Amravati', 'Chandrapur'],
  ssl: ['Shimla', 'Mandi', 'Dharamshala', 'Solan'],
  vnt: ['Varanasi', 'Prayagraj', 'Gorakhpur', 'Mirzapur'],
  gwb: ['Guwahati', 'Dibrugarh', 'Jorhat', 'Tezpur'],
};
const STATE: Record<string, string> = {
  rnh: 'Jharkhand',
  gom: 'Goa',
  jpf: 'Rajasthan',
  kcs: 'Kerala',
  ngm: 'Maharashtra',
  ssl: 'Himachal Pradesh',
  vnt: 'Uttar Pradesh',
  gwb: 'Assam',
};
const ABROAD = new Set([
  'Ferrand',
  'Hollis',
  'Brannigan',
  'Whitlow',
  'Oakhurst',
  'Calloway',
  'Merrow',
  'Rowley',
  'Thornbury',
]);
const FAR = [
  'Perth, Australia',
  'Auckland, New Zealand',
  'Cape Town, South Africa',
  'Bristol, England',
  'Durban, South Africa',
  'Hobart, Australia',
  'Leeds, England',
  'Christchurch, New Zealand',
  'Adelaide, Australia',
];
function bio(p: ReturnType<typeof playerOf>) {
  const h = hash(p.id),
    age = 20 + (h % 15),
    month = (h >>> 4) % 12,
    dayN = 1 + ((h >>> 8) % 28),
    last = p.name.split(' ').at(-1)!;
  const arm = (h >>> 12) % 5 === 0 ? 'Left-arm' : 'Right-arm';
  const style =
    p.bowls &&
    (
      {
        Fast: `${arm} fast`,
        'Medium pace': `${arm} medium`,
        'Off spin': 'Right-arm off break',
        'Leg spin': 'Right-arm leg break',
        'Left-arm spin': 'Left-arm orthodox',
      } as Record<string, string>
    )[p.bowls];
  return {
    born: new Date(Date.UTC(2026 - age, month, dayN)).toLocaleDateString('en-IN', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    }),
    age,
    place: ABROAD.has(last) ? FAR[h % FAR.length] : `${TOWNS[p.team][(h >>> 6) % 4]}, ${STATE[p.team]}`,
    overseas: ABROAD.has(last),
    height: `${168 + ((h >>> 10) % 22)} cm`,
    batting: `${p.hand}-hand bat`,
    bowling: style ?? null,
  };
}
const legalOf2 = (o: string) => {
  const [a, b] = o.split('.').map(Number);
  return a * 6 + (b || 0);
};

export function PlayerPage({ id }: { id: string }) {
  const { data, error, reload } = useData<PlayerData>(`/players/${id}`);
  useTitle(data?.player.name ?? 'Player');
  if (error && !data)
    return (
      <div className="panel">
        <Problem text={error} retry={reload} />
      </div>
    );
  if (!data)
    return (
      <div className="panel">
        <Loading />
      </div>
    );
  const p = data.player,
    t = team(p.team),
    b = bio(p),
    seasons = [...data.seasons].reverse(),
    c = career(data);
  const M = (s: PlayerData['seasons'][number]) => Math.max(s.matches, s.batting?.innings ?? 0, s.bowling?.innings ?? 0);
  const allM = data.seasons.reduce((n, s) => n + M(s), 0);
  const bats = data.seasons.map((s) => s.batting).filter((x): x is Bat => !!x),
    bowls = data.seasons.map((s) => s.bowling).filter((x): x is Bowl => !!x);
  const tot = {
    inn: c.bat.innings,
    no: bats.reduce((n, x) => n + x.innings - x.outs, 0),
    runs: c.bat.runs,
    bf: bats.reduce((n, x) => n + x.balls, 0),
    f: bats.reduce((n, x) => n + x.fours, 0),
    s: c.bat.sixes,
  };
  const btot = {
    inn: c.bowl.innings,
    balls: bowls.reduce((n, x) => n + legalOf2(x.overs), 0),
    runs: bowls.reduce((n, x) => n + x.runs, 0),
    w: c.bowl.wickets,
    w4: bowls.reduce((n, x) => n + x.fours, 0),
    w5: bowls.reduce((n, x) => n + (x.fives ?? 0), 0),
  };
  const form = data.recent.filter((r) => r.bat).slice(0, 6);
  const TH = 'py-2 px-2 text-right font-semibold text-[0.78rem] uppercase tracking-wide text-soft whitespace-nowrap';
  const td = 'py-2.5 px-2 text-right num whitespace-nowrap';
  const role = `${p.role}${p.keeper ? ' and wicketkeeper' : ''}`.toLowerCase();
  const text =
    `${p.name} is a ${p.hand.toLowerCase()}-handed ${role} from ${b.place.split(',')[0]} who plays for ${t.name}${isCaptain(p.id) ? ' and leads the side as captain' : ''}. ` +
    (tot.runs
      ? `Across ${data.seasons.length} league seasons, ${p.name.split(' ')[0]} has made ${tot.runs} runs at a strike rate of ${c.bat.strikeRate?.toFixed(1)}, with a best of ${c.bat.high}. `
      : '') +
    (btot.w
      ? `With the ball: ${btot.w} wickets at an economy of ${c.bowl.economy?.toFixed(2)}, best figures ${c.bowl.best}. `
      : '') +
    (b.overseas
      ? `One of the overseas players in the ${LEAGUE.name}.`
      : `Came through the ${STATE[p.team]} junior system.`);
  return (
    <div className="grid gap-5">
      <section className="panel overflow-hidden !border-0">
        <div
          className="relative band flex flex-wrap items-end gap-5 sm:gap-7 px-5 sm:px-8 pt-6"
          style={{ background: `linear-gradient(120deg, color-mix(in srgb, ${t.colors[0]} 55%, #0a5c33), #07462a)` }}
        >
          <div className="rounded-t-2xl bg-white/12 ring-1 ring-white/20 px-4 pt-4">
            <Jersey player={p} teamId={p.team} name className="w-36 sm:w-44" />
          </div>
          <div className="pb-6 grow min-w-0">
            <p className="flex items-center gap-2 text-soft">
              <Flag id={p.team} className="w-7 rounded-sm" />
              <A href={`/team/${p.team}`} className="hover:underline font-semibold text-white">
                {t.name}
              </A>
              <span>· #{p.number}</span>
            </p>
            <h1 className="text-white mt-1 flex flex-wrap items-center gap-x-3">
              {p.name}
              <span className="text-[1.2rem] font-sans">
                <Badges id={p.id} />
              </span>
            </h1>
            <p className="text-soft mt-1">
              {p.role}
              {p.keeper ? ' · Wicketkeeper' : ''} · {b.overseas ? b.place.split(', ')[1] : 'India'}
            </p>
          </div>
          <div className="pb-6 flex gap-2 flex-wrap">
            <A href={`/compare?a=${p.id}`} className="btn !bg-white !text-deep hover:!bg-white/90">
              Compare
            </A>
          </div>
        </div>
        <dl className="grid grid-cols-3 sm:grid-cols-6 divide-x divide-edge border-t border-edge">
          {(
            [
              ['Matches', allM],
              ['Runs', tot.runs],
              ['Highest', c.bat.high ? `${c.bat.high}` : '-'],
              ['Strike rate', c.bat.strikeRate?.toFixed(1) ?? '-'],
              ['Wickets', btot.w],
              ['Economy', c.bowl.economy?.toFixed(2) ?? '-'],
            ] as const
          ).map(([k, v]) => (
            <div key={k} className="p-3 sm:p-4 text-center flex flex-col-reverse">
              <dt className="text-soft text-sm">{k}</dt>
              <dd className="font-board font-extrabold text-2xl sm:text-3xl leading-none num text-leaf">{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid gap-5 lg:grid-cols-[19rem_minmax(0,1fr)] items-start">
        <aside className="grid gap-5">
          <Section title="Personal information">
            <dl className="px-4 pb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[0.97rem]">
              {(
                [
                  ['Born', `${b.born} (${b.age} years)`],
                  ['Birth place', b.place],
                  ['Height', b.height],
                  ['Role', p.role + (p.keeper ? ' (wicketkeeper)' : '')],
                  ['Batting style', b.batting],
                  ['Bowling style', b.bowling ?? 'Does not bowl'],
                  ['Shirt', `Number ${p.number}`],
                ] as const
              ).map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-soft">{k}</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          </Section>
          <Section title="Teams">
            <ul className="px-4 pb-4 grid gap-2">
              <li>
                <A href={`/team/${p.team}`} className="flex items-center gap-3 hover:underline">
                  <Flag id={p.team} className="w-8 rounded-sm" />
                  <span className="font-semibold">{t.name}</span>
                  {isCaptain(p.id) && <span className="ml-auto text-sm text-leaf font-semibold">Captain</span>}
                </A>
              </li>
              <li className="text-soft text-sm">
                {LEAGUE.name}, {SEASONS.slice().reverse().join(' and ')}
              </li>
            </ul>
          </Section>
          {form.length > 0 && (
            <Section title="Recent form">
              <p className="px-4 pb-4 flex flex-wrap gap-1.5">
                {form.map((r) => (
                  <A
                    key={r.match.id}
                    href={`/match/${r.match.id}`}
                    title={r.match.title}
                    className={`grid place-items-center min-w-11 h-11 px-1.5 rounded-lg font-board font-bold text-lg num ${r.bat!.runs >= 50 ? 'bg-leaf text-white' : r.bat!.runs >= 25 ? 'bg-raised text-chalk ring-1 ring-edge' : 'bg-plate text-soft ring-1 ring-edge'}`}
                  >
                    {r.bat!.runs}
                    {r.bat!.out ? '' : '*'}
                  </A>
                ))}
              </p>
              <p className="px-4 pb-4 -mt-2 text-soft text-sm">Newest first. * means not out.</p>
            </Section>
          )}
        </aside>
        <div className="grid gap-5 min-w-0">
          <Section title="Batting career summary">
            <div className="scroll-x" tabIndex={0} role="group" aria-label="Batting career summary">
              <table className="w-full text-[0.95rem]">
                <thead className="bg-plate">
                  <tr>
                    {['', 'M', 'Inn', 'NO', 'Runs', 'HS', 'Avg', 'BF', 'SR', '100', '50', '4s', '6s'].map((h, i) => (
                      <th key={i} scope="col" className={`${TH} ${i === 0 ? '!text-left pl-4' : ''}`}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {seasons.map((s) => {
                    const x = s.batting;
                    return (
                      <tr key={s.season} className="border-t border-edge/70">
                        <th scope="row" className="py-2.5 pl-4 pr-2 text-left font-semibold">
                          KSL {s.season}
                        </th>
                        {x ? (
                          <>
                            <td className={td}>{M(s)}</td>
                            <td className={td}>{x.innings}</td>
                            <td className={td}>{x.innings - x.outs}</td>
                            <td className={td}>
                              <b>{x.runs}</b>
                            </td>
                            <td className={td}>
                              {x.high}
                              {x.highOut ? '' : '*'}
                            </td>
                            <td className={td}>{x.average?.toFixed(2) ?? '-'}</td>
                            <td className={td}>{x.balls}</td>
                            <td className={td}>{x.strikeRate.toFixed(2)}</td>
                            <td className={td}>{x.hundreds}</td>
                            <td className={td}>{x.fifties}</td>
                            <td className={td}>{x.fours}</td>
                            <td className={`${td} pr-4`}>{x.sixes}</td>
                          </>
                        ) : (
                          <td colSpan={12} className="py-2.5 px-2 text-soft">
                            Did not bat
                          </td>
                        )}
                      </tr>
                    );
                  })}
                  <tr className="border-t-2 border-edge bg-raised/60 font-semibold">
                    <th scope="row" className="py-2.5 pl-4 pr-2 text-left">
                      Career
                    </th>
                    <td className={td}>{allM}</td>
                    <td className={td}>{tot.inn}</td>
                    <td className={td}>{tot.no}</td>
                    <td className={td}>{tot.runs}</td>
                    <td className={td}>{c.bat.high || '-'}</td>
                    <td className={td}>{c.bat.average?.toFixed(2) ?? '-'}</td>
                    <td className={td}>{tot.bf}</td>
                    <td className={td}>{c.bat.strikeRate?.toFixed(2) ?? '-'}</td>
                    <td className={td}>{c.bat.hundreds}</td>
                    <td className={td}>{c.bat.fifties}</td>
                    <td className={td}>{tot.f}</td>
                    <td className={`${td} pr-4`}>{tot.s}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </Section>
          <Section title="Bowling career summary">
            {!p.bowls && !btot.w ? (
              <p className="px-4 pb-4 text-soft">
                {p.name.split(' ')[0]} is a specialist batter and has not bowled in the league.
              </p>
            ) : (
              <div className="scroll-x" tabIndex={0} role="group" aria-label="Bowling career summary">
                <table className="w-full text-[0.95rem]">
                  <thead className="bg-plate">
                    <tr>
                      {['', 'M', 'Inn', 'Balls', 'Runs', 'Wkts', 'BBI', 'Econ', 'Avg', 'SR', '4W', '5W'].map((h, i) => (
                        <th key={i} scope="col" className={`${TH} ${i === 0 ? '!text-left pl-4' : ''}`}>
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {seasons.map((s) => {
                      const x = s.bowling,
                        balls = x ? legalOf2(x.overs) : 0;
                      return (
                        <tr key={s.season} className="border-t border-edge/70">
                          <th scope="row" className="py-2.5 pl-4 pr-2 text-left font-semibold">
                            KSL {s.season}
                          </th>
                          {x ? (
                            <>
                              <td className={td}>{M(s)}</td>
                              <td className={td}>{x.innings}</td>
                              <td className={td}>{balls}</td>
                              <td className={td}>{x.runs}</td>
                              <td className={td}>
                                <b>{x.wickets}</b>
                              </td>
                              <td className={td}>{x.best}</td>
                              <td className={td}>{x.economy.toFixed(2)}</td>
                              <td className={td}>{x.average?.toFixed(2) ?? '-'}</td>
                              <td className={td}>{x.wickets ? (balls / x.wickets).toFixed(1) : '-'}</td>
                              <td className={td}>{x.fours}</td>
                              <td className={`${td} pr-4`}>{x.fives ?? 0}</td>
                            </>
                          ) : (
                            <td colSpan={11} className="py-2.5 px-2 text-soft">
                              Did not bowl
                            </td>
                          )}
                        </tr>
                      );
                    })}
                    <tr className="border-t-2 border-edge bg-raised/60 font-semibold">
                      <th scope="row" className="py-2.5 pl-4 pr-2 text-left">
                        Career
                      </th>
                      <td className={td}>{allM}</td>
                      <td className={td}>{btot.inn}</td>
                      <td className={td}>{btot.balls}</td>
                      <td className={td}>{btot.runs}</td>
                      <td className={td}>{btot.w}</td>
                      <td className={td}>{c.bowl.best ?? '-'}</td>
                      <td className={td}>{c.bowl.economy?.toFixed(2) ?? '-'}</td>
                      <td className={td}>{c.bowl.average?.toFixed(2) ?? '-'}</td>
                      <td className={td}>{btot.w ? (btot.balls / btot.w).toFixed(1) : '-'}</td>
                      <td className={td}>{btot.w4}</td>
                      <td className={`${td} pr-4`}>{btot.w5}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            )}
          </Section>
          <Section title="Profile">
            <p className="px-4 pb-5 max-w-[75ch] leading-relaxed">{text}</p>
          </Section>
          <Section title="Last matches">
            <ul>
              {data.recent.map((r) => {
                const o = r.match.teams.find((x) => x !== p.team)!,
                  won = r.match.winner === p.team;
                return (
                  <li key={r.match.id}>
                    <A
                      href={`/match/${r.match.id}`}
                      className="grid grid-cols-[auto_1fr_auto] items-center gap-3 px-4 py-3 border-t border-edge/70 hover:bg-raised/60 focus-visible:-outline-offset-3"
                    >
                      <span
                        className={`grid place-items-center size-7 rounded-full text-xs font-bold ${won ? 'bg-leaf text-white' : r.match.winner ? 'bg-ball/90 text-white' : 'bg-plate'}`}
                      >
                        {won ? 'W' : r.match.winner ? 'L' : 'T'}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2 font-semibold">
                          <span className="text-soft font-normal">vs</span>
                          <Flag id={o} className="w-6 rounded-sm" />
                          {team(o).name}
                        </span>
                        <span className="block text-soft text-sm truncate">
                          {r.match.stage} · {dayYear(r.match.startsAt)}
                        </span>
                      </span>
                      <span className="num text-right">
                        {r.bat ? (
                          <b>
                            {r.bat.runs}
                            {r.bat.out ? '' : '*'} <span className="text-soft font-normal">({r.bat.balls})</span>
                          </b>
                        ) : (
                          <span className="text-soft">Did not bat</span>
                        )}
                        {r.bowl && (
                          <span className="block text-soft text-sm">
                            {r.bowl.wickets}/{r.bowl.runs} in {r.bowl.overs}
                          </span>
                        )}
                      </span>
                    </A>
                  </li>
                );
              })}
            </ul>
          </Section>
        </div>
      </div>
    </div>
  );
}

const legalOf = (o: string) => {
  const [a, b] = o.split('.').map(Number);
  return a * 6 + (b || 0);
};
/** All seasons added together. The average needs the number of outs, which is runs divided by the season average. */
export function career(d: PlayerData) {
  const bat = d.seasons.map((s) => s.batting).filter((x): x is Bat => !!x),
    bowl = d.seasons.map((s) => s.bowling).filter((x): x is Bowl => !!x);
  const runs = bat.reduce((s, b) => s + b.runs, 0),
    balls = bat.reduce((s, b) => s + b.balls, 0),
    outs = bat.reduce((s, b) => s + (b.average ? Math.round(b.runs / b.average) : 0), 0);
  const wk = bowl.reduce((s, b) => s + b.wickets, 0),
    given = bowl.reduce((s, b) => s + b.runs, 0),
    legal = bowl.reduce((s, b) => s + legalOf(b.overs), 0);
  const best = bowl.map((b) => b.best.split('/').map(Number)).sort((x, y) => y[0] - x[0] || x[1] - y[1])[0];
  return {
    bat: {
      innings: bat.reduce((s, b) => s + b.innings, 0),
      runs,
      high: Math.max(0, ...bat.map((b) => b.high)),
      average: outs ? runs / outs : null,
      strikeRate: balls ? (runs * 100) / balls : null,
      fifties: bat.reduce((s, b) => s + b.fifties, 0),
      hundreds: bat.reduce((s, b) => s + b.hundreds, 0),
      sixes: bat.reduce((s, b) => s + b.sixes, 0),
    },
    bowl: {
      innings: bowl.reduce((s, b) => s + b.innings, 0),
      wickets: wk,
      average: wk ? given / wk : null,
      economy: legal ? (given * 6) / legal : null,
      best: best ? `${best[0]}/${best[1]}` : null,
    },
  };
}
