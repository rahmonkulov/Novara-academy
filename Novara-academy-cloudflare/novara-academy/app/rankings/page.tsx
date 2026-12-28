import type {Metadata} from 'next';
import {ArrowRight, ExternalLink} from 'lucide-react';
import {BRAND} from '../brand';
import {ELSEWHERE, QS, QsCredit} from '../qs-credit';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {SoftLink} from '../soft-link';
import {ordinal} from '../us-standing';
import ivy from './ivy.json';
import {SlopeChart} from './slope-chart';

export const metadata: Metadata = {
  title: `University rankings compared · ${BRAND.name}`,
  description: 'Why QS ranks Dartmouth 270th in the world, and what else to look at: world rankings and official numbers about US colleges, side by side.',
};

const low = ivy.rows.reduce((a, b) => (b.qs > a.qs ? b : a));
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
  {name: 'Ranks in the US', looks: 'How hard it is to get in, how many students graduate, what they earn. Official numbers, no opinions', use: 'You choose between US colleges', here: 'On every US college', go: ['Open the list', '/colleges']},
  {name: 'Research citations', href: 'https://openalex.org/', looks: 'How often other researchers use its work', use: 'Your university is too small or too young for QS', here: 'On more than 30,000 universities', go: ['Open the list', '/universities?sort=impact']},
  {name: 'US News Best Colleges', href: ELSEWHERE[0].href, looks: 'More than half is about students: who graduates and what they earn. 20% is what other college leaders think', use: 'You want the ranking that Americans mean when they say “top 20”', here: 'On its own site'},
  {name: 'Times Higher Education', href: ELSEWHERE[1].href, looks: 'Teaching, research, citations, international students and money from companies', use: 'You want a second opinion on a big research university', here: 'On its own site'},
  {name: 'Shanghai Ranking', href: ELSEWHERE[2].href, looks: 'Nobel Prizes, the most cited scientists, papers in Nature and Science', use: 'You want to do science', here: 'On its own site'},
];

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
          <SlopeChart rows={ivy.rows} title="The eight Ivy League universities: their rank in the QS World University Rankings 2027 and their rank among US colleges" />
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
          <p className="cx-fine">US News, Times Higher Education and Shanghai do not let other sites copy their lists, so we send you to them.</p>
        </section>

        <p className="cx-fine rk-source"><QsCredit /> Ranks in the US: our own count of official numbers from the U.S. Department of Education’s <a className="inline-link" href="https://collegescorecard.ed.gov/" target="_blank" rel="noopener noreferrer">College Scorecard</a>, for {ivy.of.toLocaleString('en-US')} four-year colleges with at least 300 undergraduates, on December 28, 2026.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
