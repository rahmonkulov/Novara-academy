// Common Data Set (CDS) helpers: how answers are written, and how the college table is filtered and sorted.
// Pure functions only, shared by the pages, the API route and the tests.
import formats from './cds-data/formats.json';
import {STATES, safeUrl} from './colleges-lib';
import {step, type Cell} from './cds-layout';

// [value, page of the PDF, status]. Status: e = read from a form field or Excel cell, v = read from the page and
// the totals add up, p = read from the page, u = not sure, c = calculated from other answers.
export type CdsStatus = 'e' | 'v' | 'p' | 'u' | 'c';
export type CdsValue = [value: number | string, page: number | null, status: CdsStatus];
export type CdsAnswers = Record<string, CdsValue | undefined>;

export type CdsCollege = {
  id: number;
  name: string;
  short: string;
  aliases: string;
  city: string;
  state: string;
  ownership: number;
  year: string; // '2025-2026'
  priceYear: string | null;
  values: CdsAnswers;
};

export type CdsNote = {question: string; says: string; problem: string};
export type CdsFile = Omit<CdsCollege, 'values'> & {
  format: 'xlsx' | 'pdf_form' | 'pdf_text' | 'web_page';
  pageUrl: string | null;
  fileUrl: string | null;
  retrievedOn: string;
  remark: string | null; // set when we could read only a part of the file
  notes: CdsNote[];
  answers: CdsAnswers;
};

type Kind = 'percent' | 'money' | 'month' | 'number';
const KINDS = new Map<string, Kind>();
for (const kind of ['percent', 'money', 'month'] as const) {
  for (const part of formats[kind].split(' ')) {
    const [first, last] = part.split('-');
    const count = last ? Number(last) - Number(/\d+$/.exec(first)?.[0] ?? 0) : 0;
    for (let i = 0; i <= count; i++) KINDS.set(i ? step(first, i) : first, kind);
  }
}
export const kindOf = (code: string): Kind => KINDS.get(code) ?? 'number';

export const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

// Shorter wording for the answers of the official form.
const WORDS: Record<string, string> = {
  'Very Important': 'Very important',
  'Not Considered': 'Not considered',
  'Required to be considered for admission': 'Required',
  'Not required for admission, but considered if submitted': 'Optional, considered if sent',
  'Not required for admission, but considered for some': 'Optional, considered for some',
  'Not considered for admission, even if submitted': 'Not used, even if sent',
  'High school diploma is required and GED is accepted': 'Required, GED accepted',
  'High school diploma is required and GED is not accepted': 'Required, GED not accepted',
  'High school diploma or equivalent is not required': 'Not required',
  Require: 'Required',
  Recommend: 'Recommended',
  'Neither require nor recommend': 'Not required',
  'Required of All': 'Required for all',
  'Required of Some': 'Required for some',
  'Recommended of All': 'Recommended for all',
  'Recommended of Some': 'Recommended for some',
  'Not Required': 'Not required',
  'On Campus': 'On campus',
  'At Cooperating Institution': 'At a partner college',
  'per credit': 'credits',
  'per credit hour': 'credit hours',
  'per course': 'courses',
  'per unit': 'units',
  'per semester': 'semesters',
  'per semester hour': 'semester hours',
  'per quarter hour': 'quarter hours',
  'per quarter': 'quarter credits',
};

const trim = (value: number, digits: number) => value.toLocaleString('en-US', {maximumFractionDigits: digits});

const SCORES = /^(C\.9(0[5-9]|[12]\d|3[01])|X\.sat\d\d)$/;

export function formatPercentValue(value: number): string {
  return `${trim(value, value < 10 ? 1 : value > 99 && value < 100 ? 1 : 0)}%`;
}

export function formatAnswer(code: string, value: number | string): string {
  if (typeof value === 'string') return WORDS[value] ?? value;
  switch (kindOf(code)) {
    case 'percent': return formatPercentValue(value);
    case 'money': return `$${trim(value, 0)}`;
    case 'month': return MONTHS[value - 1] ?? String(value);
    default: return SCORES.test(code) ? String(value) : trim(value, 2); // 1510, not 1,510
  }
}

export type Shown = {text: string; page: number | null; unsure: boolean; value: number | string};

// What a cell of the page plan (cds-layout.ts) shows for one college. Null when the college gave no answer.
export function showCell(cell: Cell, answers: CdsAnswers): Shown | null {
  if (!cell) return null;
  if (cell.includes('/')) {
    const [part, whole] = cell.split('/').map(code => answers[code]);
    if (!part || !whole || typeof part[0] !== 'number' || typeof whole[0] !== 'number' || !whole[0] || part[0] > whole[0]) return null;
    const share = (100 * part[0]) / whole[0];
    return {text: formatPercentValue(share), page: part[1], unsure: part[2] === 'u' || whole[2] === 'u', value: share};
  }
  if (cell.includes('~')) {
    const [low, high] = cell.split('~').map(code => showCell(code, answers));
    return low && high ? {text: `${low.text}–${high.text}`, page: low.page, unsure: low.unsure || high.unsure, value: high.value} : null;
  }
  if (cell.includes('|')) {
    const code = cell.split('|').find(option => answers[option]);
    return code ? showCell(code, answers) : null;
  }
  const codes = cell.split('+').filter(code => answers[code]);
  if (!codes.length) return null;
  const found = codes.map(code => answers[code]!);
  const page = found[0][1];
  const unsure = found.some(answer => answer[2] === 'u');
  if (codes.length === 1) return {text: formatAnswer(codes[0], found[0][0]), page, unsure, value: found[0][0]};
  if (kindOf(codes[0]) === 'month') {
    return {text: `${formatAnswer(codes[0], found[0][0])} ${found[1][0]}`, page, unsure, value: Number(found[0][0]) * 100 + Number(found[1][0])};
  }
  // "Other: Yes" + what it is → only what it is.
  const words = found.length === 2 && found[0][0] === 'Yes' ? [formatAnswer(codes[1], found[1][0])] : codes.map((code, i) => formatAnswer(code, found[i][0]));
  return {text: words.join(' '), page, unsure, value: found[0][0]};
}

export const isTicked = (shown: Shown | null): boolean => shown != null && shown.text !== 'No';

// '2025-2026' → '2025–26'
export function shortYear(year: string): string {
  const [first, last] = year.split('-');
  return last ? `${first}–${last.slice(-2)}` : year;
}

// The admission rules in a 2025–26 file are for students who start in fall 2027.
export function entryYear(year: string): number {
  return Number.parseInt(year, 10) + 2;
}

// The official PDF, opened at the right page when the link is a PDF.
export function sourceLink(file: Pick<CdsFile, 'fileUrl' | 'pageUrl'>, page: number | null): string | null {
  const url = safeUrl(file.fileUrl) ?? safeUrl(file.pageUrl);
  return url && page && /\.pdf($|\?)/i.test(url) ? `${url}#page=${page}` : url;
}

// Written answers can hold one web or email address. Anything longer stays plain text.
export function answerLink(text: string): string | null {
  const value = text.trim();
  if (/\s/.test(value) || value.includes('…')) return null;
  if (/^[\w.+-]+@[\w-]+(\.[\w-]+)+$/.test(value)) return `mailto:${value}`;
  return /^(https?:\/\/|www\.)\S+\.\S+$/i.test(value) || /^[\w-]+(\.[\w-]+)*\.(edu|com|org|gov)(\/\S*)?$/i.test(value) ? safeUrl(value) : null;
}

// --- The college table -----------------------------------------------------------------------------------------

export type Column = {
  key: string;
  label: string;
  cell: Cell;
  help?: string;
  low?: boolean; // the first click sorts from the lowest value
};
export type View = {id: string; title: string; sort: string; columns: Column[]};

export const CDS_VIEWS: View[] = [
  {
    id: 'international',
    title: 'International students',
    sort: 'aid',
    columns: [
      {key: 'intl', label: 'International admit rate', cell: 'X.intl_admit_rate', help: 'International students admitted, as a share of those who applied'},
      {key: 'rate', label: 'Admit rate, all', cell: 'X.admit_rate'},
      {key: 'admitted', label: 'International admitted', cell: 'C.126'},
      {key: 'aidtype', label: 'College aid', cell: 'X.intl_aid', help: 'Aid from the college itself for international students'},
      {key: 'share', label: 'Got college aid', cell: 'X.intl_aided_share', help: 'Share of all international undergraduates who got aid from the college'},
      {key: 'aid', label: 'Average aid', cell: 'H.605', help: 'Average college aid for one year, for each international student who got it'},
      {key: 'cost', label: 'Price of a year', cell: 'X.cost_intl', help: 'Tuition, fees, food and housing for an international student, before aid', low: true},
    ],
  },
  {
    id: 'admission',
    title: 'Admission',
    sort: 'rate',
    columns: [
      {key: 'applied', label: 'Applied', cell: 'X.applied'},
      {key: 'rate', label: 'Admit rate', cell: 'X.admit_rate', low: true},
      {key: 'yield', label: 'Admitted who enroll', cell: 'X.yield'},
      {key: 'ed', label: 'Early decision admit rate', cell: 'X.ed_admit_rate'},
      {key: 'eddate', label: 'Early decision date', cell: 'C.2102+C.2103', help: 'Closing date this season, from Common App', low: true},
      {key: 'eadate', label: 'Early action date', cell: 'C.2202+C.2203', help: 'Closing date this season, from Common App', low: true},
      {key: 'date', label: 'Regular date', cell: 'C.1402+C.1403', help: 'Closing date this season, from Common App', low: true},
      {key: 'waitlist', label: 'Admitted from waiting list', cell: 'X.waitlist_rate', help: 'Share of the students who accepted a place on the waiting list'},
    ],
  },
  {
    id: 'tests',
    title: 'Tests and grades',
    sort: 'sat',
    columns: [
      {key: 'policy', label: 'SAT or ACT', cell: 'X.test_policy'},
      {key: 'sat', label: 'SAT middle 50%', cell: 'X.sat25~X.sat75', help: 'Half of the first-years who sent scores are in this range'},
      {key: 'act', label: 'ACT middle 50%', cell: 'C.914~C.916', help: 'Half of the first-years who sent scores are in this range'},
      {key: 'sentsat', label: 'Sent SAT', cell: 'C.901', help: 'Share of first-years who sent SAT scores'},
      {key: 'sentact', label: 'Sent ACT', cell: 'C.902', help: 'Share of first-years who sent ACT scores'},
      {key: 'gpa', label: 'Average GPA', cell: 'C.1201', help: 'Colleges count GPA in different ways, so compare with care'},
      {key: 'top', label: 'Top tenth of class', cell: 'C.1001'},
    ],
  },
  {
    id: 'costs',
    title: 'Costs and aid',
    sort: 'cost',
    columns: [
      {key: 'tuition', label: 'Tuition, international', cell: 'X.tuition_intl', low: true},
      {key: 'fees', label: 'Fees', cell: 'X.fees_intl', low: true},
      {key: 'living', label: 'Food and housing', cell: 'X.food_housing', low: true},
      {key: 'cost', label: 'Price of a year', cell: 'X.cost_intl', low: true},
      {key: 'need', label: 'Need met, Americans', cell: 'H.209', help: 'Average share of need met for first-years with need-based aid (US students and permanent residents)'},
      {key: 'package', label: 'Average aid, Americans', cell: 'H.210', help: 'Average first-year aid package (US students and permanent residents)'},
      {key: 'fee', label: 'Application fee', cell: 'C.1302', low: true},
    ],
  },
  {
    id: 'campus',
    title: 'Students and classes',
    sort: 'size',
    columns: [
      {key: 'size', label: 'Undergraduates', cell: 'B.176'},
      {key: 'intlshare', label: 'International', cell: 'X.intl_share'},
      {key: 'back', label: 'Come back after year 1', cell: 'B.2203'},
      {key: 'grad', label: 'Graduate in 6 years', cell: 'X.grad_rate'},
      {key: 'ratio', label: 'Students per teacher', cell: 'I.201', low: true},
      {key: 'small', label: 'Classes under 20', cell: 'X.class_under_20'},
      {key: 'big', label: 'Classes of 50 or more', cell: 'X.class_50_plus', low: true},
    ],
  },
];

export const NAME_SORT = 'name';
const viewOf = (id: string): View => CDS_VIEWS.find(view => view.id === id) ?? CDS_VIEWS[0];
export const columnOf = (key: string): Column | undefined => CDS_VIEWS.flatMap(view => view.columns).find(column => column.key === key);
export const findView = viewOf;

export type Choice = {value: string; label: string};
export const AID_FILTER: Choice[] = [
  {value: 'any', label: 'Any college aid'},
  {value: 'need', label: 'Need-based aid'},
  {value: 'merit', label: 'Merit aid'},
  {value: 'half', label: 'Aid for half or more'},
];
export const RATE_FILTER: Choice[] = [
  {value: '10', label: '10% or higher'},
  {value: '25', label: '25% or higher'},
  {value: '50', label: '50% or higher'},
];
export const TEST_FILTER: Choice[] = [
  {value: 'optional', label: 'Not required'},
  {value: 'required', label: 'Required'},
  {value: 'unused', label: 'Not used at all'},
];
export const COST_FILTER: Choice[] = [
  {value: '70000', label: 'Under $70,000'},
  {value: '80000', label: 'Under $80,000'},
  {value: '90000', label: 'Under $90,000'},
];

export type CdsQuery = {
  q: string;
  aid: string;
  rate: string;
  tests: string;
  cost: string;
  control: string;
  mine: boolean;
  view: string;
  sort: string;
  dir: 'asc' | 'desc';
};
export const EMPTY_CDS_QUERY: CdsQuery = {q: '', aid: '', rate: '', tests: '', cost: '', control: '', mine: false, view: 'international', sort: 'aid', dir: 'desc'};

const pick = (value: string | null, options: Choice[]) => (options.some(option => option.value === value) ? value! : '');

export function defaultDirection(sort: string): 'asc' | 'desc' {
  return sort === NAME_SORT || columnOf(sort)?.low ? 'asc' : 'desc';
}

export const cleanCdsSearch = (text: string): string => text.replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60);

export function parseCdsQuery(params: URLSearchParams): CdsQuery {
  const view = viewOf(params.get('view') ?? '');
  const wanted = params.get('sort') ?? '';
  const sort = wanted === NAME_SORT || view.columns.some(column => column.key === wanted) ? wanted : view.sort;
  const dir = params.get('dir');
  return {
    q: cleanCdsSearch(params.get('q') ?? ''),
    aid: pick(params.get('aid'), AID_FILTER),
    rate: pick(params.get('rate'), RATE_FILTER),
    tests: pick(params.get('tests'), TEST_FILTER),
    cost: pick(params.get('cost'), COST_FILTER),
    control: ['public', 'private'].includes(params.get('control') ?? '') ? params.get('control')! : '',
    mine: params.get('mine') === '1',
    view: view.id,
    sort,
    dir: dir === 'asc' || dir === 'desc' ? dir : defaultDirection(sort),
  };
}

// What /colleges/cds shows: the table, one question for all colleges, or the list of questions.
export type CdsPage = {query: CdsQuery; ask: string | null; side: boolean}; // ask: null = table, '' = list of questions
export const EMPTY_CDS_PAGE: CdsPage = {query: EMPTY_CDS_QUERY, ask: null, side: false};

export function parseCdsPage(params: URLSearchParams): CdsPage {
  return {query: parseCdsQuery(params), ask: params.has('ask') ? params.get('ask') : null, side: params.get('side') === '1'};
}

export function cdsPageToSearch({query, ask, side}: CdsPage): string {
  if (ask != null) return new URLSearchParams({ask}).toString();
  const params = cdsQueryToSearch(query);
  if (side) params.set('side', '1');
  return params.toString();
}

export function cdsQueryToSearch(query: CdsQuery): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of ['q', 'aid', 'rate', 'tests', 'cost', 'control'] as const) if (query[key].trim()) params.set(key, query[key].trim());
  if (query.mine) params.set('mine', '1');
  if (query.view !== EMPTY_CDS_QUERY.view) params.set('view', query.view);
  if (query.sort !== viewOf(query.view).sort) params.set('sort', query.sort);
  if (query.dir !== defaultDirection(query.sort)) params.set('dir', query.dir);
  return params;
}

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[.'’]/g, '').replace(/[^a-z0-9&]+/g, ' ').trim();

// Every word must start a word of the college's name, nickname, city or state: "wash u", "MA", "boston".
export function matchesCollege(college: Pick<CdsCollege, 'name' | 'short' | 'aliases' | 'city' | 'state'>, search: string): boolean {
  const words = plain(search).split(' ').filter(Boolean);
  if (!words.length) return true;
  const state = STATES.find(([code]) => code === college.state)?.[1] ?? '';
  const text = ` ${plain([college.name, college.short, college.aliases, college.city, college.state, state].join(' '))}`;
  return words.every(word => text.includes(` ${word}`));
}

const numberOf = (values: CdsAnswers, code: string): number | null => (typeof values[code]?.[0] === 'number' ? (values[code]![0] as number) : null);
const textOf = (values: CdsAnswers, code: string): string => (typeof values[code]?.[0] === 'string' ? (values[code]![0] as string) : '');

export function filterColleges(colleges: CdsCollege[], query: CdsQuery, saved: number[]): CdsCollege[] {
  return colleges.filter(college => {
    const {values} = college;
    const aid = textOf(values, 'X.intl_aid');
    const policy = textOf(values, 'X.test_policy');
    const rate = numberOf(values, 'X.intl_admit_rate');
    const cost = numberOf(values, 'X.cost_intl');
    const share = numberOf(values, 'X.intl_aided_share');
    if (query.mine && !saved.includes(college.id)) return false;
    if (query.control && college.ownership !== (query.control === 'public' ? 1 : 2)) return false;
    if (query.aid === 'any' && (!aid || aid === 'None')) return false;
    if (query.aid === 'need' && !/need/i.test(aid)) return false;
    if (query.aid === 'merit' && !/merit/i.test(aid)) return false;
    if (query.aid === 'half' && (share == null || share < 50)) return false;
    if (query.rate && (rate == null || rate < Number(query.rate))) return false;
    if (query.cost && (cost == null || cost >= Number(query.cost))) return false;
    if (query.tests === 'optional' && !/^(Optional|Recommended|Not used)$/.test(policy)) return false;
    if (query.tests === 'required' && !/^Required( \(|$)/.test(policy)) return false;
    if (query.tests === 'unused' && policy !== 'Not used') return false;
    return matchesCollege(college, query.q);
  });
}

// Answers that have an order of their own, from weakest to strongest.
const LADDER = ['No', 'Not considered', 'Not required', 'Considered', 'Recommended for some', 'Recommended for all', 'Important', 'Required for some', 'Very important', 'Required for all', 'Yes'];

export const isDate = (cell: Cell): boolean => Boolean(cell?.includes('+')) && kindOf(cell!.split('+')[0]) === 'month';

// What to sort an answer by. Deadlines run from August to July, so November comes before January.
export function sortKey(cell: Cell, shown: Shown | null): number | string | null {
  if (!shown) return null;
  if (isDate(cell) && typeof shown.value === 'number') {
    const month = Math.floor(shown.value / 100) || shown.value; // a month without a day is stored as just the month
    return ((month + 4) % 12) * 100 + (shown.value >= 100 ? shown.value % 100 : 0);
  }
  const step = LADDER.indexOf(shown.text);
  return typeof shown.value === 'string' && step >= 0 ? step : shown.value;
}

// Earliest date and A first; biggest number and strongest answer first.
export function startsDown(cell: Cell, shown: (Shown | null)[]): boolean {
  const first = shown.find(Boolean);
  return !isDate(cell) && typeof sortKey(cell, first ?? null) === 'number';
}

export function compareKeys(left: number | string, right: number | string): number {
  return typeof left === 'number' && typeof right === 'number' ? left - right : String(left).localeCompare(String(right), 'en');
}

// Colleges without an answer always go last.
export function sortColleges(colleges: CdsCollege[], sort: string, dir: 'asc' | 'desc'): CdsCollege[] {
  const column = columnOf(sort);
  const byName = (a: CdsCollege, b: CdsCollege) => a.short.localeCompare(b.short, 'en');
  const sign = dir === 'asc' ? 1 : -1;
  if (!column) return [...colleges].sort((a, b) => sign * byName(a, b));
  return [...colleges].sort((a, b) => {
    const left = sortKey(column.cell, showCell(column.cell, a.values));
    const right = sortKey(column.cell, showCell(column.cell, b.values));
    if (left == null || right == null) return left == null && right == null ? byName(a, b) : left == null ? 1 : -1;
    return sign * compareKeys(left, right) || byName(a, b);
  });
}

// --- What the table says about international students -----------------------------------------------------------

export type Findings = {
  withRates: number;
  lower: number;
  gap: {college: CdsCollege; international: number; all: number} | null;
  withAidShare: number;
  almostAll: number;
};

export function findingsOf(colleges: CdsCollege[]): Findings {
  const rates = colleges.flatMap(college => {
    const international = numberOf(college.values, 'X.intl_admit_rate');
    const all = numberOf(college.values, 'X.admit_rate');
    return international != null && all != null ? [{college, international, all}] : [];
  });
  const shares = colleges.map(college => numberOf(college.values, 'X.intl_aided_share')).filter(share => share != null);
  const below = rates.filter(point => point.international < point.all);
  return {
    withRates: rates.length,
    lower: below.length,
    gap: below.reduce<Findings['gap']>((best, point) => (!best || point.all - point.international > best.all - best.international ? point : best), null),
    withAidShare: shares.length,
    almostAll: shares.filter(share => share >= 90).length,
  };
}

export type Point = {college: CdsCollege; x: number; y: number};
export function ratePoints(colleges: CdsCollege[]): Point[] {
  return colleges.flatMap(college => {
    const x = numberOf(college.values, 'X.admit_rate');
    const y = numberOf(college.values, 'X.intl_admit_rate');
    return x && y ? [{college, x, y}] : [];
  });
}
