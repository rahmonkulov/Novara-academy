'use client';
import {CalendarPlus} from 'lucide-react';
import {BRAND} from './brand';
import {COMMON_APP, SEASON, type PlanCode} from './deadlines-data';
import {daysUntil, googleCalendarUrl, inDays, monthDay, type Deadline} from './deadlines';
import {PLAN_NAMES, type Season} from './season';
import {useToday} from './today';

// The closing dates of one university, on its own page: what is over, and what comes next.
type Plan = {name: string; date: string | null; binding?: boolean};

function SeasonStrip({kind, id, name, plans, today: atRequest, children}: {kind: Deadline['kind']; id: string; name: string; plans: Plan[]; today: string; children: React.ReactNode}) {
  const today = useToday(atRequest);
  const next = plans.find(plan => plan.date && plan.date >= today);
  return (
    <section className="season" aria-label={`Closing dates for fall ${SEASON}`}>
      <ol>
        {plans.map(plan => {
          const days = plan.date ? daysUntil(plan.date, today) : null;
          const over = days != null && days < 0;
          return (
            <li key={plan.name + plan.date} data-state={over ? 'over' : plan === next ? 'next' : undefined}>
              <span>{plan.name}{plan.binding ? ' (binding)' : ''}</span>
              <strong>{plan.date ? monthDay(plan.date) : 'No closing date'}</strong>
              <em>{days == null ? 'while there are places' : over ? 'closed' : `closes ${inDays(days)}`}</em>
              {plan.date && !over && (
                <a href={googleCalendarUrl({id: `${id}-${plan.date}`, date: plan.date, kind, ref: id, name, city: '', country: '', plan: plan.name, at: [0, 0]}, BRAND.url)} target="_blank" rel="noreferrer" title="Add to Google Calendar" aria-label={`Add ${plan.name} to Google Calendar`}><CalendarPlus size={18} /></a>
              )}
            </li>
          );
        })}
      </ol>
      <p>{children}</p>
    </section>
  );
}

const WAIVER = {yes: ' It accepts the Common App fee waiver.', us: ' The Common App fee waiver is only for US students.', no: ' It does not accept the Common App fee waiver.', '': ''};

export function CollegeSeason({college, id, season, today}: {college: string; id: number; season: Season; today: string}) {
  const early: PlanCode[] = ['ed', 'ed2'];
  return (
    <SeasonStrip kind="college" id={String(id)} name={college} today={today} plans={season.plans.map(({code, date}) => ({name: PLAN_NAMES[code], date, binding: early.includes(code)}))}>
      {season.fee ? `International students pay $${season.fee} to apply.${WAIVER[season.waiver]}` : 'Applying is free for international students.'}{' '}
      Dates for fall {SEASON}{' '}
      {id === 166683
        ? <>from <a href="https://mitadmissions.org/apply/firstyear/deadlines-requirements/" target="_blank" rel="noreferrer">MIT’s own page</a>.</>
        : <>from <a href={COMMON_APP.url} target="_blank" rel="noreferrer">Common App’s list</a> of {COMMON_APP.updated}.</>}{' '}
      Check the hour on the college’s website.
    </SeasonStrip>
  );
}

export function UniversitySeason({id, name, dates, checked, today}: {id: string; name: string; dates: {date: string; plan: string}[]; checked: string; today: string}) {
  return (
    <SeasonStrip kind="university" id={id} name={name} today={today} plans={dates.map(({date, plan}) => ({name: plan.replace(/ \(.*\)$/, ''), date}))}>
      Dates from the university’s own page, checked in {checked}. Look there for the hour before you apply.
    </SeasonStrip>
  );
}
