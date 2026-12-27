// Team flags, jerseys and icons, all drawn here. No outside logos are used.
import { team, type Player, type Team } from '../../../shared/teams.ts';

const EMBLEM: Record<string, string> = {
  bolt: 'M46 6L20 34h15l-7 20 30-31H42z',
  wave: 'M10 46c4-16 16-27 31-27 11 0 19 7 19 15 0 4-2 7-5 8 1-6-3-10-9-10-7 0-11 5-11 10 0 3 2 5 4 6-6 0-11-3-12-8-3 2-5 4-7 6h44v5H10z',
  storm:
    'M12 16h34a5 5 0 1 0-5-5h-5a10 10 0 1 1 10 10H12zM8 27h50v5H8zM16 38h30a5 5 0 1 1-5 5h-5a10 10 0 1 0 10-10H16z',
  cloud:
    'M22 36a9 9 0 0 1 1-18 12 12 0 0 1 23-4 9 9 0 0 1 12 22zM24 40h5l-4 10h-5zM37 40h5l-4 10h-5zM50 40h5l-4 10h-5z',
  flame:
    'M40 6c3 9 15 15 15 29a15 15 0 0 1-30 0c0-7 3-12 7-15 0 5 2 8 5 9-2-9 0-16 3-23zM40 52a7 7 0 0 0 7-7c0-5-4-8-6-12-1 4-3 6-5 8a6 6 0 0 0-3 4 7 7 0 0 0 7 7z',
  peak: 'M6 50l22-34 8 12 7-10 31 32zM28 16l-6 10 6-3 4 4 3-5zM43 18l-4 6 4-1 4 3z',
  torch:
    'M40 8c9 8 12 13 12 19 0 5-4 9-8 10h-8c-4-1-8-5-8-10 0-4 2-7 5-9 0 4 2 5 3 5 0-6 1-10 4-15zM34 40h12l-3 13h-6z',
  rhino:
    'M8 42c1-11 10-19 23-19h11l7-5 1 6c6 2 10 6 12 11l8-15 1 18 4 3-5 3H50l-3 7H20l-2-6c-5 0-9-1-10-3zM50 32a2.2 2.2 0 1 0 0 .1z',
};
function Cloth({ t, id }: { t: Team; id: string }) {
  const [a, b] = t.colors;
  const over: Record<Team['pattern'], React.ReactNode> = {
    sash: <path d="M-4 60L84 -8v14L10 64z" fill={b} />,
    hoops: <path d="M0 46h80v5H0zM0 54h80v6H0z" fill={b} />,
    halves: <path d="M56 0h24v60H56z" fill={b} />,
    stripes: <path d="M0 0h6v60H0zM10 0h3v60h-3zM74 0h6v60h-6zM67 0h3v60h-3z" fill={b} />,
    chevron: <path d="M0 0l16 30L0 60z" fill={b} />,
    sleeves: <path d="M0 0h80v7H0zM0 53h80v7H0z" fill={b} />,
    yoke: <path d="M0 0h80L40 12z" fill={b} />,
    centre: <path d="M0 0h9v60H0zM71 0h9v60h-9z" fill={b} />,
  };
  return (
    <g clipPath={`url(#${id})`}>
      <rect width="80" height="60" fill={a} />
      {over[t.pattern]}
    </g>
  );
}
const light = (hex: string) => {
  const n = parseInt(hex.slice(1), 16);
  return (n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11 > 150;
};
const ink = (t: Team) =>
  light(t.colors[0]) ? (light(t.colors[1]) ? '#13231b' : t.colors[1]) : light(t.colors[1]) ? t.colors[1] : '#ffffff';

export function Flag({ id, className = 'w-10' }: { id: string | null; className?: string }) {
  if (!id)
    return (
      <svg viewBox="0 0 80 60" className={`${className} shrink-0`} aria-hidden="true">
        <rect width="80" height="60" rx="4" fill="#e1eee5" />
        <text x="40" y="42" textAnchor="middle" fontSize="34" fontWeight="700" fill="#5a7364">
          ?
        </text>
      </svg>
    );
  const t = team(id),
    clip = `f-${id}`;
  return (
    <svg viewBox="0 0 80 60" className={`${className} shrink-0`} aria-hidden="true">
      <defs>
        <clipPath id={clip}>
          <rect width="80" height="60" rx="4" />
        </clipPath>
      </defs>
      <Cloth t={t} id={clip} />
      <path d={EMBLEM[t.emblem]} fill={ink(t)} fillRule="evenodd" />
    </svg>
  );
}
const BODY = 'M34 10c4 6 28 6 32 0l14 6 16 24-13 10-7-9v53H24V41l-7 9L4 40l16-24z';
export function Jersey({
  player,
  teamId,
  className = 'w-14',
  name = false,
}: {
  player?: Player;
  teamId: string;
  className?: string;
  name?: boolean;
}) {
  const t = team(teamId),
    [a, b] = t.colors,
    clip = `j-${teamId}`,
    text = ink(t);
  const over: Record<Team['pattern'], React.ReactNode> = {
    sash: <path d="M16 6h16l52 92H66z" fill={b} />,
    hoops: <path d="M0 62h100v7H0zM0 74h100v7H0z" fill={b} />,
    halves: <path d="M50 0h50v100H50z" fill={b} />,
    stripes: <path d="M28 0h5v100h-5zM67 0h5v100h-5z" fill={b} />,
    chevron: <path d="M20 30l30 18 30-18v10L50 58 20 40z" fill={b} />,
    sleeves: <path d="M0 0h24v60H0zM76 0h24v60H76z" fill={b} />,
    yoke: <path d="M0 0h100v26H0z" fill={b} />,
    centre: <path d="M40 0h20v100H40z" fill={b} />,
  };
  // The number needs a plain background, or it is hard to read on the pattern.
  return (
    <svg
      viewBox="0 0 100 100"
      className={`${className} shrink-0`}
      role={player ? 'img' : undefined}
      aria-label={player ? `${t.name} shirt number ${player.number}` : undefined}
      aria-hidden={player ? undefined : true}
    >
      <defs>
        <clipPath id={clip}>
          <path d={BODY} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="100" height="100" fill={a} />
        {over[t.pattern]}
      </g>
      <path d="M34 10c4 6 28 6 32 0l-3-2c-6 4-20 4-26 0z" fill={b} stroke={a} strokeWidth="1" />
      <path d={BODY} fill="none" stroke="#041a12" strokeOpacity=".45" strokeWidth="1.5" />
      {player && (
        <text
          x="50"
          y={name ? 76 : 72}
          textAnchor="middle"
          fontFamily="Big Shoulders Display, sans-serif"
          fontWeight="800"
          fontSize="36"
          fill={text}
          stroke={light(text) ? '#1a2a22' : '#fff'}
          strokeWidth="4"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          {player.number}
        </text>
      )}
      {player && name && (
        <text
          x="50"
          y="42"
          textAnchor="middle"
          fontFamily="Big Shoulders Display, sans-serif"
          fontWeight="700"
          fontSize={player.name.split(' ').at(-1)!.length > 9 ? 7.5 : 9.5}
          fill={text}
          stroke={light(text) ? '#1a2a22' : '#fff'}
          strokeWidth="2"
          paintOrder="stroke"
          strokeLinejoin="round"
        >
          {player.name.split(' ').at(-1)}
        </text>
      )}
    </svg>
  );
}
const ICON = {
  live: 'M4 12a8 8 0 0 1 16 0M7.5 12a4.5 4.5 0 0 1 9 0M12 12v8M9 20h6',
  matches: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4',
  league: 'M7 4h10v5a5 5 0 0 1-10 0zM7 6H4c0 3 1 5 3.5 5M17 6h3c0 3-1 5-3.5 5M12 14v4M8 20h8',
  teams: 'M8 5l4 2 4-2 5 4-3 4-2-1v8H8v-8l-2 1-3-4z',
  stats: 'M4 20h16M7 16v-5M12 16V6M17 16v-8',
  me: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21c0-4 4-6 8-6s8 2 8 6',
  sun: 'M12 4V2M12 22v-2M4 12H2M22 12h-2M5.6 5.6 4.2 4.2M19.8 19.8l-1.4-1.4M5.6 18.4l-1.4 1.4M19.8 4.2l-1.4 1.4M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z',
  moon: 'M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z',
  sound: 'M4 9v6h4l5 4V5L8 9zM16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11',
  mute: 'M4 9v6h4l5 4V5L8 9zM16 9l5 6M21 9l-5 6',
  speak: 'M4 5h16v11H9l-5 4zM8 9h8M8 12h5',
  bell: 'M6 17V11a6 6 0 0 1 12 0v6l2 1H4zM10 21h4',
  mic: 'M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3zM5 11a7 7 0 0 0 14 0M12 18v3',
  play: 'M7 4l13 8-13 8z',
  close: 'M5 5l14 14M19 5L5 19',
  share: 'M12 15V4M8 8l4-4 4 4M5 13v7h14v-7',
  send: 'M4 12l16-8-6 16-3-6z',
  gear: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 4v6M6 14v6',
  home: 'M4 11l8-7 8 7v9h-5.5v-6h-5v6H4z',
  pause: 'M8.5 5v14M15.5 5v14',
  back: 'M11 7l-5 5 5 5M18 7l-5 5 5 5',
  ahead: 'M6 7l5 5-5 5M13 7l5 5-5 5',
  replay: 'M4.5 12a7.5 7.5 0 1 0 2.3-5.4M4.5 4.5v3.8h3.8M10.5 9.5v5l4-2.5z',
  star: 'M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.9z',
  cog: 'M12 9.2a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6zM10.3 3h3.4l.5 2.4 1.7 1 2.3-.8 1.7 2.9-1.8 1.6v2l1.8 1.6-1.7 2.9-2.3-.8-1.7 1-.5 2.4h-3.4l-.5-2.4-1.7-1-2.3.8-1.7-2.9 1.8-1.6v-2L4.1 8.5l1.7-2.9 2.3.8 1.7-1z',
  video: 'M3 7h12v10H3zM15 10.5l6-3.5v10l-6-3.5',
  menu: 'M4 7h16M4 12h16M4 17h16',
  table: 'M4 5h16v14H4zM4 10h16M4 15h16M10 5v14',
  rank: 'M4 20h16M6 20v-6h4v6M10 20V9h4v11M14 20v-4h4v4',
  calendar: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M8 14h2M14 14h2M8 17h2',
};
export const Icon = ({ name, className = 'size-5' }: { name: keyof typeof ICON; className?: string }) => (
  <svg
    viewBox="0 0 24 24"
    className={`${className} shrink-0`}
    fill={name === 'play' || name === 'star' ? 'currentColor' : 'none'}
    stroke="currentColor"
    strokeWidth="1.8"
    strokeLinecap="round"
    strokeLinejoin="round"
    aria-hidden="true"
  >
    <path d={ICON[name]} />
  </svg>
);
