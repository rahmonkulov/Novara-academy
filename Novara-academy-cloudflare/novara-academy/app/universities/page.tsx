'use client';
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeft, ArrowRight, Info, Search} from 'lucide-react';
import {UniversityCard} from '../explorer-cards';
import {EVERYWHERE, SAVED, placeHref, placeName, placeOf} from '../explorer-lib';
import {ExplorerControls, ExplorerShell, useAddress, useCountries, useTypedSearch} from '../explorer-shell';
import {FIELDS, LEIDEN, type Field} from '../leiden-fields';
import {loadJson} from '../load-json';
import {LeidenCredit, QS, QsCredit} from '../qs-credit';
import {SavedList} from '../saved-list';
import {SoftLink} from '../soft-link';
import {FilterSelect, useProfileSummary, useSaved, type SelectOption} from '../site-chrome';
import {
  EMPTY_WORLD_QUERY, REGIONS, US_COUNTRY, WORLD_DATA_VERSION, WORLD_DEFAULT_SORT, WORLD_MAX_PAGE, WORLD_PER_PAGE, WORLD_SORTS,
  cleanWorldSearch, formatCompact, parseWorldQuery, worldApiSearch, worldQueryToSearch, type WorldQuery, type WorldUniversity,
} from '../world-lib';

type ListResponse = {total: number; page: number; perPage: number; results: WorldUniversity[]; ranked?: number; found?: number};

const SORT_OPTIONS: SelectOption[] = Object.entries(WORLD_SORTS).map(([value, option]) => ({value, label: option.label}));
const FIELD_OPTIONS: SelectOption[] = Object.entries(FIELDS).map(([value, field]) => ({value, label: field.label}));
const count = (n: number) => `${n.toLocaleString('en-US')} ${n === 1 ? 'university' : 'universities'}`;
// What the list has and in which order. `data` belongs to the query before while a new one loads.
function describe(data: ListResponse, query: WorldQuery, where: string): string {
  const {ranked = 0, found = data.total, total} = data;
  if (query.sort !== 'qs' && query.sort !== 'leiden') return `${total > 9999 ? `${formatCompact(total)} universities` : count(total)}${query.sort === 'impact' && !query.q ? `, ranked by research citations in ${where}` : ''}`;
  const [who, ranking] = query.sort === 'qs' ? ['QS', QS.name] : ['Leiden', LEIDEN.short];
  const field = query.sort === 'leiden' && query.field !== 'all' ? ` for ${FIELDS[query.field].label.toLowerCase()}` : '';
  if (query.q) return `${found > total ? `The ${total} most cited of ${count(found)}` : count(total)}${ranked ? `, first those that ${who} ranks${field}` : ''}`;
  if (!query.country) return `${count(total)}, in the order of the ${ranking}${field}`;
  return ranked ? `${count(total)}. ${who} ranks ${ranked === total ? 'all of them' : ranked}${field}${ranked < total ? '; the others follow by research' : ''}` : `${count(total)}. ${who} ranks none of them${field}, so the most cited come first`;
}
const readQuery = (params: URLSearchParams): WorldQuery => ({...parseWorldQuery(params), ids: []});

export default function UniversityExplorer() {
  const router = useRouter();
  const [query, setQuery] = useAddress('/universities', readQuery, worldQueryToSearch);
  const [searchText, setSearchText] = useTypedSearch(query.q, cleanWorldSearch, q => setQuery({...query, q, page: 0}, 'replace'));
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const {saved, loaded, update: updateSaved, toggleCollege, toggleUniversity} = useSaved();
  const profile = useProfileSummary();
  const countries = useCountries();
  const resultsTop = useRef<HTMLDivElement>(null);

  // US universities live in the US list, which has admissions data.
  const toUs = query.country === US_COUNTRY;
  useEffect(() => {
    if (toUs) router.replace(placeHref(US_COUNTRY));
  }, [toUs, router]);

  const place = placeOf(query);
  const savedView = place === SAVED;
  const request = worldApiSearch(query, []);
  useEffect(() => {
    if (toUs || savedView) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    loadJson<ListResponse>(`/api/universities?${request ? `${request}&` : ''}v=${WORLD_DATA_VERSION}`, controller.signal, 'University data is temporarily unavailable.')
      .then(body => {
        setData(body);
        setLoading(false);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'University data is temporarily unavailable.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [request, toUs, savedView, attempt]);

  // A chip starts a fresh list; the select keeps the search. False means that the place is on another page.
  const goTo = (key: string, keepSearch = false): boolean => {
    if (key === US_COUNTRY) return false;
    if (!keepSearch) setSearchText('');
    const chosen = key === SAVED ? {list: SAVED} : key === EVERYWHERE ? {} : key in REGIONS ? {region: key} : {country: key};
    setQuery({...EMPTY_WORLD_QUERY, sort: query.sort, field: query.field, q: keepSearch ? query.q : '', ...chosen});
    return true;
  };
  const goToPage = (page: number) => {
    setQuery({...query, page});
    resultsTop.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };
  const where = placeName(place, countries);
  const showRanks = query.sort === 'impact' && !query.q;
  const byLeiden = query.sort === 'leiden';
  const totalPages = data ? Math.min(Math.max(1, Math.ceil(data.total / WORLD_PER_PAGE)), WORLD_MAX_PAGE + 1) : 1;

  return (
    <ExplorerShell
      what={savedView ? 'My list' : 'Every university'}
      where={where}
      lead={savedView ? 'Everything you marked with a star, from any country. It stays on this device.' : 'Search more than 30,000 universities in 200 countries. Put them in order by QS, by the Leiden Ranking in your field or by research, and save the ones you like.'}
      place={place}
      savedCount={saved.colleges.length + saved.universities.length}
      onPlace={goTo}
    >
      {savedView ? (
        <SavedList saved={saved} loaded={loaded} onSat={sat => updateSaved({sat})} onToggleCollege={toggleCollege} onToggleUniversity={toggleUniversity} />
      ) : (
        <>
          <ExplorerControls
            text={searchText}
            onText={setSearchText}
            placeholder="Search any university, in any language"
            place={place}
            onPlace={key => {
              if (!goTo(key, true)) router.push(placeHref(key), {scroll: false});
            }}
            countries={countries}
            where={where}
            saved={saved}
            profile={profile}
          />

          <div className="cx-results-bar" ref={resultsTop}>
            <p aria-live="polite">
              {loading ? 'Loading universities…' : error || !data ? '' : describe(data, query, place === EVERYWHERE ? 'the world' : where)}
              {!loading && data && query.sort === 'qs' && !query.q && !query.country && <button type="button" className="inline-link cx-reset" onClick={() => setQuery({...query, sort: 'impact', page: 0})}>Show all, by research</button>}
            </p>
            <div className="cx-order">
              {byLeiden && <FilterSelect label="Field" value={query.field} onChange={field => setQuery({...query, field: field as Field, page: 0})} options={FIELD_OPTIONS} compact />}
              <FilterSelect label="Sort" value={query.sort} onChange={sort => setQuery({...query, sort: sort || WORLD_DEFAULT_SORT, page: 0})} options={SORT_OPTIONS} compact />
            </div>
          </div>
          {byLeiden && <p className="cx-order-note">The order shows how many papers of a university are among the 10% most cited in the world. The average is 10%. A place needs at least {FIELDS[query.field].least.toLocaleString('en-US')} papers from 2021 to 2024.</p>}

          {error ? (
            <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
          ) : !data ? (
            <div className="cx-grid" aria-busy="true">{Array.from({length: 6}, (_, i) => <div className="cx-card cx-skeleton" key={i} />)}</div>
          ) : data.results.length === 0 ? (
            <div className="empty-state"><Search size={28} /><h3>No universities match.</h3><p>Try another spelling, or choose a different country.</p></div>
          ) : (
            <div className={`cx-grid${loading ? ' cx-dim' : ''}`}>
              {data.results.map((university, index) => (
                <UniversityCard
                  key={university.id}
                  university={university}
                  rank={showRanks ? data.page * WORLD_PER_PAGE + index + 1 : null}
                  byLeiden={byLeiden}
                  saved={saved.universities.includes(university.id)}
                  onToggle={() => toggleUniversity(university.id)}
                />
              ))}
            </div>
          )}

          {data && !error && totalPages > 1 && (
            <nav className="cx-pager" aria-label="Result pages">
              <button type="button" className="secondary" disabled={query.page === 0 || loading} onClick={() => goToPage(query.page - 1)}><ArrowLeft size={16} /> Previous</button>
              <span>Page {query.page + 1} of {totalPages.toLocaleString('en-US')}</span>
              <button type="button" className="secondary" disabled={query.page + 1 >= totalPages || loading} onClick={() => goToPage(query.page + 1)}>Next <ArrowRight size={16} /></button>
            </nav>
          )}

          <div className="prototype-note cx-source">
            <Info size={18} />
            <p><QsCredit /> <LeidenCredit /> Universities, citations and papers: <strong>OpenAlex</strong>, an open database of research institutions (CC0). All these orders look mostly at research and reputation, not at teaching or how hard it is to get in. <SoftLink className="inline-link" href="/rankings">What each ranking measures</SoftLink>. Admissions, tuition and scholarships are added university by university from official sources.</p>
          </div>
        </>
      )}
    </ExplorerShell>
  );
}
