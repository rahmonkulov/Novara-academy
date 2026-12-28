// What stands next to the talk about a university: the few facts that decide whether someone can apply. They come from
// the data that is checked by hand (admissions-data.ts). Server only: the browser gets the lines, not the data.
import {ADMISSIONS} from '../admissions-data';
import {daysUntil, inDays, monthDay} from '../deadlines';

export type Facts = {checked: string; intake: string; rows: [label: string, value: string, note?: string][]};

const MONEY = /(?:HK\$|US\$|CNY |RMB |KRW )[\d,]*\d/;

export function factsOf(key: string, today: string): Facts | null {
  const info = ADMISSIONS[key];
  if (!info) return null;
  const next = info.dates?.filter(item => item.date >= today).sort((a, b) => a.date.localeCompare(b.date))[0];
  const fee = /^(free|none)\b/i.test(info.applicationFee) ? 'Free' : MONEY.exec(info.applicationFee)?.[0];
  const rows: Facts['rows'] = [];
  if (next) rows.push(['Next deadline', monthDay(next.date), `${next.plan.replace(/\s*\(.*\)$/, '')}, ${inDays(daysUntil(next.date, today))}`]);
  if (info.ieltsMin) rows.push(['IELTS', `${info.ieltsMin.toFixed(1)} or more`]);
  if (fee) rows.push(['Applying costs', fee]);
  if (info.scholarships.length) rows.push(['Scholarships', `${info.scholarships.length} on its page`]);
  return {checked: info.checked, intake: info.intake, rows};
}
