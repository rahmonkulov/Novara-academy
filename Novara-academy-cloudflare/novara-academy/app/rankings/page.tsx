import type {Metadata} from 'next';
import {ArrowRight, ExternalLink} from 'lucide-react';
import {BRAND} from '../brand';
import {formatMoney, formatPercent, formatRate} from '../colleges-lib';
import {placeName} from '../explorer-lib';
import {initials} from '../initials';
import facts from '../home/facts.json';
import {LEIDEN, type Field} from '../leiden-fields';
import {ARTS, ARTS_DATE, artsWebsite} from '../liberal-arts';
import {ELSEWHERE, LeidenCredit, QS, QsCredit, showQs} from '../qs-credit';
import {qsRankOfCollege} from '../qs';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';
import {ordinal} from '../us-standing';
import {FieldTop, type TopRow} from './field-top';
import fields from './fields.json';
import {IVY as ivy, IVY_TITLE, LOW as low} from './ivy';
import {SlopeChart} from './slope-chart';

export const metadata: Metadata = {
  title: `University rankings compared · ${BRAND.name}`,
  description: 'World rankings side by side: QS, the Leiden Ranking for your field, and a ranking of US liberal arts colleges by official numbers.',
};

const longDate = (iso: string) => new Date(iso).toLocaleDateString('en-US', {month: 'long', day: 'numeric', year: 'numeric', timeZone: 'UTC'});
const IN_QS = ARTS.filter(college => qsRankOfCollege(college.id));
const TOP = Object.fromEntries(Object.entries(fields).map(([field, rows]) => [field, rows.map(row => ({...row, country: placeName(row.country)}))])) as unknown as Record<Field, TopRow[]>;

const lastIn = Math.max(...ivy.rows.map(row => row.admit));

// Weights of the QS World University Rankings, from qs.com/insights/world-university-rankings-methodology.
const QS_PARTS = [
  {share: 50, name: 'Research', what: 'What professors think of it (30%) and how often its research is cited (20%)'},
  {share: 20, name: 'Work', what: 'What employers think of it (15%) and how its graduates do (5%)'},
  {share: 15, name: 'International', what: 'Teachers, students and research partners from other countries'},
  {share: 10, name: 'Teaching', what: 'How many students there are for each teacher'},
  {share: 5, name: 'Sustainability', what: 'What it does for the environment and society'},
];

const RANKINGS: {name: string; href?: string; looks: string; use: string; here: string; go?: [string, string]}[] = [
  {name: QS.name, href: QS.url, looks: 'Mostly research and reputation, worldwide', use: 'You compare universities in different countries', here: 'On every university it ranks', go: ['Open the list', '/universities']},
  {name: LEIDEN.short, href: LEIDEN.url, looks: 'How many of its papers are among the 10% most cited in the world, in five fields', use: 'You know your field and want to do research in it', here: 'On every university with enough papers', go: ['Open the list', '/universities?sort=leiden']},
  {name: 'Liberal arts ranking', looks: 'Admission, graduation and pay together, among small teaching colleges only. Our own count from official numbers', use: 'You want small classes and professors who know you', here: `On ${ARTS.length} liberal arts colleges`, go: ['Open the list', '/colleges?list=arts']},
  {name: 'Ranks in the US', looks: 'How hard it is to get in, how many students graduate, what they earn. Official numbers, no opinions', use: 'You choose between US colleges', here: 'On every US college', go: ['Open the list', '/colleges']},
  {name: 'Research citations', href: 'https://openalex.org/', looks: 'How often other researchers use its work', use: 'Your university is too small or too young for the others', here: 'On more than 30,000 universities', go: ['Open the list', '/universities?sort=impact']},
  {name: 'US News Best Colleges', href: ELSEWHERE.usNews.href, looks: 'More than half is about students: who graduates and what they earn. 20% is what other college leaders think', use: 'You want the ranking that Americans mean when they say “top 20”', here: 'On its own site'},
  {name: 'Washington Monthly', href: ELSEWHERE.monthly.href, looks: 'What a US college does for students from poorer families: price, debt, graduation, pay', use: 'You want a US college that is worth its price', here: 'On its own site'},
  {name: 'Times Higher Education', href: ELSEWHERE.the.href, looks: 'Teaching, research, citations, international students and money from companies', use: 'You want a second opinion on a big research university', here: 'On its own site'},
  {name: 'Shanghai Ranking', href: ELSEWHERE.shanghai.href, looks: 'Nobel Prizes, the most cited scientists, papers in Nature and Science', use: 'You want to do science', here: 'On its own site'},
];

// Each light is a college; a gold one gives aid to more than half of its international students.
function Lights({label, counts: [lit, of]}: {label: string; counts: number[]}) {
  return (
    <div className="lights">
      <p><strong>{lit} of {of}</strong> {label}</p>
      <div aria-hidden="true">{Array.from({length: of}, (_, i) => <i key={i} data-lit={i < lit || undefined} />)}</div>
    </div>
  );
}

export default function RankingsPage() {
  return (
    <div className="app-shell">
      <SiteHeader active="rankings" />
      <main className="cx-layout rk">
        <section className="cx-heading">
          <h1>One university.<br /><em>Many ranks.</em></h1>
          <p className="lead">QS ranks {low.name} {ordinal(low.qs)} in the world. In the US, only {low.admit - 1} colleges are harder to get into. Both are true: every ranking measures something else.</p>
        </section>

        <section className="rk-ivy" aria-labelledby="ivy-title">
          <div>
            <h2 id="ivy-title">The Ivy League, twice</h2>
            <p>QS ranks its eight universities between {ordinal(Math.min(...ivy.rows.map(row => row.qs)))} and {ordinal(low.qs)} in the world. Among {ivy.of.toLocaleString('en-US')} US colleges, all eight are in the top {lastIn} by how hard it is to get in.</p>
            <p>Half of a QS score is about research. How hard it is to get in and how many students graduate do not count there at all.</p>
            <SoftLink className="more" href="/colleges?list=ivy">Compare the eight <ArrowRight size={18} /></SoftLink>
          </div>
          <SlopeChart rows={ivy.rows} title={IVY_TITLE} />
        </section>

        <section className="rk-fields" id="fields" aria-labelledby="fields-title">
          <h2 id="fields-title">Best in your field</h2>
          <p>No university is best at everything. The Leiden Ranking counts how many papers of a university are among the 10% most cited in the world, field by field.</p>
          <FieldTop lists={TOP} />
        </section>

        <section className="rk-arts" id="arts" aria-labelledby="arts-title">
          <div>
            <h2 id="arts-title">The colleges that world rankings miss</h2>
            <p>Liberal arts colleges are small. Professors teach the classes, and you choose your major by the end of the second year. They publish little research, so QS has {IN_QS.length === 1 ? `only one of them, ${IN_QS[0].name} at ${showQs(qsRankOfCollege(IN_QS[0].id)!)}` : `only ${IN_QS.length} of them`}, and Leiden has none. Here are {ARTS.length} in one order, by three official numbers together.</p>
            <table className="cds-table">
              <thead><tr><th scope="col" colSpan={2}>College</th><th scope="col">Get in</th><th scope="col">Graduate</th><th scope="col">Pay after 10 years</th></tr></thead>
              <tbody>
                {ARTS.slice(0, 10).map(college => (
                  <tr key={college.id}>
                    <td>{college.place}</td>
                    <th scope="row"><SoftLink href={`/colleges/${college.id}`}><SiteIcon website={artsWebsite(college.id)} text={initials(college.name)} />{college.name}</SoftLink></th>
                    <td>{formatRate(college.admit.value)}</td>
                    <td>{formatPercent(college.graduate.value)}</td>
                    <td>{formatMoney(college.earn.value)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <SoftLink className="more" href="/colleges?list=arts">See all of them <ArrowRight size={18} /></SoftLink>
          </div>
          <aside>
            <h3>They pay for international students more often</h3>
            <p>Every light is a college. The gold ones give aid to more than half of their international students.</p>
            <Lights label="liberal arts colleges" counts={facts.generous.arts} />
            <Lights label="other colleges and universities" counts={facts.generous.others} />
            <SoftLink className="more" href="/colleges/cds?sort=aid">Sort them by aid <ArrowRight size={18} /></SoftLink>
          </aside>
        </section>

        <section className="rk-qs" aria-labelledby="qs-title">
          <h2 id="qs-title">What is in a QS score</h2>
          <ul>
            {QS_PARTS.map(part => (
              <li key={part.name} style={{'--share': part.share} as React.CSSProperties}>
                <strong>{part.share}%</strong>
                <span>{part.name}</span>
                <i aria-hidden="true" />
                <p>{part.what}</p>
              </li>
            ))}
          </ul>
        </section>

        <section className="rk-which" aria-labelledby="which-title">
          <h2 id="which-title">Which one to use</h2>
          <div className="rk-table" role="region" aria-label="Rankings compared" tabIndex={0}>
            <table className="cds-table">
              <thead><tr><th scope="col">Ranking</th><th scope="col">It looks at</th><th scope="col">Use it when</th><th scope="col">Where</th></tr></thead>
              <tbody>
                {RANKINGS.map(item => (
                  <tr key={item.name}>
                    <th scope="row">{item.href ? <a href={item.href} target="_blank" rel="noopener noreferrer">{item.name} <ExternalLink size={13} /></a> : item.name}</th>
                    <td>{item.looks}</td>
                    <td>{item.use}</td>
                    <td>{item.here}{item.go && <SoftLink className="inline-link" href={item.go[1]}>{item.go[0]}</SoftLink>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="cx-fine">US News, Washington Monthly, Times Higher Education and Shanghai do not let other sites copy their lists, so we send you to them.</p>
        </section>

        <p className="cx-fine rk-source"><QsCredit /> <LeidenCredit /> A place needs at least 1,000 papers from 2021 to 2024, or 500 in one field; both are settings of the ranking. Ranks in the US: our own count of official numbers from the U.S. Department of Education’s <a className="inline-link" href="https://collegescorecard.ed.gov/" target="_blank" rel="noopener noreferrer">College Scorecard</a>, for {ivy.of.toLocaleString('en-US')} four-year colleges with at least 300 undergraduates, on December 28, 2026. Liberal arts ranking: the average of a college’s places by admission rate, graduation rate and median pay among the colleges that the Carnegie Classification calls “Arts &amp; Sciences Focus”, on {longDate(ARTS_DATE)}. Aid: the newest Common Data Set of {facts.generous.arts[1] + facts.generous.others[1]} colleges.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
