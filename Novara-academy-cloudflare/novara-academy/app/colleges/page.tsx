'use client';
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeft, ArrowRight, Info, Search} from 'lucide-react';
import {CollegeCard} from '../explorer-cards';
import {SAVED, SAVED_HREF, US_LISTS, placeHref, placeName, usListOf, type UsList} from '../explorer-lib';
import {ExplorerControls, ExplorerShell, SatField, useAddress, useCountries, useTypedSearch} from '../explorer-shell';
import {loadJson} from '../load-json';
import {QsCredit} from '../qs-credit';
import {SoftLink} from '../soft-link';
import {FilterSelect, useProfileSummary, useSaved, type SelectOption} from '../site-chrome';
import {US_COUNTRY} from '../world-lib';
import {
  CONTROLS, DATA_VERSION, EMPTY_QUERY, MAX_PAGE, PER_PAGE, SELECTIVITY, SIZES, STATES,
  apiSearch, cleanSearch, defaultSort, formatCount, parseListQuery, parseSat, queryToSearch, sortsOf, type College, type ListQuery, type Option,
} from '../colleges-lib';

type ListResponse = {total: number; page: number; perPage: number; results: College[]};

const toOptions = (record: Record<string, Option>): SelectOption[] => Object.entries(record).map(([value, option]) => ({value, label: option.label}));
const STATE_OPTIONS: SelectOption[] = STATES.map(([code, name]) => ({value: code, label: name}));
const readQuery = (params: URLSearchParams): ListQuery => ({...parseListQuery(params), ids: []});
// A search or a filter works on all US colleges, so it leaves the Ivy League list. The liberal arts list has 192
// colleges and keeps them.
const inList = (query: ListQuery, patch: Partial<ListQuery>): ListQuery => ({...query, ...patch, list: query.list === 'arts' ? 'arts' : '', page: 0});

export default function CollegeExplorer() {
  const router = useRouter();
  const [query, setQuery] = useAddress('/colleges', readQuery, queryToSearch);
  const [searchText, setSearchText] = useTypedSearch(query.q, cleanSearch, q => setQuery(inList(query, {q}), 'replace'));
  const [data, setData] = useState<ListResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const {saved, update: updateSaved, toggleCollege} = useSaved();
  const profile = useProfileSummary();
  const countries = useCountries();
  const sat = parseSat(saved.sat);
  const resultsTop = useRef<HTMLDivElement>(null);

  // Older links: My list used to have a page of its own here.
  const toSaved = query.list === SAVED;
  useEffect(() => {
    if (toSaved) router.replace(SAVED_HREF);
  }, [toSaved, router]);

  const request = apiSearch(query, []);
  useEffect(() => {
    if (toSaved) return;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    loadJson<ListResponse>(`/api/colleges?${request ? `${request}&` : ''}v=${DATA_VERSION}`, controller.signal, 'College data is temporarily unavailable.')
      .then(body => {
        setData(body);
        setLoading(false);
      })
      .catch(err => {
        if (controller.signal.aborted) return;
        setError(err instanceof Error ? err.message : 'College data is temporarily unavailable.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [request, toSaved, attempt]);

  const usList = usListOf(query);
  const inArts = usList === 'arts';
  const update = (patch: Partial<ListQuery>) => setQuery(inList(query, patch));
  const openList = (key: UsList): boolean => {
    if (key === 'cds') return false;
    setSearchText('');
    const list = key === 'ivy' || key === 'arts' ? key : '';
    // The liberal arts list opens in its own order; other lists keep the order that the student chose.
    const sort = list === 'arts' || !(query.sort in sortsOf(list)) ? defaultSort(list) : query.sort;
    setQuery({...EMPTY_QUERY, list, sort, ...(key === 'top' && {sel: 'under10'})});
    return true;
  };
  const goToPage = (page: number) => {
    setQuery({...query, page});
    resultsTop.current?.scrollIntoView({behavior: 'smooth', block: 'start'});
  };
  const hasFilters = Boolean(query.q || query.state || query.size || query.control || (query.sel && usList !== 'top'));
  const totalPages = data ? Math.min(Math.max(1, Math.ceil(data.total / PER_PAGE)), MAX_PAGE + 1) : 1;
  const where = placeName(US_COUNTRY);

  return (
    <ExplorerShell
      what={US_LISTS.find(list => list.key === usList)!.title}
      where={where}
      lead={inArts
        ? 'Small colleges that put teaching first. World rankings have almost none of them, so here they have a ranking of their own.'
        : 'Real admissions data for four-year colleges: acceptance rates, SAT ranges, size and costs. Add your SAT to see your chances at each one.'}
      place={US_COUNTRY}
      usList={usList}
      savedCount={saved.colleges.length + saved.universities.length}
      onPlace={key => key === US_COUNTRY && openList('all')}
      onUsList={openList}
    >
      <ExplorerControls
        text={searchText}
        onText={setSearchText}
        placeholder={inArts ? 'Search liberal arts colleges by name' : 'Search US colleges by name'}
        place={US_COUNTRY}
        onPlace={key => key !== US_COUNTRY && router.push(placeHref(key), {scroll: false})}
        countries={countries}
        where={where}
        saved={saved}
        profile={profile}
      >
        <FilterSelect label="State" value={query.state} onChange={state => update({state})} options={STATE_OPTIONS} anyLabel="All states" />
        <FilterSelect label="Acceptance rate" value={query.sel} onChange={sel => update({sel})} options={toOptions(SELECTIVITY)} anyLabel="Any rate" />
        <FilterSelect label="Size" value={query.size} onChange={size => update({size})} options={toOptions(SIZES)} anyLabel="Any size" />
        <FilterSelect label="Type" value={query.control} onChange={control => update({control})} options={toOptions(CONTROLS)} anyLabel="Any type" />
        <SatField value={saved.sat} onChange={value => updateSaved({sat: value})} />
        {saved.sat && !sat && <p className="cx-hint" role="status">Enter a total SAT score between 400 and 1600.</p>}
      </ExplorerControls>

      <div className="cx-results-bar" ref={resultsTop}>
        <p aria-live="polite">
          {loading ? 'Loading colleges…' : error || !data ? '' : `${formatCount(data.total)} ${inArts ? 'liberal arts ' : ''}${data.total === 1 ? 'college' : 'colleges'}${query.sort === 'qs' && !query.q && !query.list ? ' that QS ranks in the world' : query.sort === 'arts' ? ', in order by admission, graduation and pay together' : ''}`}
          {hasFilters && !loading && <button type="button" className="inline-link cx-reset" onClick={() => openList(usList)}>Clear filters</button>}
        </p>
        <FilterSelect label="Sort" value={query.sort} onChange={sort => setQuery({...query, sort: sort || defaultSort(query.list), page: 0})} options={toOptions(sortsOf(query.list))} compact />
      </div>

      {error ? (
        <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
      ) : !data ? (
        <div className="cx-grid" aria-busy="true">{Array.from({length: 6}, (_, i) => <div className="cx-card cx-skeleton" key={i} />)}</div>
      ) : data.results.length === 0 ? (
        <div className="empty-state"><Search size={28} /><h3>No colleges match these filters.</h3><p>Try a wider acceptance rate, another state or a shorter name.</p></div>
      ) : (
        <div className={`cx-grid${loading ? ' cx-dim' : ''}`}>
          {data.results.map(college => (
            <CollegeCard key={college.id} college={college} sat={sat} inArts={inArts} saved={saved.colleges.includes(college.id)} onToggle={() => toggleCollege(college.id)} />
          ))}
        </div>
      )}

      {data && !error && totalPages > 1 && (
        <nav className="cx-pager" aria-label="Result pages">
          <button type="button" className="secondary" disabled={query.page === 0 || loading} onClick={() => goToPage(query.page - 1)}><ArrowLeft size={16} /> Previous</button>
          <span>Page {query.page + 1} of {formatCount(totalPages)}</span>
          <button type="button" className="secondary" disabled={query.page + 1 >= totalPages || loading} onClick={() => goToPage(query.page + 1)}>Next <ArrowRight size={16} /></button>
        </nav>
      )}

      <div className="prototype-note cx-source">
        <Info size={18} />
        <p>Data: <strong>U.S. Department of Education College Scorecard</strong>, latest figures available, for four-year colleges that report an admission rate. Colleges with fewer than 300 undergraduates appear only when you search by name. Figures can lag a year or two, so confirm on each college’s website. Reach, target and likely use only your SAT and the admission rate; treat them as a rough guide, not a prediction. {inArts
          ? <>The liberal arts ranking is our own count: the average of a college’s places by admission rate, graduation rate and median pay among the liberal arts colleges. A college that does not publish all three stands at the end. <SoftLink className="inline-link" href="/rankings#arts">More about it</SoftLink>.</>
          : <><QsCredit /> Great US colleges can be low there or missing: <SoftLink className="inline-link" href="/rankings">see why</SoftLink>.</>}</p>
      </div>
    </ExplorerShell>
  );
}
