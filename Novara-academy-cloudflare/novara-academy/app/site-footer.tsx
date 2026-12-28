import {BRAND} from './brand';
import {SAVED_HREF, placeHref} from './explorer-lib';
import {Logo} from './logo';
import {SoftLink} from './soft-link';

const COLUMNS: {title: string; links: [label: string, href: string][]}[] = [
  {title: 'Universities', links: [['All countries', '/universities'], ['United States', '/colleges'], ['Asia', placeHref('asia')], ['Europe', placeHref('europe')], ['Uzbekistan', placeHref('UZ')]]},
  {title: 'Plan', links: [['Rankings', '/rankings'], ['Deadlines', '/deadlines'], ['Scholarships', '/scholarships'], ['Find my fit', '/fit'], ['Common Data Set', '/colleges/cds']]},
  {title: 'Community', links: [['Questions and answers', '/community'], ['All communities', '/c'], ['News from universities', '/community?tab=news'], ['Rules', '/rules'], ['For universities', '/for-universities'], ['Write to us', '/contact']]},
  {title: 'Yours', links: [['My list', SAVED_HREF], ['Edit my profile', '/fit?resume=1'], ['Privacy', '/privacy'], ['Delete my data', '/fit?delete=1']]},
];
const SOURCES: [string, string][] = [
  ['College Scorecard', 'https://collegescorecard.ed.gov/'],
  ['Common Data Sets', 'https://commondataset.org/'],
  ['Common App', 'https://www.commonapp.org/'],
  ['OpenAlex', 'https://openalex.org/'],
  ['ROR', 'https://ror.org/'],
  ['QS', 'https://www.topuniversities.com/world-university-rankings'],
  ['Leiden Ranking', 'https://open.leidenranking.com/'],
];

export function SiteFooter() {
  return (
    <footer className="sf">
      <div className="sf-in">
        <div className="sf-brand">
          <SoftLink href="/" aria-label={`${BRAND.name}, home`}><Logo /></SoftLink>
          <p>Universities around the world, in numbers you can check.</p>
        </div>
        {COLUMNS.map(column => (
          <nav key={column.title} aria-label={column.title}>
            <h2>{column.title}</h2>
            <ul>{column.links.map(([label, href]) => <li key={href}><SoftLink href={href}>{label}</SoftLink></li>)}</ul>
          </nav>
        ))}
        <div className="sf-end">
          <span suppressHydrationWarning>© {new Date().getFullYear()} {BRAND.name}</span>
          <span>Data from {SOURCES.map(([name, href], i) => <span key={href}>{i > 0 && (i === SOURCES.length - 1 ? ' and ' : ', ')}<a href={href} target="_blank" rel="noreferrer">{name}</a></span>)}. Always check the official page before you apply. University names and icons belong to the universities, and we use them only to show which one is meant.</span>
        </div>
      </div>
    </footer>
  );
}
