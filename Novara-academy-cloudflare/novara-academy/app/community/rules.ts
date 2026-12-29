// What people can write in the community, how much, and in which order it is shown. Pure functions, shared by the
// server, the pages and the tests.
import {baseOf, hostOf, parseHost} from '../site-icons';
import usIds from './us-ids.json';

// The place of a post is a university: 'I172675005' is its number in OpenAlex, 'us-166683' that of a US college in
// the College Scorecard. A US university can have a page in both lists, but it has one community: its college page's.
const US_IDS = usIds as Record<string, number>;
const PLACE = /^(I\d{3,12}|us-\d{4,8})$/;

export function placeKey(id: unknown): string | null {
  const key = typeof id === 'number' ? `us-${id}` : typeof id === 'string' ? id : '';
  if (!PLACE.test(key)) return null;
  return US_IDS[key] ? `us-${US_IDS[key]}` : key;
}
export const placeKeys = (ids: unknown, most = 60): string[] =>
  Array.isArray(ids) ? [...new Set(ids.map(placeKey).filter(key => key !== null))].slice(0, most) : [];
export const placeHref = (key: string): string => (key.startsWith('us-') ? `/colleges/${key.slice(3)}` : `/universities/${key}`);
export const postHref = (id: string): string => `/community/${id}`;

export const KINDS = {question: 'Question', talk: 'Discussion', poll: 'Poll', news: 'News', deadline: 'Deadline', change: 'Change'} as const;
export type Kind = keyof typeof KINDS;
export const OFFICIAL_KINDS: readonly Kind[] = ['news', 'deadline', 'change']; // only the university itself writes these
export const isKind = (value: unknown): value is Kind => typeof value === 'string' && Object.hasOwn(KINDS, value);

export const TOPICS = {
  admissions: 'Getting in',
  money: 'Money and aid',
  tests: 'Tests and English',
  essays: 'Essays',
  visa: 'Visa and moving',
  life: 'Student life',
  choosing: 'Which one to choose',
} as const;
export type Topic = keyof typeof TOPICS;
export const isTopic = (value: unknown): value is Topic => typeof value === 'string' && Object.hasOwn(TOPICS, value);

// Which posts: everything with the communities of the reader first, only those, or only what universities wrote.
export const TABS = {all: 'For you', mine: 'Following', news: 'News'} as const;
export type Tab = keyof typeof TABS;
export const isTab = (value: unknown): value is Tab => typeof value === 'string' && Object.hasOwn(TABS, value);
// In which order. The last one shows only questions that wait for an answer.
export const SORTS = {hot: 'Hot', new: 'New', top: 'Top', open: 'No answer yet'} as const;
export type Sort = keyof typeof SORTS;
export const isSort = (value: unknown): value is Sort => typeof value === 'string' && Object.hasOwn(SORTS, value);
// News are read from the newest down.
export const usualSort = (tab: string): Sort => (tab === 'all' || tab === 'mine' ? 'hot' : 'new');
// The best posts of how many days.
export const RANGES = {day: 'Today', week: 'This week', month: 'This month', year: 'This year', all: 'All time'} as const;
export type Range = keyof typeof RANGES;
export const RANGE_DAYS: Record<Range, number> = {day: 1, week: 7, month: 31, year: 366, all: 0};
export const isRange = (value: unknown): value is Range => typeof value === 'string' && Object.hasOwn(RANGES, value);

export const LIMITS = {titleMin: 6, title: 140, post: 5000, answerMin: 2, answer: 3000, about: 700, reason: 300, message: 2000, email: 120, job: 80, person: 60, search: 60, option: 80};
export const POLL = {least: 2, most: 6, days: [1, 3, 7]} as const;
// How often one person can do something in a day.
export const PER_DAY = {post: 6, answer: 60, vote: 400, save: 400, ballot: 100, report: 20, claim: 3, star: 600, message: 3, enter: 200, invite: 10, inviteAll: 200};
export const PER_PAGE = 20;
export const REPORTS_TO_HIDE = 3; // so many people must report a post before it waits for a check
export const FOLDED_AT = -3; // an answer that so many more people vote down than up is folded away
export const INVITE_DAYS = 90; // so long the personal link of a university works
export const NEW_FOR = 24 * 60 * 60; // seconds in which a new account cannot add links, which stops most spam

// Text as people type it: line breaks stay, invisible and direction-changing characters go.
export function cleanText(value: unknown): string {
  if (typeof value !== 'string') return '';
  return value
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t\u00a0]/g, ' ')
    .replace(/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u200b\u200e\u200f\u202a-\u202e\u2060-\u2069\ufeff]/g, '')
    .replace(/ +\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
export const cleanLine = (value: unknown): string => cleanText(value).replace(/\s+/g, ' ');

export function cleanLink(value: unknown): string {
  try {
    const url = new URL(cleanLine(value));
    // "https://cuhk.edu.cn@evil.example" only looks like the site of a university.
    return /^https?:$/.test(url.protocol) && !url.username && !url.password && parseHost(url.hostname) && url.href.length <= 500 ? url.href : '';
  } catch {
    return '';
  }
}

// A link as people read it: the site, and the page without the signs that browsers use for other letters. A link with
// broken signs, or with letters that turn the direction of the text, is shown as it is.
export function linkParts(href: string): {site: string; page: string} {
  const url = new URL(href);
  let page = url.pathname;
  try {
    const readable = decodeURI(page);
    if (cleanLine(readable) === readable) page = readable;
  } catch {
    // It stays as it is.
  }
  return {site: url.hostname.replace(/^www\./, ''), page: page === '/' ? '' : page};
}

// Text and the links in it. A dot or a bracket after a link belongs to the sentence.
export type Piece = {text: string; href?: string};
export function pieces(line: string): Piece[] {
  const found: Piece[] = [];
  let from = 0;
  for (const match of line.matchAll(/https?:\/\/[^\s<>"']+/gi)) {
    const text = match[0].replace(/[.,;:!?)\]}…]+$/, '');
    const href = cleanLink(text);
    if (!href) continue;
    if (match.index > from) found.push({text: line.slice(from, match.index)});
    found.push({text: text.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, ''), href});
    from = match.index + text.length;
  }
  if (from < line.length) found.push({text: line.slice(from)});
  return found;
}
export const hasLink = (text: string): boolean => /https?:\/\/|\bwww\.|\bt\.me\//i.test(text);
// A phone number, an email or a Telegram name. Everyone can read a post, so the form warns before it goes out.
export const hasContact = (text: string): boolean => /[\w.+-]+@[\w-]+\.[a-z]{2,}|(^|\s)@[a-z]\w{4,}|\bt\.me\/|\+?\d[\d ()-]{8,}\d/i.test(text);

// Names. Everyone chooses one; a name that sounds like a university or like us could fool others.
const NAME = /^[\p{L}\p{N}](?:[\p{L}\p{M}\p{N} ._'’-]*[\p{L}\p{M}\p{N}])?$/u;
const KEPT = /novara|admin|moderator|official|support|universit|college|institut|deleted|админ|модератор|университет|институт|大学|学院|官方/i;
export function nameProblem(name: string): string {
  const letters = [...name].length;
  if (letters < 2 || letters > 24) return 'A name has 2 to 24 letters.';
  if (!NAME.test(name)) return 'Use letters, numbers and spaces.';
  if (KEPT.test(name)) return 'Names like this are for universities and for us. Please choose another one.';
  return '';
}
// "Ali Baba", "ali_baba" and "ALI.BABA" are one name.
export const nameKey = (name: string): string => name.normalize('NFKC').toLowerCase().replace(/[ ._'’-]+/g, '');
export const personHref = (name: string): string => `/u/${encodeURIComponent(nameKey(name))}`;

// Votes are 1, -1 or 0. Nobody sees a number below 0: a bad post sinks, and that is enough.
export const shown = (score: number): number => Math.max(0, score);
// Hot first: ten times the votes are worth two days, and two answers are worth one vote.
export function hotOf(score: number, answers: number, created: number): number {
  const weight = score < 0 ? score : score + answers / 2;
  return Math.round((Math.sign(weight) * Math.log10(1 + Math.abs(weight)) + created / (2 * 86400)) * 1e5) / 1e5;
}

export function ago(then: number, now: number): string {
  const seconds = Math.max(0, now - then);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h ago`;
  const days = Math.floor(seconds / 86400);
  if (days < 7) return days === 1 ? 'yesterday' : `${days} days ago`;
  return new Date(then * 1000).toLocaleDateString('en-US', {month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
}
// The same for a list, where it stands on every line: "5 h", "3 d", "Dec 3".
export function since(then: number, now: number): string {
  const seconds = Math.max(0, now - then);
  if (seconds < 60) return 'now';
  if (seconds < 3600) return `${Math.floor(seconds / 60)} min`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)} h`;
  if (seconds < 7 * 86400) return `${Math.floor(seconds / 86400)} d`;
  const far = seconds > 300 * 86400;
  return new Date(then * 1000).toLocaleDateString('en-US', {month: 'short', day: 'numeric', ...(far && {year: 'numeric'}), timeZone: 'UTC'});
}
// 1250 → "1.3K", for the small numbers next to the arrows.
export const few = (count: number): string => (count < 1000 ? String(count) : `${(count / 1000).toFixed(count < 9950 ? 1 : 0).replace(/\.0$/, '')}K`);

export const isEmail = (value: string): boolean => value.length <= LIMITS.email && /^[a-z0-9._%+'-]+@[^\s@]+$/i.test(value) && Boolean(parseHost(value.split('@')[1].toLowerCase()));
// Universities whose email has another address than their website.
const MAILS: Record<string, string> = {'ust.hk': 'hkust.edu.hk'};
// 'office@admissions.cuhk.edu.cn' belongs to 'https://www.cuhk.edu.cn/en'.
export function sameUniversity(email: string, website: string | null | undefined): boolean {
  const [mail, site] = [parseHost(email.split('@')[1]?.toLowerCase()), hostOf(website)];
  return Boolean(mail && site && (MAILS[baseOf(mail)] ?? baseOf(mail)) === baseOf(site));
}

// '2027-01-15' if that day exists.
export function parseDay(value: unknown): string {
  if (typeof value !== 'string' || !/^20\d\d-\d\d-\d\d$/.test(value)) return '';
  const day = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(day.getTime()) && day.toISOString().slice(0, 10) === value ? value : '';
}
export const showDay = (day: string): string =>
  new Date(`${day}T00:00:00Z`).toLocaleDateString('en-US', {weekday: 'long', month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});

export const plural = (count: number, one: string, many = `${one}s`): string => `${count.toLocaleString('en-US')} ${count === 1 ? one : many}`;
