// The CWTS Leiden Ranking Open Edition 2026 (November 4, 2026): 2,963 universities by the share of their papers from
// 2021 to 2024 that are among the 10% most cited in the world. Made by Leiden University from OpenAlex and given to
// everyone (CC0). Server only, because the table is 260 KB.
// The ranking has no single order; it asks readers to choose. Here it is the share, with at least 1,000 papers (500
// in one field), because a university with a few papers can have any share by chance. On its site: "Order by PP(top
// 10%)" and "Min. publication output". Each line has the university's record in ROR, taken from the ranking.
import {countriesOf} from './continents';
import {FIELD_KEYS, type Field, type LeidenPlace, type LeidenRanks} from './leiden-fields';
import table from './rankings-data/leiden-2026.json';
import type {Order} from './world-order';

type Line = {ror: string; country: string; college: number; name: string; ranks: LeidenRanks};

// The columns of the table, after the first four.
const COLUMNS: readonly Field[] = ['all', 'health', 'life', 'math', 'physical', 'social'];

export const LEIDEN_LINES: readonly Line[] = (table as (string | number)[][]).map(([ror, country, college, name, ...numbers]) => ({
  ror: String(ror), country: String(country), college: Number(college), name: String(name),
  ranks: Object.fromEntries(COLUMNS.flatMap((field, i) => {
    const [place, share] = [Number(numbers[2 * i]), Number(numbers[2 * i + 1])];
    return share ? [[field, {place: place || null, share: share / 10}]] : [];
  })),
}));

const byRor = new Map(LEIDEN_LINES.map(line => [line.ror, line]));
const byCollege = new Map(LEIDEN_LINES.flatMap(line => (line.college ? [[line.college, line] as const] : [])));
const record = (ror: unknown): string => (typeof ror === 'string' ? ror.split('/').pop()! : '');

export const leidenRanks = (ror: unknown): LeidenRanks | null => byRor.get(record(ror))?.ranks ?? null;
export const leidenRanksOfCollege = (id: number): LeidenRanks | null => byCollege.get(id)?.ranks ?? null;
export const leidenPlace = (ror: unknown, field: Field): LeidenPlace | null => leidenRanks(ror)?.[field] ?? null;

const placed = Object.fromEntries(FIELD_KEYS.map(field => [
  field,
  LEIDEN_LINES.filter(line => line.ranks[field]?.place).sort((a, b) => a.ranks[field]!.place! - b.ranks[field]!.place!),
])) as Record<Field, Line[]>;

export const leidenOrder = (field: Field): Order => ({
  lines: where => {
    const countries = countriesOf(where);
    return countries ? placed[field].filter(line => countries.includes(line.country)) : placed[field];
  },
  at: ror => (leidenPlace(ror, field)?.place ?? Infinity) - 1,
});
