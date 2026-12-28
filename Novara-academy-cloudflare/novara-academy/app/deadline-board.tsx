'use client';
import {useEffect, useRef} from 'react';
import {CalendarPlus, Landmark} from 'lucide-react';
import {BRAND} from './brand';
import {addDays, byDay, daysUntil, googleCalendarUrl, inDays, isSaved, longDay, pageOf, type Deadline, type Saved} from './deadlines';
import {SaveButton, toggleCollege, toggleUniversity} from './site-chrome';
import {SoftLink} from './soft-link';

// The board of lights: one column for each of the next days, one light for each university that closes on it.
// Lights on the student's list are gold. Pressing a day chooses it.
const DAYS = 36;
const month = new Intl.DateTimeFormat('en-US', {month: 'short', timeZone: 'UTC'});

export function LightBoard({deadlines, saved, today, chosen, onChoose}: {deadlines: Deadline[]; saved: Saved; today: string; chosen?: string; onChoose: (date: string) => void}) {
  const row = useRef<HTMLOListElement>(null);
  const days = new Map(byDay(deadlines).map(day => [day.date, day.items]));
  // On a phone the board scrolls sideways: keep the chosen day in view.
  useEffect(() => {
    const list = row.current;
    const button = list?.querySelector<HTMLElement>('[aria-pressed=true]');
    if (!list || !button || list.scrollWidth <= list.clientWidth) return;
    const left = button.offsetLeft - list.offsetLeft;
    if (left < list.scrollLeft || left + button.offsetWidth > list.scrollLeft + list.clientWidth) list.scrollTo({left: left - list.clientWidth / 3, behavior: 'smooth'});
  }, [chosen]);
  return (
    <ol className="lb" ref={row}>
      {Array.from({length: DAYS}, (_, i) => addDays(today, i)).map((date, i) => {
        const items = days.get(date) ?? [];
        const mine = items.filter(item => isSaved(item, saved)).length;
        const number = Number(date.slice(8));
        return (
          <li key={date}>
            <button
              type="button"
              disabled={!items.length}
              aria-pressed={date === chosen}
              aria-label={`${longDay(date)}, ${inDays(i)}: ${items.length} ${items.length === 1 ? 'closes' : 'close'}${mine ? `, ${mine} on your list` : ''}`}
              onClick={() => onChoose(date)}
            >
              <span className="lb-lights">{items.map((item, n) => <i key={item.id} data-mine={n < mine || undefined} />)}</span>
              <b>{number}</b>
              <small>{i === 0 ? 'Today' : number === 1 || i === 1 ? month.format(new Date(`${date}T00:00:00Z`)) : ''}</small>
            </button>
          </li>
        );
      })}
    </ol>
  );
}

export function DayTitle({date, today, count, level: Title = 'h3'}: {date: string; today: string; count: number; level?: 'h2' | 'h3'}) {
  const days = daysUntil(date, today);
  return (
    <div className="dl-day">
      <Title>{longDay(date)}</Title>
      <p><b data-soon={days <= 7 || undefined}>{inDays(days)}</b>{count === 1 ? '1 closes' : `${count} close`}</p>
    </div>
  );
}

export function DeadlineRow({item, saved, place = false}: {item: Deadline; saved: Saved; place?: boolean}) {
  return (
    <li className="dl-row">
      {item.kind === 'scholarship'
        ? <span className="dl-gov" title="Government scholarship"><Landmark size={17} /></span>
        : <SaveButton compact saved={isSaved(item, saved)} onToggle={() => (item.kind === 'college' ? toggleCollege(Number(item.ref)) : toggleUniversity(item.ref))} />}
      <div>
        <SoftLink href={pageOf(item)}>{item.name}</SoftLink>
        <span>
          {item.plan}{item.binding ? ', binding' : ''}{item.expected ? ', usual date, not announced yet' : ''}{place ? `. ${item.city}` : ''}
        </span>
      </div>
      {item.fee === 0 ? <b className="dl-free">No fee</b> : item.fee ? <span className="dl-fee">${item.fee} fee</span> : null}
      <a className="dl-calendar" href={googleCalendarUrl(item, BRAND.url)} target="_blank" rel="noreferrer" title="Add to Google Calendar" aria-label={`Add ${item.name} to Google Calendar`}><CalendarPlus size={17} /></a>
    </li>
  );
}

export type Only = 'all' | 'mine' | 'free';
export const only = (deadlines: Deadline[], what: Only, saved: Saved): Deadline[] =>
  what === 'mine' ? deadlines.filter(item => isSaved(item, saved)) : what === 'free' ? deadlines.filter(item => item.fee === 0) : deadlines;

const OPTIONS: [Only, string][] = [['all', 'All'], ['mine', 'My list'], ['free', 'No application fee']];
export function OnlyButtons({value, onChange}: {value: Only; onChange: (value: Only) => void}) {
  return (
    <div className="dl-only" role="group" aria-label="Show">
      {OPTIONS.map(([key, label]) => <button key={key} type="button" aria-pressed={value === key} onClick={() => onChange(key)}>{label}</button>)}
    </div>
  );
}
