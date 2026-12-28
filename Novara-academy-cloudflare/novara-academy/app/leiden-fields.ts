// What a page needs to show a place in the Leiden Ranking: its names and sizes. Small, for server and browser.
// The table itself is in leiden.ts.
export const LEIDEN = {
  name: 'CWTS Leiden Ranking Open Edition 2026',
  short: 'Leiden Ranking 2026',
  url: 'https://open.leidenranking.com/ranking/2026/list',
  universities: 3049, // everyone with at least 1,500 papers from 2021 to 2024; the table has the 2,963 with enough of them in English-language journals
  average: 10, // of all papers in the world, 10% are among the 10% most cited
};

export type Field = 'all' | 'math' | 'physical' | 'health' | 'life' | 'social';

// The five fields of the ranking. `of`: how many universities have a place, `least`: the papers that a place needs.
export const FIELDS: Record<Field, {label: string; majors: string; of: number; least: number}> = {
  all: {label: 'All fields', majors: 'Everything together', of: 1799, least: 1000},
  math: {label: 'Mathematics and computer science', majors: 'Software, AI, data science, statistics', of: 659, least: 500},
  physical: {label: 'Physical sciences and engineering', majors: 'Engineering, physics, chemistry, materials', of: 1044, least: 500},
  health: {label: 'Biomedical and health sciences', majors: 'Medicine, nursing, pharmacy', of: 1109, least: 500},
  social: {label: 'Social sciences and humanities', majors: 'Business, economics, law, languages', of: 635, least: 500},
  life: {label: 'Life and earth sciences', majors: 'Environment, agriculture, geology', of: 476, least: 500},
};
export const FIELD_KEYS = Object.keys(FIELDS) as Field[];

// `share`: how many of 100 papers are among the 10% most cited of their field in the world.
// `place`: null when the university has too few papers for one.
export type LeidenPlace = {place: number | null; share: number};
export type LeidenRanks = Partial<Record<Field, LeidenPlace>>;

export const showShare = (share: number): string => `${share.toFixed(1)}%`;
