'use client';
import {useEffect, useMemo, useState, type ReactNode} from 'react';
import {CalendarPlus} from 'lucide-react';
import {BRAND} from '../brand';
import {DayTitle, DeadlineRow, LightBoard, OnlyButtons, only, type Only} from '../deadline-board';
import {byDay, calendarFile, isSaved, upcoming, type Deadline} from '../deadlines';
import {useAddress} from '../explorer-shell';
import {useSaved} from '../site-chrome';
import {useToday} from '../today';

type Where = 'everywhere' | 'us' | 'asia' | 'scholarships';
const PLACES: [Where, string][] = [['everywhere', 'Everywhere'], ['us', 'United States'], ['asia', 'Asia'], ['scholarships', 'Government scholarships']];
type Query = {where: Where; show: Only};

const parse = (params: URLSearchParams): Query => ({
  where: PLACES.find(([key]) => key === params.get('where'))?.[0] ?? 'everywhere',
  show: (['mine', 'free'] as const).find(key => key === params.get('show')) ?? 'all',
});
const toSearch = ({where, show}: Query): string => new URLSearchParams({...(where !== 'everywhere' && {where}), ...(show !== 'all' && {show})}).toString();
const isThere = (item: Deadline, where: Where) =>
  where === 'everywhere' || (where === 'us' ? item.kind === 'college' : where === 'asia' ? item.kind === 'university' : item.kind === 'scholarship');

function saveCalendar(items: Deadline[]) {
  const url = URL.createObjectURL(new Blob([calendarFile(items, BRAND.url, new Date())], {type: 'text/calendar'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = `${BRAND.short}-deadlines.ics`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function DeadlineList({deadlines, today: atRequest, children}: {deadlines: Deadline[]; today: string; children: ReactNode}) {
  const today = useToday(atRequest);
  const {saved} = useSaved();
  const [query, setQuery] = useAddress('/deadlines', parse, toSearch);
  const [picked, setPicked] = useState('');
  const ahead = useMemo(() => upcoming(deadlines, today), [deadlines, today]);
  const mine = useMemo(() => ahead.filter(item => isSaved(item, saved)), [ahead, saved]);
  const shown = useMemo(() => only(ahead, query.show, saved).filter(item => isThere(item, query.where)), [ahead, query, saved]);
  const days = byDay(shown);
  const chosen = days.some(day => day.date === picked) ? picked : days[0]?.date;

  const goTo = (date: string) => {
    setPicked(date);
    document.getElementById(date)?.scrollIntoView({behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth'});
  };
  // A link from the home page opens one day: /deadlines#2027-01-15
  useEffect(() => {
    const date = window.location.hash.slice(1);
    if (date) goTo(date);
  }, []);

  return (
    <>
      <section className="cx-heading">
        <h1>What closes next.</h1>
        <p className="lead">{ahead.length} closing dates for students who start in 2027. The list gets shorter every day.</p>
      </section>
      <div className="dates-filters">
        <nav className="cx-chips" aria-label="Where">
          {PLACES.map(([key, label]) => (
            <button key={key} type="button" className={`cx-chip${query.where === key ? ' cx-chip-active' : ''}`} aria-pressed={query.where === key} onClick={() => setQuery({...query, where: key})}>{label}</button>
          ))}
        </nav>
        <OnlyButtons value={query.show} onChange={show => setQuery({...query, show})} />
      </div>
      {days.length ? (
        <>
          <div className="dates-board"><LightBoard deadlines={shown} saved={saved} today={today} chosen={chosen} onChoose={goTo} /></div>
          {mine.length > 0 && (
            <p className="dates-mine">
              <button type="button" className="secondary" onClick={() => saveCalendar(mine)}><CalendarPlus size={17} /> Put my {mine.length === 1 ? 'date' : `${mine.length} dates`} in my calendar</button>
              <span>A file for any calendar, with a reminder 7 days and 1 day before.</span>
            </p>
          )}
          {days.map(day => (
            <section key={day.date} id={day.date} className="dates-day">
              <DayTitle date={day.date} today={today} count={day.items.length} level="h2" />
              <ul className="dl-rows">{day.items.map(item => <DeadlineRow key={item.id} item={item} saved={saved} place />)}</ul>
            </section>
          ))}
        </>
      ) : (
        <p className="dates-empty">
          {query.show === 'mine' && !saved.colleges.length && !saved.universities.length
            ? 'Your list is empty. Press the star of a university, here or in the explorer, and its dates appear here.'
            : 'Nothing here has a closing date ahead.'}{' '}
          <button type="button" className="inline-link" onClick={() => setQuery({where: 'everywhere', show: 'all'})}>Show every date</button>
        </p>
      )}
      {children}
    </>
  );
}
