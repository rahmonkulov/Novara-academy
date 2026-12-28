'use client';
import {useEffect, useMemo, useState} from 'react';
import {Columns3, Globe2, Info, Search, Star, Table2, X} from 'lucide-react';
import {BRAND} from '../../brand';
import manifest from '../../cds-data/manifest.json';
import {FilterSelect, SaveButton, SiteFooter, SiteHeader, useSaved} from '../../site-chrome';
import {CONTROLS, SELECTIVITY} from '../../colleges-lib';
import {CdsChart} from '../../cds-chart';
import {loadCds} from '../../cds-load';
import {CdsQuestions} from '../../cds-questions';
import {AnswerText} from '../../cds-view';
import {
  AID_FILTER, CDS_VIEWS, COST_FILTER, EMPTY_CDS_QUERY, NAME_SORT, RATE_FILTER, TEST_FILTER,
  cdsQueryToSearch, defaultDirection, filterColleges, findView, findingsOf, formatPercentValue, parseCdsQuery, ratePoints, shortYear, showCell, sortColleges,
  type CdsCollege, type CdsQuery, type Findings,
} from '../../cds-lib';

const SIDE_BY_SIDE = 8;
const number = (value: number) => value.toLocaleString('en-US');

function CollegeTable({colleges, query, saved, onToggle, onSort}: {colleges: CdsCollege[]; query: CdsQuery; saved: number[]; onToggle: (id: number) => void; onSort: (sort: string) => void}) {
  const view = findView(query.view);
  const numeric = new Set(view.columns.filter(column => !column.cell?.includes('+') && colleges.every(college => typeof (showCell(column.cell, college.values)?.value ?? 0) === 'number')).map(column => column.key));
  const heading = (key: string, label: string, help?: string) => (
    <th key={key} scope="col" title={help} className={numeric.has(key) ? 'cds-num' : undefined} aria-sort={query.sort === key ? (query.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
      <button type="button" onClick={() => onSort(key)}>{label}{query.sort === key && <i aria-hidden="true">{'\u00a0'}{query.dir === 'desc' ? '↓' : '↑'}</i>}</button>
    </th>
  );
  return (
    <div className="cds-scroll">
      <table className="cds-table cds-colleges">
        <thead><tr>{heading(NAME_SORT, 'College')}{view.columns.map(column => heading(column.key, column.label, column.help))}</tr></thead>
        <tbody>
          {colleges.map(college => (
            <tr key={college.id}>
              <th scope="row">
                <div className="cds-who">
                  <SaveButton saved={saved.includes(college.id)} onToggle={() => onToggle(college.id)} compact />
                  <span>
                    <a href={`/colleges/${college.id}#cds`}>{college.short}</a>
                    <small>{college.city}, {college.state}{college.year < manifest.newestYear ? `. ${shortYear(college.year)} file` : ''}</small>
                  </span>
                </div>
              </th>
              {view.columns.map(column => (
                <td key={column.key} className={numeric.has(column.key) ? 'cds-num' : undefined}>
                  <AnswerText shown={showCell(column.cell, college.values)} />
                  {column.key === 'cost' && college.priceYear && college.priceYear <= manifest.newestYear && <small>{shortYear(college.priceYear)}</small>}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function SideBySide({colleges, saved, onToggle}: {colleges: CdsCollege[]; saved: number[]; onToggle: (id: number) => void}) {
  return (
    <div className="cds-scroll">
      <table className="cds-table cds-side">
        <thead>
          <tr>
            <td />
            {colleges.map(college => (
              <th key={college.id} scope="col">
                <SaveButton saved={saved.includes(college.id)} onToggle={() => onToggle(college.id)} compact />
                <a href={`/colleges/${college.id}#cds`}>{college.short}</a>
                <small>{college.city}, {college.state}{college.year < manifest.newestYear ? `. ${shortYear(college.year)} file` : ''}</small>
              </th>
            ))}
          </tr>
        </thead>
        {CDS_VIEWS.map((view, index) => {
          const earlier = new Set(CDS_VIEWS.slice(0, index).flatMap(other => other.columns.map(column => column.cell)));
          return (
            <tbody key={view.id}>
              <tr className="cds-heading"><th colSpan={colleges.length + 1} scope="colgroup">{view.title}</th></tr>
              {view.columns.filter(column => !earlier.has(column.cell)).map(column => (
                <tr key={column.key}>
                  <th scope="row" title={column.help}>{column.label}</th>
                  {colleges.map(college => <td key={college.id}><AnswerText shown={showCell(column.cell, college.values)} /></td>)}
                </tr>
              ))}
            </tbody>
          );
        })}
      </table>
    </div>
  );
}

function FindingsBox({findings, onShowAid}: {findings: Findings; onShowAid: () => void}) {
  if (!findings.withRates && !findings.withAidShare) return null;
  return (
    <aside className="cds-findings" aria-label="What these numbers say">
      {findings.withRates > 0 && (
        <p>
          <strong>{findings.lower} of {findings.withRates}</strong>
          colleges admit international applicants less often than everyone else.
        </p>
      )}
      {findings.gap && (
        <p>
          <strong>{formatPercentValue(findings.gap.international)} against {formatPercentValue(findings.gap.all)}</strong>
          is the widest gap, at <a className="inline-link" href={`/colleges/${findings.gap.college.id}#cds`}>{findings.gap.college.short.split(':')[0]}</a>.
        </p>
      )}
      {findings.withAidShare > 0 && (
        <p>
          <strong>{findings.almostAll} of {findings.withAidShare}</strong>
          colleges give their own aid to at least 9 in 10 of their international students. {findings.almostAll > 0 && <button type="button" className="inline-link" onClick={onShowAid}>Show them first</button>}
        </p>
      )}
    </aside>
  );
}

export default function CdsExplorer() {
  const [query, setQuery] = useState<CdsQuery>(EMPTY_CDS_QUERY);
  const [ask, setAsk] = useState<string | null>(null); // null: the table; '' : the list of questions; a code: that question
  const [side, setSide] = useState(false);
  const [ready, setReady] = useState(false);
  const [colleges, setColleges] = useState<CdsCollege[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const {saved, loaded, toggleCollege} = useSaved();

  useEffect(() => {
    document.title = `Common Data Set · ${BRAND.name}`;
    const read = () => {
      const params = new URLSearchParams(window.location.search);
      setQuery(parseCdsQuery(params));
      setAsk(params.has('ask') ? params.get('ask') : null);
      setSide(params.get('side') === '1');
    };
    read();
    setReady(true);
    window.addEventListener('popstate', read);
    return () => window.removeEventListener('popstate', read);
  }, []);
  useEffect(() => {
    if (!ready) return;
    const params = ask == null ? cdsQueryToSearch(query) : new URLSearchParams();
    if (ask == null && side) params.set('side', '1');
    if (ask != null) params.set('ask', ask);
    const search = params.toString();
    const url = window.location.pathname + (search ? `?${search}` : '');
    if (url !== window.location.pathname + window.location.search) window.history.replaceState(null, '', url);
  }, [query, ask, side, ready]);
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    loadCds<{colleges: CdsCollege[]}>(`/api/cds?v=${manifest.version}`, controller.signal)
      .then(body => setColleges(body.colleges))
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'The Common Data Set is temporarily unavailable.');
      });
    return () => controller.abort();
  }, [attempt]);

  const mine = useMemo(() => (colleges ?? []).filter(college => saved.colleges.includes(college.id)).length, [colleges, saved.colleges]);
  const filtered = useMemo(() => filterColleges(colleges ?? [], query, saved.colleges), [colleges, query, saved.colleges]);
  const sorted = useMemo(() => sortColleges(filtered, query.sort, query.dir), [filtered, query.sort, query.dir]);
  const points = useMemo(() => ratePoints(filtered), [filtered]);
  const findings = useMemo(() => findingsOf(filtered), [filtered]);
  const view = findView(query.view);
  const update = (patch: Partial<CdsQuery>) => setQuery(current => ({...current, ...patch}));
  const sortBy = (sort: string) => setQuery(current => ({...current, sort, dir: current.sort === sort ? (current.dir === 'asc' ? 'desc' : 'asc') : defaultDirection(sort)}));
  const hasFilters = Boolean(query.q.trim() || query.aid || query.rate || query.tests || query.cost || query.control || query.mine);
  const clear = () => setQuery(current => ({...EMPTY_CDS_QUERY, view: current.view, sort: current.sort, dir: current.dir}));
  const canSide = sorted.length >= 2 && sorted.length <= SIDE_BY_SIDE;
  const showSide = side && canSide;

  return (
    <div className="app-shell">
      <SiteHeader active="colleges" />
      <main className="cx-layout cds-page">
        <section className="cx-heading">
          <p className="eyebrow"><span className="tiny-star">✳</span> UNIVERSITIES · UNITED STATES</p>
          <h1>What colleges report.<br /><em>Side by side.</em></h1>
          <p className="lead">Every year US colleges fill in the same official form, the Common Data Set. We read {manifest.colleges} of them, {number(manifest.answers)} answers in all, and put the ones that matter to international students first.</p>
        </section>

        <nav className="cx-chips" aria-label="Categories">
          <a className="cx-chip" href="/colleges">All US</a>
          <a className="cx-chip" href={`/colleges?sel=under10`}>Top USA ({SELECTIVITY.under10.label.toLowerCase()})</a>
          <a className="cx-chip" href="/colleges?list=ivy">Ivy League</a>
          <a className="cx-chip" href="/colleges?list=saved"><Star size={14} />My list{saved.colleges.length ? ` (${saved.colleges.length})` : ''}</a>
          <span className="cx-chip cx-chip-active" aria-current="page"><Table2 size={14} />Common Data Set</span>
          <a className="cx-chip cx-chip-link" href="/universities"><Globe2 size={14} /> All countries</a>
        </nav>

        <div className="cds-modes" role="group" aria-label="What to show">
          <button type="button" aria-pressed={ask == null} onClick={() => setAsk(null)}>Compare colleges</button>
          <button type="button" aria-pressed={ask != null} onClick={() => setAsk('')}>Look up any question</button>
        </div>

        {error ? (
          <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
        ) : !colleges || !loaded || !ready ? (
          <div aria-busy="true" aria-label="Loading colleges"><div className="cx-skeleton cds-loading" /><div className="cx-skeleton cds-loading cds-loading-tall" /></div>
        ) : ask != null ? (
          <CdsQuestions colleges={colleges} saved={saved.colleges} ask={ask} onAsk={setAsk} />
        ) : (
          <>
            <section className="cx-controls cds-controls" aria-label="Search and filters">
              <label className="search-field cx-search">
                <Search size={18} />
                <input type="search" value={query.q} onChange={event => update({q: event.target.value})} placeholder="Search by college, city or state" aria-label="Search by college, city or state" maxLength={60} />
                {query.q && <button type="button" className="cx-clear-input" onClick={() => update({q: ''})} aria-label="Clear search"><X size={16} /></button>}
              </label>
              <div className="cx-filters cx-filters-5">
                <FilterSelect label="International aid" value={query.aid} onChange={aid => update({aid})} options={AID_FILTER} anyLabel="Any or none" />
                <FilterSelect label="International admit rate" value={query.rate} onChange={rate => update({rate})} options={RATE_FILTER} anyLabel="Any rate" />
                <FilterSelect label="SAT or ACT" value={query.tests} onChange={tests => update({tests})} options={TEST_FILTER} anyLabel="Any policy" />
                <FilterSelect label="Price of a year" value={query.cost} onChange={cost => update({cost})} options={COST_FILTER} anyLabel="Any price" />
                <FilterSelect label="Type" value={query.control} onChange={control => update({control})} options={Object.entries(CONTROLS).map(([value, option]) => ({value, label: option.label}))} anyLabel="Any type" />
              </div>
            </section>

            {query.view === 'international' && !showSide && points.length > 1 && (
              <section className="cds-overview" aria-label="International and overall admit rates">
                <CdsChart points={points} saved={saved.colleges} named={findings.gap?.college.id} />
                <FindingsBox findings={findings} onShowAid={() => update({sort: 'share', dir: 'desc'})} />
              </section>
            )}

            <div className="cx-results-bar cds-results-bar">
              <p aria-live="polite">
                {sorted.length} {sorted.length === 1 ? 'college' : 'colleges'}
                {hasFilters && <button type="button" className="inline-link cx-reset" onClick={clear}>Clear filters</button>}
              </p>
              <button type="button" className={`cx-chip${query.mine ? ' cx-chip-active' : ''}`} aria-pressed={query.mine} disabled={!mine && !query.mine} title={mine ? undefined : 'Tap the star next to a college to add it to your list'} onClick={() => update({mine: !query.mine})}><Star size={14} />My list only{mine ? ` (${mine})` : ''}</button>
              <button type="button" className={`cx-chip${showSide ? ' cx-chip-active' : ''}`} aria-pressed={showSide} disabled={!canSide} title={canSide ? undefined : `Works with 2 to ${SIDE_BY_SIDE} colleges. Star some, then choose “My list only”.`} onClick={() => setSide(value => !value)}><Columns3 size={14} />Side by side</button>
            </div>
            {!showSide && (
              <nav className="cx-chips cds-tabs" aria-label="Columns to show">
                {CDS_VIEWS.map(item => <button key={item.id} type="button" className={`cx-chip${view.id === item.id ? ' cx-chip-active' : ''}`} aria-pressed={view.id === item.id} onClick={() => update({view: item.id, sort: item.sort, dir: defaultDirection(item.sort)})}>{item.title}</button>)}
              </nav>
            )}
            {!sorted.length ? (
              <div className="empty-state"><Search size={28} /><h3>No college matches.</h3><p>Remove a filter or try a shorter name.</p></div>
            ) : showSide ? (
              <SideBySide colleges={sorted} saved={saved.colleges} onToggle={toggleCollege} />
            ) : (
              <CollegeTable colleges={sorted} query={query} saved={saved.colleges} onToggle={toggleCollege} onSort={sortBy} />
            )}
          </>
        )}

        <div className="prototype-note cx-source">
          <Info size={18} />
          <p>Data: each college’s own <strong>Common Data Set</strong>, mostly the {shortYear(manifest.newestYear)} files, read by a program from the official PDF or Excel files and checked with sums. A <strong>?</strong> marks answers that are not clear in the file. A dash means the college gave no answer, or we could not read it. “International” means students who are not US citizens or permanent residents. Always confirm deadlines and prices on the college’s website.</p>
        </div>
      </main>
      <SiteFooter />
    </div>
  );
}
