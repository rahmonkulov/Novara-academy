'use client';
import {useMemo, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {DayTitle, DeadlineRow, LightBoard, OnlyButtons, only, type Only} from '../deadline-board';
import {byDay, daysUntil, inDays, isSaved, pageOf, upcoming, type Deadline} from '../deadlines';
import {SAVED_HREF} from '../explorer-lib';
import {profileParts} from '../profile-store';
import {useProfileSummary, useSaved} from '../site-chrome';
import {SoftLink} from '../soft-link';
import {useToday} from '../today';

const ROWS = 12;
const BUSY = 5; // the board opens on the next day with this many closing dates

// For a student who has been here before: what is saved, and what closes first.
function Welcome({mine, today, listed}: {mine: Deadline[]; today: string; listed: number}) {
  const summary = useProfileSummary();
  if (!summary && !listed) return null;
  const parts = summary ? profileParts(summary) : [];
  return (
    <div className="wb">
      <div>
        <h2>Welcome back{summary?.firstName ? `, ${summary.firstName}` : ''}.</h2>
        <p>{parts.length ? `Saved on this device: ${parts.join(', ')}.` : 'Your list is saved on this device.'}</p>
      </div>
      {mine.length > 0 && (
        <ol>
          {mine.slice(0, 3).map(item => (
            <li key={item.id}><SoftLink href={pageOf(item)}><strong>{item.name}</strong><span>closes {inDays(daysUntil(item.date, today))}</span></SoftLink></li>
          ))}
        </ol>
      )}
      <div className="wb-go">
        {listed > 0 && <SoftLink href={SAVED_HREF}>Open my list</SoftLink>}
        {summary && <SoftLink href="/fit">{summary.hasReport ? 'Open my report' : 'Continue my profile'}</SoftLink>}
      </div>
    </div>
  );
}

export function ClosingNext({deadlines, today: atRequest}: {deadlines: Deadline[]; today: string}) {
  const today = useToday(atRequest);
  const {saved} = useSaved();
  const [show, setShow] = useState<Only>('all');
  const [picked, setPicked] = useState('');
  const ahead = useMemo(() => upcoming(deadlines, today), [deadlines, today]);
  const mine = useMemo(() => ahead.filter(item => isSaved(item, saved)), [ahead, saved]);
  const shown = useMemo(() => only(ahead, show, saved), [ahead, show, saved]);
  const days = byDay(shown);
  const day = days.find(item => item.date === picked) ?? days.find(item => item.items.length >= BUSY) ?? days[0];
  const listed = saved.colleges.length + saved.universities.length;

  return (
    <section className="closing" aria-labelledby="closing-title">
      <div className="wrap">
        <Welcome mine={mine} today={today} listed={listed} />
        <header className="closing-head">
          <div>
            <h2 id="closing-title">Closing next</h2>
            <p>Each light is a university that stops taking applications that day. Star one and its light turns gold.</p>
          </div>
          <OnlyButtons value={show} onChange={setShow} />
        </header>
        {day ? (
          <>
            <LightBoard deadlines={shown} saved={saved} today={today} chosen={day.date} onChoose={setPicked} />
            <DayTitle date={day.date} today={today} count={day.items.length} />
            <ul className="dl-rows">{day.items.slice(0, ROWS).map(item => <DeadlineRow key={item.id} item={item} saved={saved} />)}</ul>
          </>
        ) : (
          <p className="closing-empty">{show === 'mine' ? 'Nothing on your list has a closing date ahead. Star a university to add it.' : 'No closing dates ahead. The next season opens in August.'}</p>
        )}
        <SoftLink className="more" href={day && day.items.length > ROWS ? `/deadlines#${day.date}` : '/deadlines'}>
          {day && day.items.length > ROWS ? `All ${day.items.length} for this day, and every other date` : 'All deadlines'} <ArrowRight size={18} />
        </SoftLink>
      </div>
    </section>
  );
}
