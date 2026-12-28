import {redirect} from 'next/navigation';
import {ArrowRight} from 'lucide-react';
import {allDeadlines, UNIVERSITIES} from './all-deadlines';
import collegeRows from './cds-data/colleges.json';
import {readFeed} from './community/posts';
import {visit} from './community/visit';
import {COLLEGE_DATES} from './deadlines-data';
import {addDays, monthDay, upcoming} from './deadlines';
import {GOVERNMENT_SCHOLARSHIPS} from './government-scholarships';
import {ClosingNext} from './home/closing-next';
import facts from './home/facts.json';
import {Hero} from './home/hero';
import {StartBand} from './home/start-band';
import {Talk} from './home/talk';
import {Count, GapChart, PayBars} from './home/visuals';
import {IVY, IVY_TITLE, LOW} from './rankings/ivy';
import {SlopeChart} from './rankings/slope-chart';
import {SiteFooter} from './site-footer';
import {SiteHeader} from './site-header';
import {SoftLink} from './soft-link';
import type {Known} from './university-search';
import {ordinal} from './us-standing';

export const dynamic = 'force-dynamic'; // the page counts the days, so it is drawn anew for every visit

const KNOWN: Known[] = [
  ...(collegeRows as (string | number)[][]).map(([id, name, short, aliases, city, state]) => ({href: `/colleges/${id}`, name: String(short), aka: `${name} ${aliases}`, place: `${city}, ${state}`})),
  ...Object.entries(UNIVERSITIES).map(([id, {name, aka, city}]) => ({href: `/universities/${id}`, name, aka, place: city})),
];
const FREE = COLLEGE_DATES.filter(([, , , , , , , fee]) => fee === 0);

function Question({id, title, children, visual, href, link}: {id: string; title: string; children: React.ReactNode; visual: React.ReactNode; href: string; link: string}) {
  return (
    <article className="ask" aria-labelledby={id}>
      <div className="ask-text">
        <h3 id={id}>{title}</h3>
        <p>{children}</p>
        <SoftLink className="more" href={href}>{link} <ArrowRight size={18} /></SoftLink>
      </div>
      <div className="ask-visual">{visual}</div>
    </article>
  );
}

export default async function Home({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const params = await searchParams;
  // The questionnaire lived here until December 2026.
  if ('resume' in params) redirect('/fit?resume=1');
  if ('delete' in params) redirect('/fit?delete=1');

  const today = new Date().toISOString().slice(0, 10);
  const deadlines = upcoming(allDeadlines(), addDays(today, -1)); // somewhere it is still yesterday
  const talk = await visit((db, reader) => readFeed(db, {tab: 'popular', most: 4}, reader));

  return (
    <div className="home">
      <SiteHeader night />
      <main>
        <div data-night>
          <Hero deadlines={deadlines} known={KNOWN} today={today} />
          <ClosingNext deadlines={deadlines} today={today} />
        </div>

        <section className="asks wrap" aria-labelledby="asks-title">
          <header>
            <h2 id="asks-title">Ask what the brochure leaves out.</h2>
            <p>Every answer comes from a file that the college or the government published.</p>
          </header>
          <Question
            id="ask-gap"
            title="Is it harder for international students?"
            visual={<GapChart rates={facts.rates} />}
            href="/colleges/cds"
            link={`Compare all ${facts.colleges} colleges`}
          >
            Usually, yes. At {facts.lower} of {facts.rates.length} colleges, international applicants get in less often than everyone else. The widest gap: {facts.gap.name.split(':')[0]} admits {Math.round(facts.gap.all)}% of all applicants and {Math.round(facts.gap.international)}% of the international ones.
          </Question>
          <Question
            id="ask-rank"
            title="Which ranking should I trust?"
            visual={<div className="slope-card"><SlopeChart rows={IVY.rows} title={IVY_TITLE} /></div>}
            href="/rankings"
            link="Compare the rankings"
          >
            Not only one. QS ranks {LOW.name} {ordinal(LOW.qs)} in the world, but only {LOW.admit - 1} US colleges are harder to get into. Half of a QS score is about research. How hard it is to get in does not count there.
          </Question>
          <Question
            id="ask-pay"
            title="Does any college pay for international students?"
            visual={<PayBars payers={facts.payers} />}
            href="/colleges/cds?sort=aid"
            link="Sort colleges by aid"
          >
            Some do, almost in full. At these {facts.payers.length}, more than half of the international students get aid from the college. The gold part is the average aid for one year, the bar is the whole price.
          </Question>
          <Question
            id="ask-fee"
            title="Where can I apply for free?"
            visual={<ul className="free">{FREE.map(([id, name]) => <li key={id}><SoftLink href={`/colleges/${id}`}>{name.split(':')[0]}</SoftLink></li>)}</ul>}
            href="/deadlines?show=free"
            link="Their closing dates"
          >
            {FREE.length} of the {COLLEGE_DATES.length} US colleges on our deadlines list charge international students nothing. Most of the others ask for $50 to $100 each.
          </Question>
          <Question
            id="ask-gov"
            title="Who pays for everything?"
            visual={(
              <ul className="gov">
                {GOVERNMENT_SCHOLARSHIPS.map(item => (
                  <li key={item.id}>
                    <SoftLink href={`/scholarships#${item.id}`}>
                      <strong>{item.country}</strong>
                      <span>{item.name}</span>
                      <em>{item.closes && item.closes.date >= today ? `${item.closes.expected ? 'Usually closes' : 'Closes'} ${monthDay(item.closes.date)}` : item.opens}</em>
                    </SoftLink>
                  </li>
                ))}
              </ul>
            )}
            href="/scholarships"
            link="What each one covers"
          >
            Governments do. These {GOVERNMENT_SCHOLARSHIPS.length} cover the whole tuition and pay you every month. Most add a room or money for one, some also your flights.
          </Question>
        </section>

        <StartBand />

        <Talk posts={talk?.posts ?? []} />

        <section className="origin wrap" aria-labelledby="origin-title">
          <h2 id="origin-title">Where the numbers come from</h2>
          <ul>
            <li><Count value={30000} suffix="+" /><p><strong>universities in 200 countries</strong>with their research, from <a href="https://openalex.org/" target="_blank" rel="noreferrer">OpenAlex</a>, an open catalogue.</p></li>
            <li><Count value={facts.answers} /><p><strong>answers by {facts.colleges} US colleges</strong>read from the Common Data Set that each of them fills in every year.</p></li>
            <li><Count value={COLLEGE_DATES.length} /><p><strong>US colleges with this season’s dates</strong>from <a href="https://content.commonapp.org/Files/ReqGrid.pdf" target="_blank" rel="noreferrer">Common App’s list</a> of December 4, 2026.</p></li>
            <li><Count value={Object.keys(UNIVERSITIES).length} /><p><strong>universities in Hong Kong, China and South Korea</strong>checked by hand on their own admissions pages.</p></li>
          </ul>
          <p className="origin-note">Admission rates and prices of every US college are from the U.S. Department of Education’s <a href="https://collegescorecard.ed.gov/" target="_blank" rel="noreferrer">College Scorecard</a>.</p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
