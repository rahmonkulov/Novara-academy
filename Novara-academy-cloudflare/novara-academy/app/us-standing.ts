// Where a college stands among US colleges, in three official numbers from College Scorecard: how hard it is to get
// in, how many students graduate, and what they earn. This is the answer to a world ranking that puts Dartmouth on
// place 270: QS looks at research and reputation around the world, these numbers look at the students.
// Pure functions, shared by the route, the pages and the tests.

export const MEASURES = {
  admit: {label: 'Hardest to get in', short: 'Admission', best: 'low'},
  graduate: {label: 'Most students graduate', short: 'Graduation', best: 'high'},
  earn: {label: 'Highest pay 10 years later', short: 'Pay', best: 'high'},
} as const;
export type Measure = keyof typeof MEASURES;
export const MEASURE_KEYS = Object.keys(MEASURES) as Measure[];

export type StandingRow = [id: number, name: string, admit: number | null, graduate: number | null, earn: number | null];
export type Place = {place: number; of: number; value: number};
export type Standing = {id: number; name: string} & Record<Measure, Place | null>;

const COLUMN: Record<Measure, 2 | 3 | 4> = {admit: 2, graduate: 3, earn: 4};

// The place among all colleges that report the number. Equal numbers share a place.
export function placeOf(rows: readonly StandingRow[], row: StandingRow, measure: Measure): Place | null {
  const value = row[COLUMN[measure]];
  if (value == null) return null;
  const low = MEASURES[measure].best === 'low';
  let [better, of] = [0, 0];
  for (const other of rows) {
    const theirs = other[COLUMN[measure]];
    if (theirs == null) continue;
    of++;
    if (low ? theirs < value : theirs > value) better++;
  }
  return {place: better + 1, of, value};
}

export function standingOf(rows: readonly StandingRow[], ids: readonly number[]): Standing[] {
  const byId = new Map(rows.map(row => [row[0], row]));
  return ids.flatMap(id => {
    const row = byId.get(id);
    return row ? [{id, name: row[1], admit: placeOf(rows, row, 'admit'), graduate: placeOf(rows, row, 'graduate'), earn: placeOf(rows, row, 'earn')}] : [];
  });
}

// 1 → '1st', 12 → '12th', 1022 → '1,022nd'
export function ordinal(n: number): string {
  const [ten, one] = [n % 100, n % 10];
  return `${n.toLocaleString('en-US')}${ten > 10 && ten < 14 ? 'th' : one === 1 ? 'st' : one === 2 ? 'nd' : one === 3 ? 'rd' : 'th'}`;
}

// QS leaves small colleges low or out, although students in the US fight for a place there.
export const differs = (qs: string | null, admit: Place | null): boolean =>
  admit != null && admit.place <= 100 && (qs == null || Number.parseInt(qs.replace('=', ''), 10) > Math.max(100, 3 * admit.place));
