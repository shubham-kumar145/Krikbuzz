// The teams list and one team page.
import { player as playerOf, team, TEAMS } from '../../../../shared/teams.ts';
import type { MatchInfo } from '../../../../shared/types.ts';
import { A, useData, useTitle } from '../../lib/hooks.tsx';
import { Flag, Jersey } from '../../ui/art.tsx';
import { Badges, Empty, Loading, MatchRow, Problem, Section } from '../../ui/ui.tsx';
import { type Row } from './common.tsx';

export function TeamsPage() {
  useTitle('Teams');
  return (
    <div className="grid gap-5">
      <h1>Teams</h1>
      <ul className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {TEAMS.map((t) => (
          <li key={t.id}>
            <A href={`/team/${t.id}`} className="group block panel overflow-hidden h-full card-hover">
              <div
                className="flex items-end justify-between px-4 pt-4"
                style={{ background: `linear-gradient(${t.colors[0]}, ${t.colors[0]}) top/100% 58% no-repeat` }}
              >
                <Flag id={t.id} className="w-28 rounded ring-2 ring-white/70 my-3" />
                <Jersey teamId={t.id} className="w-24 -mb-2" />
              </div>
              <div className="p-4">
                <h2>{t.name}</h2>
                <p className="text-soft mt-1">{t.about}</p>
              </div>
            </A>
          </li>
        ))}
      </ul>
    </div>
  );
}
interface TeamData {
  team: { id: string };
  players: ReturnType<typeof playerOf>[];
  titles: string[];
  seasons: { season: string; place: number; row: Row }[];
  next: MatchInfo[];
  recent: MatchInfo[];
}
export function TeamPage({ id }: { id: string }) {
  const t = TEAMS.find((x) => x.id === id);
  useTitle(t?.name ?? 'Team');
  const { data, error, reload } = useData<TeamData>(t ? `/teams/${id}` : null);
  if (!t)
    return (
      <div className="panel">
        <Problem text="This team does not exist." />
      </div>
    );
  const dark = !['rnh', 'ssl'].includes(id);
  return (
    <div className="grid gap-5">
      <section
        className="rounded-lg overflow-hidden flex flex-wrap items-center gap-x-8 gap-y-4 p-5 sm:p-8"
        style={{ background: t.colors[0], color: dark ? '#fff' : '#13231b' }}
      >
        <Flag id={id} className="w-32 sm:w-44 rounded ring-3 ring-white/70" />
        <div className="grow basis-64">
          <h1>{t.name}</h1>
          <p className="mt-2">
            {t.about} Home ground: {t.ground}, {t.city}.
          </p>
          {!!data?.titles.length && <p className="mt-2 font-semibold">Champions in {data.titles.join(' and ')}</p>}
        </div>
      </section>
      {error && !data ? (
        <div className="panel">
          <Problem text={error} retry={reload} />
        </div>
      ) : !data ? (
        <div className="panel">
          <Loading />
        </div>
      ) : (
        <>
          <dl className="flex flex-wrap gap-x-10 gap-y-4">
            {data.seasons.map((s) => (
              <div key={s.season}>
                <dt className="text-soft">{s.season} league table</dt>
                <dd className="num">
                  <b className="font-board text-4xl leading-none">
                    {s.place}
                    {['st', 'nd', 'rd'][s.place - 1] ?? 'th'}
                  </b>{' '}
                  <span>
                    {s.row.won} won, {s.row.lost} lost{s.row.tied ? `, ${s.row.tied} tied` : ''}
                  </span>
                </dd>
              </div>
            ))}
          </dl>
          <Section title="Players">
            <ul className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-px bg-edge/40 mt-2">
              {data.players.map((p) => (
                <li key={p.id} className="bg-board">
                  <A
                    href={`/player/${p.id}`}
                    className="block p-3 text-center h-full hover:bg-raised focus-visible:-outline-offset-3"
                  >
                    <Jersey player={p} teamId={id} name className="w-full max-w-28 mx-auto" />
                    <span className="block font-semibold mt-1 leading-tight">{p.name}</span>
                    <span className="block text-soft text-[0.92rem]">
                      {p.role}
                      <Badges id={p.id} />
                    </span>
                  </A>
                </li>
              ))}
            </ul>
          </Section>
          <div className="grid gap-5 xl:grid-cols-2 items-start">
            <Section title="Last results">
              {data.recent.map((m) => (
                <MatchRow key={m.id} m={m} />
              ))}
            </Section>
            <Section title="Next matches">
              {data.next.length ? (
                data.next.map((m) => <MatchRow key={m.id} m={m} />)
              ) : (
                <Empty>No matches are planned.</Empty>
              )}
            </Section>
          </div>
        </>
      )}
    </div>
  );
}
