// What a page needs to show a rank: how to write it and whose it is. Small, for server and browser.
import {LEIDEN} from './leiden-fields';

export const QS = {
  name: 'QS World University Rankings 2027',
  url: 'https://www.topuniversities.com/world-university-rankings',
  ranked: 1504,
};

// '=270' → '270', '701-710' → '701–710'. QS marks a shared place with "=", which a small badge does not explain.
export const showQs = (rank: string): string => rank.replace('=', '').replace('-', '–');

// The rankings that do not let other sites show their lists. `site` is where a search finds one university.
export const ELSEWHERE = {
  usNews: {name: 'US News', href: 'https://www.usnews.com/best-colleges/rankings/national-universities', site: 'usnews.com/best-colleges'},
  usNewsWorld: {name: 'US News', href: 'https://www.usnews.com/education/best-global-universities/rankings', site: 'usnews.com/education/best-global-universities'},
  the: {name: 'Times Higher Education', href: 'https://www.timeshighereducation.com/world-university-rankings', site: 'timeshighereducation.com/world-university-rankings'},
  shanghai: {name: 'Shanghai Ranking', href: 'https://www.shanghairanking.com/', site: 'shanghairanking.com'},
  monthly: {name: 'Washington Monthly', href: 'https://washingtonmonthly.com/college-guide/', site: 'washingtonmonthly.com'},
} as const;
export const findIn = (name: string, site: string): string => `https://www.google.com/search?${new URLSearchParams({q: `${name} site:${site}`})}`;

// The small sign on a card and next to the name of a US college.
export function QsBadge({rank}: {rank?: string | null}) {
  return rank ? <span className="qs-badge" title={QS.name}><span aria-hidden="true">QS</span><span className="sr-only">{QS.name}:</span> {showQs(rank)}</span> : null;
}

// The same for a liberal arts college, which QS leaves out.
export function ArtsBadge({place}: {place?: number | null}) {
  return place ? <span className="qs-badge" title="Our ranking of liberal arts colleges"><span>Liberal arts</span> {place}</span> : null;
}

// QS asks for this line wherever its ranks are shown.
export function QsCredit() {
  return (
    <>
      Ranks: <a className="inline-link" href={QS.url} target="_blank" rel="noopener noreferrer">{QS.name}</a>. Source: QS Quacquarelli Symonds (<a className="inline-link" href="https://www.qs.com/" target="_blank" rel="noopener noreferrer">www.qs.com</a>). With permission. Copyright © QS Quacquarelli Symonds Ltd.
    </>
  );
}

export function LeidenCredit() {
  return <>Research by field: <a className="inline-link" href={LEIDEN.url} target="_blank" rel="noopener noreferrer">{LEIDEN.name}</a>, by the Centre for Science and Technology Studies of Leiden University (CC0).</>;
}
