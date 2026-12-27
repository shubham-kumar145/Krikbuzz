// The Krik Super League. Every team and player here is made up.
// Team ids (rnh, gom...) are the first names the teams had. They stay the same so saved matches and links keep working.
import { hash } from './rng.ts';

export type Pattern = 'sash' | 'hoops' | 'halves' | 'stripes' | 'chevron' | 'sleeves' | 'yoke' | 'centre';
export interface Team {
  id: string;
  name: string;
  short: string;
  city: string;
  ground: string;
  colors: [string, string];
  pattern: Pattern;
  emblem: string;
  about: string;
}
export type Role = 'Batter' | 'All-rounder' | 'Bowler';
export interface Player {
  id: string;
  name: string;
  team: string;
  role: Role;
  keeper: boolean;
  number: number;
  hand: 'Right' | 'Left';
  bowls: string | null;
  bat: number;
  bowl: number;
}

export const LEAGUE = { name: 'Krik Super League', short: 'KSL' };
export const OVERS = 20;

export const TEAMS: Team[] = [
  {
    id: 'rnh',
    name: 'Ranchi Thunderbolts',
    short: 'RTB',
    city: 'Ranchi',
    ground: 'Subarnarekha Oval',
    colors: ['#f4b41a', '#1f1c17'],
    pattern: 'sash',
    emblem: 'bolt',
    about: 'Fast starters who love batting first.',
  },
  {
    id: 'gom',
    name: 'Goa Tidecallers',
    short: 'GTC',
    city: 'Panaji',
    ground: 'Mandovi Bay Ground',
    colors: ['#20409a', '#ff7a66'],
    pattern: 'hoops',
    emblem: 'wave',
    about: 'Calm chasers with a deep batting line-up.',
  },
  {
    id: 'jpf',
    name: 'Jaipur Sandstorm',
    short: 'JPS',
    city: 'Jaipur',
    ground: 'Amber Fort Park',
    colors: ['#d02670', '#ffe1ec'],
    pattern: 'chevron',
    emblem: 'storm',
    about: 'Sharp in the field and quick with the new ball.',
  },
  {
    id: 'kcs',
    name: 'Kochi Monsoon',
    short: 'KCM',
    city: 'Kochi',
    ground: 'Backwater Stadium',
    colors: ['#0a8ea0', '#eafcff'],
    pattern: 'halves',
    emblem: 'cloud',
    about: 'Spin bowling is their biggest weapon.',
  },
  {
    id: 'ngm',
    name: 'Nagpur Blaze',
    short: 'NGB',
    city: 'Nagpur',
    ground: 'Orange City Ground',
    colors: ['#ee6c1a', '#2c1c61'],
    pattern: 'stripes',
    emblem: 'flame',
    about: 'Known for big sixes in the last five overs.',
  },
  {
    id: 'ssl',
    name: 'Shimla Avalanche',
    short: 'SHA',
    city: 'Shimla',
    ground: 'Cedar Ridge Ground',
    colors: ['#a9d3ee', '#1b3b59'],
    pattern: 'sleeves',
    emblem: 'peak',
    about: 'A young team that never gives up a chase.',
  },
  {
    id: 'vnt',
    name: 'Varanasi Flames',
    short: 'VNF',
    city: 'Varanasi',
    ground: 'Ghat View Stadium',
    colors: ['#96201f', '#ffd166'],
    pattern: 'yoke',
    emblem: 'torch',
    about: 'Steady batters and very loud home fans.',
  },
  {
    id: 'gwb',
    name: 'Guwahati Rhinos',
    short: 'GWR',
    city: 'Guwahati',
    ground: 'Red River Arena',
    colors: ['#643195', '#e4d3f7'],
    pattern: 'centre',
    emblem: 'rhino',
    about: 'Tall fast bowlers who hit the pitch hard.',
  },
];

// Batting order. * marks the wicketkeeper. 1-4 are batters, 5-7 all-rounders, 8-11 bowlers.
const SQUADS: Record<string, string> = {
  rnh: 'Arnav Toppo, Dhruv Kachhap*, Nikhil Barla, Reyan Oraon, Tejas Mahto, Luke Ferrand, Samar Horo, Vihan Tirkey, Omkar Bediya, Jatin Kujur, Kabir Lakra',
  gom: 'Keegan Dmello, Royston Pinto, Savio Fernandes*, Siddhesh Naik, Aaron Lobo, Darren Hollis, Amogh Kamat, Clive Rebello, Saish Gaonkar, Nigel Colaco, Tanish Prabhu',
  jpf: 'Yuvan Rathore, Aarush Shekhawat*, Manav Kothari, Ishaan Meena, Pratap Bhati, Theo Brannigan, Harshil Gurjar, Lakshya Solanki, Mohit Jangid, Rudra Khichar, Devraj Godara',
  kcs: 'Adith Varrier, Jishnu Kurup, Rohan Nambiar*, Vishal Panicker, Eby Tharakan, Marcus Whitlow, Noel Chacko, Sreehari Poduval, Basil Kurian, Faizal Rawther, Anand Kaimal',
  ngm: 'Soham Dhoke, Atharva Bhoyar, Parth Nagdeve, Varun Wasnik*, Chaitanya Raut, Ryan Oakhurst, Sanket Meshram, Gaurav Thakre, Imtiyaz Qazi, Akshay Dahake, Yash Borkute',
  ssl: 'Karanveer Negi, Ayaan Kanwar*, Siddhant Jamwal, Abhay Pathania, Finn Calloway, Nitin Guleria, Vikrant Katoch, Raghav Dadwal, Shaurya Bisht, Angus Merrow, Tarun Pundir',
  vnt: 'Shivansh Ojha, Ayush Chaubey*, Utkarsh Kesarwani, Vedant Upadhyay, Ethan Rowley, Kartikey Dubey, Aniket Maurya, Zaid Ansari, Himanshu Sonkar, Rituraj Keshri, Prashant Nishad',
  gwb: 'Dipankar Boro, Nayan Gogoi, Mriganka Saikia*, Ankur Medhi, Caleb Thornbury, Pranjal Hazarika, Zubin Baruah, Bikash Deka, Rajib Rabha, Himjyoti Kalita, Arup Basumatary',
};

const STYLES = ['Fast', 'Fast', 'Medium pace', 'Off spin', 'Leg spin', 'Left-arm spin'];
const r2 = (n: number) => Math.round(n * 100) / 100;

export const PLAYERS: Player[] = Object.entries(SQUADS).flatMap(([team, list]) => {
  const used = new Set<number>();
  return list.split(', ').map((raw, i) => {
    const keeper = raw.endsWith('*');
    const name = raw.replace('*', '');
    const h = hash(team + name);
    let number = 1 + (h % 98);
    while (used.has(number)) number = (number % 98) + 1;
    used.add(number);
    const vary = ((h >>> 8) % 100) / 100; // 0..1, fixed for each player
    const role: Role = i < 4 ? 'Batter' : i < 7 ? 'All-rounder' : 'Bowler'; // the keeper is a batter who also keeps wicket
    const bat = r2(i < 4 ? 0.62 + vary * 0.33 : i < 7 ? 0.48 + vary * 0.3 : 0.12 + vary * 0.2);
    const bowl = r2(i < 4 ? 0 : i < 7 ? 0.42 + (1 - vary) * 0.3 : 0.58 + vary * 0.36);
    return {
      id: `${team}-${name.toLowerCase().replace(/[^a-z]+/g, '-')}`,
      name,
      team,
      role,
      keeper,
      number,
      hand: (h >>> 16) % 10 < 3 ? 'Left' : 'Right',
      bowls: i < 4 ? null : STYLES[(h >>> 4) % STYLES.length],
      bat,
      bowl,
    };
  });
});

const teamMap = new Map(TEAMS.map((t) => [t.id, t]));
const playerMap = new Map(PLAYERS.map((p) => [p.id, p]));
export const team = (id: string) => teamMap.get(id)!;
export const hasTeam = (id: string) => teamMap.has(id);
export const player = (id: string) => playerMap.get(id)!;
export const squad = (id: string) => PLAYERS.filter((p) => p.team === id);
export const nameOf = (id: string) => playerMap.get(id)?.name ?? id;
export const lastName = (id: string) => nameOf(id).split(' ').at(-1)!;
export const keeperOf = (id: string) => squad(id).find((p) => p.keeper)!;
// The captain of each team: a place in the batting order above.
const CAPTAIN: Record<string, number> = { rnh: 0, gom: 1, jpf: 2, kcs: 4, ngm: 0, ssl: 2, vnt: 3, gwb: 5 };
export const captainOf = (id: string) => squad(id)[CAPTAIN[id] ?? 0];
export const isCaptain = (pid: string) => {
  const p = playerMap.get(pid);
  return !!p && captainOf(p.team).id === pid;
};
/** " (c)", " (wk)" or " (c & wk)" after a name. */
export const tagOf = (pid: string) => {
  const p = playerMap.get(pid);
  if (!p) return '';
  const c = isCaptain(pid),
    k = p.keeper;
  return c && k ? ' (c & wk)' : c ? ' (c)' : k ? ' (wk)' : '';
};

/** The always-live matches. Each one loops for ever: when it ends, the same two teams start again after a break. 'demo' is the main one on the home page. */
export const ALWAYS: { id: string; teams: [string, string]; name: string }[] = [
  { id: 'demo', teams: ['rnh', 'gom'], name: 'Main match' },
  { id: 'demo2', teams: ['jpf', 'kcs'], name: 'Match 2' },
  { id: 'demo3', teams: ['ngm', 'vnt'], name: 'Match 3' },
];
export const isAlways = (id: string) => ALWAYS.some((a) => a.id === id);
