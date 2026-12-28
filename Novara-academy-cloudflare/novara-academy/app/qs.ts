// The QS World University Rankings 2027 (published on June 18, 2026): 1,504 universities. Server only, because the
// table is 90 KB; pages get the rank of each university with its other data. QS allows other sites to show its
// ranking as it is, with its name and a link, as long as the site does not earn money with it: see qs-credit.tsx.
// Each line has the university's record in ROR, the register that OpenAlex uses too, and US ones their College
// Scorecard ID. Matched by name and country, and the unclear ones by hand (December 28, 2026).
import table from './rankings-data/qs-2027.json';
import {REGIONS} from './world-lib';

export type QsLine = {rank: string; ror: string; country: string; college: number; name: string};

export const QS_LINES: readonly QsLine[] = (table as [string, string, string, number, string][]).map(([rank, ror, country, college, name]) => ({rank, ror, country, college, name}));

// Universities that became part of another one. QS ranks the new one; most of their research is still under the old name.
const NOW: Record<string, string> = {
  '00892tw58': '028g18b61', // University of Adelaide → Adelaide University
  '01p93h210': '028g18b61', // University of South Australia → Adelaide University
  '0112mx960': '05dqf9946', // Tokyo Institute of Technology → Institute of Science Tokyo
  '04489at23': '047ybhc09', // City, University of London → City St George's
  '02v6kpv12': '01ahyrz84', // Toulouse III Paul Sabatier → Université de Toulouse
  '03pcc9z86': '04asdee31', // Université de Franche-Comté → Université Marie et Louis Pasteur
  '00qhdy563': '05pbb8783', // Université Paul-Valéry Montpellier 3 → Université de Montpellier Paul-Valéry
  '04zrf7b53': '01qrts582', // TU Kaiserslautern → RPTU Kaiserslautern-Landau
};

const byRor = new Map(QS_LINES.flatMap((line, order) => (line.ror ? [[line.ror, order] as const] : [])));
const byCollege = new Map(QS_LINES.flatMap((line, order) => (line.college ? [[line.college, order] as const] : [])));

// Where a university stands in the table, counted from 0. Unranked ones come after all others.
export function qsOrder(ror: unknown): number {
  const id = typeof ror === 'string' ? ror.split('/').pop()! : '';
  return byRor.get(NOW[id] ?? id) ?? Infinity;
}
export const qsOrderOfCollege = (id: number): number => byCollege.get(id) ?? Infinity;

export const qsRank = (ror: unknown): string | null => QS_LINES[qsOrder(ror)]?.rank ?? null;
export const qsRankOfCollege = (id: number): string | null => QS_LINES[qsOrderOfCollege(id)]?.rank ?? null;

// Which countries belong to a continent, as OpenAlex sees it (only the countries of the table).
const CONTINENTS: Record<string, string> = {
  asia: 'AE AM AZ BD BH BN CN CY GE HK ID IL IN IQ IR JO JP KG KR KW KZ LB LK MO MY OM PH PK PS QA SA SG SY TH TR TW UZ VN',
  europe: 'AT BA BE BG BY CH CZ DE DK EE ES FI FR GB GR HR HU IE IS IT LT LU LV MT NL NO PL PT RO RS RU SE SI SK UA',
  north_america: 'CA CR CU DO GT HN MX PA PR US',
  south_america: 'AR BR CL CO EC PE PY UY VE',
  africa: 'EG ET GH KE MA NG SD TN TZ UG ZA',
  oceania: 'AU NZ',
};

// The part of the table for a country, a region or the whole world, best first.
export function qsLines({country, region}: {country: string; region: string}): QsLine[] {
  const [kind, value] = region ? REGIONS[region].value.split(':') : [];
  const countries = country ? [country] : !region ? null : kind === 'continent' ? CONTINENTS[value].split(' ') : value.split('|');
  return QS_LINES.filter(line => line.ror && (!countries || countries.includes(line.country)));
}
