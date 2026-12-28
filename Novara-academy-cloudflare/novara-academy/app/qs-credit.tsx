// What a page needs to show a QS rank: how to write it and whose it is. Small, for server and browser.
export const QS = {
  name: 'QS World University Rankings 2027',
  url: 'https://www.topuniversities.com/world-university-rankings',
  ranked: 1504,
};

// '=270' → '270', '701-710' → '701–710'. QS marks a shared place with "=", which a small badge does not explain.
export const showQs = (rank: string): string => rank.replace('=', '').replace('-', '–');

// The rankings that do not let other sites show their lists.
export const ELSEWHERE = [
  {name: 'US News', href: 'https://www.usnews.com/best-colleges/rankings/national-universities'},
  {name: 'Times Higher Education', href: 'https://www.timeshighereducation.com/world-university-rankings'},
  {name: 'Shanghai Ranking', href: 'https://www.shanghairanking.com/'},
] as const;

// QS asks for this line wherever its ranks are shown.
export function QsCredit() {
  return (
    <>
      Ranks: <a className="inline-link" href={QS.url} target="_blank" rel="noopener noreferrer">{QS.name}</a>. Source: QS Quacquarelli Symonds (<a className="inline-link" href="https://www.qs.com/" target="_blank" rel="noopener noreferrer">www.qs.com</a>). With permission. Copyright © QS Quacquarelli Symonds Ltd.
    </>
  );
}
