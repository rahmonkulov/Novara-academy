// Closing dates: counting days, grouping, calendars. Pure functions only; the dates come from all-deadlines.ts.
//
// A date is a plain day ("2027-01-01"), never a moment. Colleges close at different hours, so the site counts
// days and sends the student to the official page for the hour.

export type Deadline = {
  id: string;
  date: string;
  kind: 'college' | 'university' | 'scholarship';
  ref: string; // College Scorecard ID, OpenAlex ID or scholarship ID
  name: string;
  city: string;
  country: string; // two letters
  plan: string;
  binding?: boolean; // only a plan where a yes means you must go
  fee?: number; // for international students, in US dollars; 0 = free
  expected?: boolean; // the usual date, this year's is not announced yet
  at: [lat: number, lng: number];
};

const DAY = 86_400_000;
const utc = (date: string) => Date.parse(`${date}T00:00:00Z`);
const pad = (value: number) => String(value).padStart(2, '0');

export const isDay = (date: string): boolean => /^\d{4}-\d\d-\d\d$/.test(date) && new Date(utc(date)).toISOString().slice(0, 10) === date;
// The day it is for the visitor, not in London.
export const localDay = (now: Date): string => `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
export const addDays = (date: string, days: number): string => new Date(utc(date) + days * DAY).toISOString().slice(0, 10);
export const daysUntil = (date: string, today: string): number => Math.round((utc(date) - utc(today)) / DAY);

const format = (options: Intl.DateTimeFormatOptions) => {
  const formatter = new Intl.DateTimeFormat('en-US', {...options, timeZone: 'UTC'});
  return (date: string) => formatter.format(new Date(utc(date)));
};
export const longDay = format({weekday: 'long', month: 'long', day: 'numeric'}); // Friday, January 1
export const monthDay = format({month: 'long', day: 'numeric'}); // January 1
export const weekday = format({weekday: 'short'}); // Fri

export function inDays(days: number): string {
  if (days < 0) return 'closed';
  return days === 0 ? 'today' : days === 1 ? 'tomorrow' : `in ${days} days`;
}

export const upcoming = (deadlines: readonly Deadline[], today: string): Deadline[] => deadlines.filter(item => item.date >= today);

export type Day = {date: string; items: Deadline[]};
export function byDay(deadlines: readonly Deadline[]): Day[] {
  const days = new Map<string, Deadline[]>();
  for (const item of deadlines) days.set(item.date, [...(days.get(item.date) ?? []), item]);
  return [...days].map(([date, items]) => ({date, items})).sort((a, b) => a.date.localeCompare(b.date));
}

export type Saved = {colleges: readonly number[]; universities: readonly string[]};
export const isSaved = (item: Pick<Deadline, 'kind' | 'ref'>, saved: Saved): boolean =>
  item.kind === 'college' ? saved.colleges.includes(Number(item.ref)) : item.kind === 'university' && saved.universities.includes(item.ref);

export const pageOf = (item: Pick<Deadline, 'kind' | 'ref'>): string =>
  item.kind === 'college' ? `/colleges/${item.ref}` : item.kind === 'university' ? `/universities/${item.ref}` : `/scholarships#${item.ref}`;

// The lights the home page shows one after another: one place for each of the next closing days. It takes the country
// that was shown least so far and no place twice, so the tour goes around the world. Every day and every round picks others.
export function tour(deadlines: readonly Deadline[], today: string, round = 0): Deadline[] {
  const turn = Math.floor(utc(today) / DAY) + round;
  const days = byDay(upcoming(deadlines, today));
  const walk = (mostPerCountry: number): Deadline[] => {
    const stops: Deadline[] = [];
    const shown = (item: Deadline) => stops.filter(stop => stop.country === item.country).length;
    for (const {items} of days) {
      const fresh = items.filter(item => shown(item) < mostPerCountry && !stops.some(stop => stop.ref === item.ref));
      const least = Math.min(...fresh.map(shown));
      const pool = fresh.filter(item => shown(item) === least);
      if (pool.length) stops.push(pool[turn % pool.length]);
    }
    return stops.slice(0, 10);
  };
  const stops = walk(2);
  return stops.length >= 6 ? stops : walk(10); // late in the season few countries are left
}

const title = (item: Deadline) => `${item.name}: ${item.plan} closes`;
const compact = (date: string) => date.replaceAll('-', '');

export function googleCalendarUrl(item: Deadline, origin: string): string {
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({
    action: 'TEMPLATE',
    text: title(item),
    dates: `${compact(item.date)}/${compact(addDays(item.date, 1))}`,
    details: `Check the hour on the official page before you apply. ${origin}${pageOf(item)}`,
  })}`;
}

// A calendar file with a reminder 7 days and 1 day before each date. Lines end with CRLF (RFC 5545).
export function calendarFile(items: readonly Deadline[], origin: string, stamp: Date): string {
  const text = (value: string) => value.replace(/[\\;,]/g, '\\$&');
  const reminder = (days: number, item: Deadline) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text(title(item))}`, `TRIGGER:-P${days}D`, 'END:VALARM'];
  return [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Novara Academy//Deadlines//EN',
    ...items.flatMap(item => [
      'BEGIN:VEVENT', `UID:${item.id}@novara-academy`, `DTSTAMP:${stamp.toISOString().replace(/[-:]|\.\d+/g, '')}`,
      `DTSTART;VALUE=DATE:${compact(item.date)}`, `DTEND;VALUE=DATE:${compact(addDays(item.date, 1))}`,
      `SUMMARY:${text(title(item))}`, `URL:${origin}${pageOf(item)}`, ...reminder(7, item), ...reminder(1, item), 'END:VEVENT',
    ]),
    'END:VCALENDAR', '',
  ].join('\r\n');
}
