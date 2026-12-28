import {env} from 'cloudflare:workers';
import {
  DATA_VERSION, DEFAULT_SORT, MOST, PER_PAGE, buildAmongUrl, buildDetailUrl, buildListUrl, buildStandingUrl, parseId, parseIds, parseListQuery,
  toCollege, toDetail, toStandingRow, type College, type ListQuery,
} from '../../colleges-lib';
import {leidenRanksOfCollege} from '../../leiden';
import {artsPlace, inArtsOrder} from '../../liberal-arts';
import {QS_LINES, qsOrderOfCollege, qsRankOfCollege} from '../../qs';
import {standingOf, type StandingRow} from '../../us-standing';
import {UpstreamError, cached, fail, fetchJson, respond, upstreamFailure} from '../../server-cache';

// GET /api/colleges?q=&state=&sel=&size=&control=&sort=&page=&ids=&list=arts  → a page of US colleges
// GET /api/colleges?id=166027                                         → one college with its ranks
// GET /api/colleges?standing=166027,130794                            → their places among all US colleges
// Data comes from the U.S. Department of Education College Scorecard. Set the runtime Secret
// SCORECARD_API_KEY (free from api.data.gov); DEMO_KEY is only good for a few test requests.

const config = () => env as unknown as Record<string, string | undefined>;
type ScorecardResponse = {metadata?: {total?: unknown}; results?: unknown};

const rowsOf = (data: ScorecardResponse): Record<string, unknown>[] =>
  Array.isArray(data.results) ? (data.results as Record<string, unknown>[]) : [];

const totalOf = (data: ScorecardResponse): number => (Number.isFinite(Number(data.metadata?.total)) ? Number(data.metadata?.total) : 0);
const withRank = <T extends {id: number}>(college: T) => ({...college, qs: qsRankOfCollege(college.id), arts: artsPlace(college.id)});
// Those with a QS rank first, the rest as they came.
const inQsOrder = (colleges: College[]) => [...colleges].sort((a, b) => {
  const [first, second] = [qsOrderOfCollege(a.id), qsOrderOfCollege(b.id)];
  return first === second ? 0 : first - second;
});
const QS_COLLEGES = QS_LINES.flatMap(line => line.college || []);

// College Scorecard cannot sort by the QS ranking, so the whole list is asked for and sorted here. A search or a
// fixed set shows all its colleges; the open list only the ones that QS ranks.
async function qsList(query: ListQuery, apiKey: string): Promise<College[]> {
  const urls = query.ids.length || query.q
    ? [buildListUrl({...query, sort: DEFAULT_SORT, page: 0}, apiKey, MOST)]
    : Array.from({length: Math.ceil(QS_COLLEGES.length / MOST)}, (_, i) => buildAmongUrl(QS_COLLEGES.slice(i * MOST, (i + 1) * MOST), query, 0, apiKey));
  const answers = await Promise.all(urls.map(url => fetchJson<ScorecardResponse>(url)));
  return inQsOrder(answers.flatMap(rowsOf).map(toCollege));
}

// The liberal arts colleges, fewer than 200, that the filters leave, in our own order.
async function artsList(query: ListQuery, apiKey: string): Promise<College[]> {
  const page = (n: number) => fetchJson<ScorecardResponse>(buildListUrl({...query, sort: DEFAULT_SORT, page: n}, apiKey, MOST));
  const first = await page(0);
  const rest = await Promise.all(Array.from({length: Math.ceil(totalOf(first) / MOST) - 1}, (_, i) => page(i + 1)));
  return inArtsOrder([first, ...rest].flatMap(rowsOf).map(toCollege));
}

// The numbers of about 1,400 colleges, 100 at a time. They change once or twice a year.
async function standingTable(apiKey: string): Promise<StandingRow[]> {
  const first = await fetchJson<ScorecardResponse>(buildStandingUrl(0, apiKey));
  const pages = Array.from({length: Math.min(30, Math.ceil(totalOf(first) / MOST)) - 1}, (_, i) => i + 1);
  const rest: ScorecardResponse[] = [];
  for (let i = 0; i < pages.length; i += 6) rest.push(...(await Promise.all(pages.slice(i, i + 6).map(page => fetchJson<ScorecardResponse>(buildStandingUrl(page, apiKey))))));
  const table = [first, ...rest].flatMap(rowsOf).map(toStandingRow);
  if (!table.length) throw new UpstreamError(0); // an empty answer must not be kept for hours
  return table;
}

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const apiKey = config().SCORECARD_API_KEY || 'DEMO_KEY';
  try {
    if (params.has('standing')) {
      const ids = parseIds(params.get('standing'));
      const table = await cached(`v${DATA_VERSION}:standing`, async () => JSON.stringify(await standingTable(apiKey)));
      return respond(JSON.stringify({colleges: standingOf(JSON.parse(table) as StandingRow[], ids).map(withRank)}));
    }
    if (params.has('id')) {
      const id = parseId(params.get('id'));
      if (!id) return fail('We could not find that college.', 400);
      const body = await cached(`v${DATA_VERSION}:detail:${id}`, async () => {
        const [row] = rowsOf(await fetchJson<ScorecardResponse>(buildDetailUrl(id, apiKey)));
        if (!row) throw new UpstreamError(404);
        return JSON.stringify({college: {...withRank(toDetail(row)), fields: leidenRanksOfCollege(id)}});
      });
      return respond(body);
    }
    const query = parseListQuery(params);
    if (query.sort === 'qs' || query.sort === 'arts') {
      // One answer has all pages of this list, so the next page is there at once.
      const whole = query.sort === 'qs' ? qsList : artsList;
      const all = JSON.parse(await cached(`v${DATA_VERSION}:${query.sort}:${JSON.stringify({...query, page: 0})}`, async () => JSON.stringify((await whole(query, apiKey)).map(withRank)))) as College[];
      const start = query.page * PER_PAGE;
      return respond(JSON.stringify({total: all.length, page: query.page, perPage: PER_PAGE, results: all.slice(start, start + PER_PAGE)}));
    }
    const body = await cached(`v${DATA_VERSION}:list:${JSON.stringify(query)}`, async () => {
      const data = await fetchJson<ScorecardResponse>(buildListUrl(query, apiKey));
      return JSON.stringify({total: totalOf(data), page: query.page, perPage: PER_PAGE, results: rowsOf(data).map(toCollege).map(withRank)});
    });
    return respond(body);
  } catch (error) {
    return upstreamFailure(error, 'We could not find that college.');
  }
}
