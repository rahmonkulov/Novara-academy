// The 192 liberal arts colleges of the United States and their order. World rankings look at research, so they leave
// these small teaching colleges out. Here each one stands next to its own kind, by three official numbers: how hard
// it is to get in, how many students graduate, and what they earn (us-standing.ts). It is our own count.
// The numbers come from scripts/liberal-arts.cjs. Server only; pages get the place with the other data of a college.
import type {College} from './colleges-lib';
import data from './rankings-data/liberal-arts.json';
import {overall, type Overall, type StandingRow} from './us-standing';

const ROWS = data.colleges as [...StandingRow, website: string | null][];
const byId = new Map(ROWS.map(row => [row[0], row]));
export const ARTS_DATE = data.date;
export const ARTS: readonly Overall[] = overall(ROWS.map(row => row.slice(0, 5) as StandingRow)); // the best first; without the few that keep a number to themselves
export const artsWebsite = (id: number): string | null => byId.get(id)?.[5] ?? null;

const places = new Map(ARTS.map(college => [college.id, college.place]));

// null: not a liberal arts college. A place of null: one of the three numbers is missing.
export function artsPlace(id: number): College['arts'] {
  const row = byId.get(id);
  return row ? {place: places.get(id) ?? null, of: ARTS.length, graduate: row[3], earn: row[4]} : null;
}

const order = new Map(ARTS.map((college, i) => [college.id, i]));
export const inArtsOrder = <T extends {id: number; name: string}>(colleges: readonly T[]): T[] =>
  [...colleges].sort((a, b) => (order.get(a.id) ?? 999) - (order.get(b.id) ?? 999) || a.name.localeCompare(b.name));
