// A page of universities in the order of the QS ranking. OpenAlex, where the universities come from, does not know
// that order, so the page is put together here. Server only; `ask` sends one request to OpenAlex.
import {qsLines, qsOrder} from './qs';
import {WORLD_PER_PAGE, buildRorUrl, buildWorldListUrl, type WorldQuery} from './world-lib';

type Row = Record<string, unknown>;
export type Answer = {meta?: {count?: unknown}; results?: unknown};
export type Ask = (url: string) => Promise<Answer>;
export type QsPage = {
  total: number; // universities in this list
  ranked: number; // how many of them QS ranks
  found: number; // for a search: all matches, which can be more than the list has
  rows: Row[];
};

export const MOST = 100; // the most rows OpenAlex sends at once

const rowsOf = (answer: Answer): Row[] => (Array.isArray(answer.results) ? (answer.results as Row[]) : []);
const countOf = (answer: Answer): number => (Number.isFinite(Number(answer.meta?.count)) ? Number(answer.meta?.count) : 0);
const cited = (row: Row): number => (typeof row.cited_by_count === 'number' ? row.cited_by_count : 0);
const inOrder = (rows: Row[]): Row[] => [...rows].sort((a, b) => {
  const [first, second] = [qsOrder(a.ror), qsOrder(b.ror)];
  return first === second ? 0 : first - second; // the unranked stay as they came
});

export async function qsPage(query: WorldQuery, ask: Ask): Promise<QsPage> {
  const start = query.page * WORLD_PER_PAGE;

  // A search is a look-up: the most cited matches, those with a QS rank first.
  if (query.q) {
    const answer = await ask(buildWorldListUrl({...query, sort: 'impact', page: 0}, MOST));
    const rows = inOrder(rowsOf(answer));
    return {total: rows.length, ranked: rows.filter(row => qsOrder(row.ror) < Infinity).length, found: Math.max(countOf(answer), rows.length), rows: rows.slice(start, start + WORLD_PER_PAGE)};
  }

  const lines = qsLines(query);
  const askLines = async (from: number, to: number): Promise<Row[]> => {
    const parts: Promise<Answer>[] = [];
    for (let i = from; i < Math.min(to, lines.length); i += MOST) parts.push(ask(buildRorUrl(lines.slice(i, Math.min(i + MOST, to)).map(line => line.ror))));
    return inOrder((await Promise.all(parts)).flatMap(rowsOf));
  };

  // The world or a region: only what QS ranks. Everything else is in the list by research.
  if (!query.country) return {total: lines.length, ranked: lines.length, found: lines.length, rows: await askLines(start, start + WORLD_PER_PAGE)};

  // A country: what QS ranks, then all others by research. The list by research has the ranked ones in it, so the
  // place of the first other one there is not known, only that at most `lines.length` places are lost before it.
  const skip = Math.max(0, start - lines.length); // others on the pages before this one
  const need = Math.max(0, start + WORLD_PER_PAGE - Math.max(start, lines.length)); // others on this page
  const last = skip + need + lines.length - 1;
  const pages = need ? Array.from({length: Math.floor(last / MOST) - Math.floor(skip / MOST) + 1}, (_, i) => Math.floor(skip / MOST) + i) : [0];
  const [ranked, ...window] = await Promise.all([
    askLines(0, lines.length),
    ...pages.map(page => ask(buildWorldListUrl({...query, sort: 'impact', page}, need ? MOST : 1))),
  ]);
  const known = ranked.filter(row => row.type === 'education'); // the list by research has only these
  const own = new Set(lines.map(line => line.ror));
  const others: Row[] = [];
  if (need) {
    const seen = window.flatMap(rowsOf);
    const here = new Set(seen.map(row => row.ror));
    const before = seen.length ? known.filter(row => !here.has(row.ror) && cited(row) >= cited(seen[0])).length : 0;
    let place = pages[0] * MOST - before;
    for (const row of seen) {
      if (own.has(String(row.ror).split('/').pop()!)) continue;
      if (place >= skip && place < skip + need) others.push(row);
      place++;
    }
  }
  const total = Math.max(0, countOf(window[0]) - known.length) + ranked.length;
  return {total, ranked: ranked.length, found: total, rows: [...ranked.slice(start, start + WORLD_PER_PAGE), ...others]};
}
