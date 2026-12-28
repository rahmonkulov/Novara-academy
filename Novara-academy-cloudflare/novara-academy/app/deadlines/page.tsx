import type {Metadata} from 'next';
import {allDeadlines} from '../all-deadlines';
import {COLLEGE_DATES, COMMON_APP, DATES_CHECKED, SEASON} from '../deadlines-data';
import {addDays, upcoming} from '../deadlines';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {DeadlineList} from './deadline-list';

export const dynamic = 'force-dynamic'; // the list starts today
export const metadata: Metadata = {
  title: `University deadlines for fall ${SEASON} · ${BRAND.name}`,
  description: `What closes next: this season’s dates for ${COLLEGE_DATES.length} US colleges, universities in Hong Kong, China and South Korea, and government scholarships.`,
};

export default function DeadlinesPage() {
  const today = new Date().toISOString().slice(0, 10);
  const deadlines = upcoming(allDeadlines(), addDays(today, -1)); // somewhere it is still yesterday
  return (
    <div className="app-shell">
      <SiteHeader active="deadlines" />
      <main className="cx-layout dates">
        <DeadlineList deadlines={deadlines} today={today}>
          <section className="dates-notes" aria-label="About these dates">
            <div>
              <h2>Before you count on a date</h2>
              <p>Colleges close at different hours, some at midnight where you live, some at midnight where they are. Send your application a day early and check the college’s own page first.</p>
            </div>
            <div>
              <h2>What the plans mean</h2>
              <p><strong>Early Decision</strong> is binding: if they say yes, you must go there and take back your other applications. Only one college can get it. <strong>Early Action</strong> and <strong>Regular Decision</strong> leave you free until May.</p>
            </div>
            <div>
              <h2>Where they come from</h2>
              <p>US colleges: <a href={COMMON_APP.url} target="_blank" rel="noreferrer">{COMMON_APP.name}</a>, updated {COMMON_APP.updated}. MIT and universities outside the US: their own pages. Fees are for international students. Checked on {DATES_CHECKED}.</p>
            </div>
          </section>
        </DeadlineList>
      </main>
      <SiteFooter />
    </div>
  );
}
