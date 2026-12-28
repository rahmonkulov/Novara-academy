'use client';
import {Fragment, useEffect, useMemo, useState, type ReactNode} from 'react';
import {Check, ExternalLink, Search, TriangleAlert, X} from 'lucide-react';
import manifest from './cds-data/manifest.json';
import {loadCds} from './cds-load';
import {CDS_GROUPS, cellCodes, forYear, type Block, type Group, type Row} from './cds-layout';
import {
  answerLink, entryYear, formatAnswer, formatPercentValue, isTicked, kindOf, shortYear, showCell, sourceLink,
  type CdsAnswers, type CdsFile, type Shown,
} from './cds-lib';
import {PriceTable} from './price-table';
import {seasonNotes, withSeason} from './season';

export const askLink = (code: string) => `/colleges/cds?ask=${encodeURIComponent(code)}`;

export function Unsure() {
  // The invisible word joiner keeps the mark on the same line as the answer.
  return <>{'\u2060'}<abbr className="cds-unsure" title="Not clear in the file, or the file does not add up. Check the official file.">?</abbr></>;
}

export function AnswerText({shown}: {shown: Shown | null}) {
  if (!shown) return <span className="cds-blank" aria-label="No answer">–</span>;
  const link = answerLink(shown.text);
  return (
    <>
      {link ? <a className="inline-link" href={link} target="_blank" rel="noopener noreferrer">{shown.text}</a> : shown.text}
      {shown.unsure && <Unsure />}
    </>
  );
}

// The question's name opens the same question for every college.
function QuestionName({row, children}: {row: Row; children?: ReactNode}) {
  const code = row.cells.flatMap(cellCodes)[0];
  return code ? <a className="cds-ask" href={askLink(code)} title="See this answer for every college">{children ?? row.label}</a> : <>{children ?? row.label}</>;
}

export function ShareBars({rows, max = 100}: {rows: {key: string; label: ReactNode; value: number; text: ReactNode; total?: boolean}[]; max?: number}) {
  return (
    <ul className="cds-bars">
      {rows.map(row => (
        <li key={row.key} className={row.total ? 'cds-bars-total' : undefined}>
          <span className="cds-bars-label">{row.label}</span>
          <span className="cds-track" aria-hidden="true">{!row.total && <span style={{width: `${Math.min(100, (100 * row.value) / max)}%`}} />}</span>
          <span className="cds-bars-value">{row.text}</span>
        </li>
      ))}
    </ul>
  );
}

type Line = {row: Row; shown: (Shown | null)[]};

function TableBlock({block, lines}: {block: Block; lines: Line[]}) {
  const columns = (block.columns ?? []).map((title, i) => ({title, i})).filter(({i}) => lines.some(line => line.shown[i]));
  // One column of shares reads better as bars.
  const only = columns.length === 1 ? columns[0].i : -1;
  if (only >= 0 && lines.every(line => !line.shown[only] || typeof line.shown[only]!.value === 'number') && lines.every(line => line.row.cells[only] == null || kindOf(line.row.cells[only]!) === 'percent')) {
    const given = lines.filter(line => line.shown[only] && (line.shown[only]!.value as number) > 0);
    const ordered = block.largestFirst ? [...given].sort((a, b) => Number(a.row.total ?? false) - Number(b.row.total ?? false) || (b.shown[only]!.value as number) - (a.shown[only]!.value as number)) : given;
    const max = block.largestFirst ? Math.max(...ordered.filter(line => !line.row.total).map(line => line.shown[only]!.value as number), 1) : 100;
    return (
      <>
        {block.columns!.length > 1 && <p className="cds-only">{columns[0].title}</p>}
        <ShareBars max={max} rows={ordered.map(line => ({key: line.row.label, label: <QuestionName row={line.row} />, value: line.shown[only]!.value as number, text: <AnswerText shown={line.shown[only]} />, total: line.row.total}))} />
      </>
    );
  }
  const numeric = (i: number) => lines.every(line => !line.shown[i] || (typeof line.shown[i]!.value === 'number' && !line.row.cells[i]!.includes('+')));
  const ordered = block.largestFirst
    ? [...lines].sort((a, b) => Number(a.row.total ?? false) - Number(b.row.total ?? false) || Number(b.shown[0]?.value ?? 0) - Number(a.shown[0]?.value ?? 0))
    : lines;
  return (
    <div className="cds-scroll">
      <table className="cds-table">
        <thead>
          <tr><td />{columns.map(({title, i}) => <th key={title} scope="col" className={numeric(i) ? 'cds-num' : undefined}>{title}</th>)}</tr>
        </thead>
        <tbody>
          {ordered.map(({row, shown}) => (
            <Fragment key={row.label}>
              {row.heading && <tr className="cds-heading"><th colSpan={columns.length + 1} scope="colgroup">{row.heading}</th></tr>}
              <tr className={row.total ? 'cds-total' : undefined}>
                <th scope="row"><QuestionName row={row} /></th>
                {columns.map(({i}) => <td key={i} className={numeric(i) ? 'cds-num' : undefined}><AnswerText shown={shown[i]} /></td>)}
              </tr>
            </Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function ListBlock({lines}: {lines: Line[]}) {
  return (
    <dl className="cds-list">
      {lines.map(({row, shown}) => (
        <div key={row.label} className={shown[0] && shown[0].text.length > 60 ? 'cds-long' : undefined}>
          <dt><QuestionName row={row} /></dt>
          <dd><AnswerText shown={shown[0]} /></dd>
        </div>
      ))}
    </dl>
  );
}

function ChecksBlock({lines, all}: {lines: Line[]; all: Row[]}) {
  const ticked = lines.filter(line => isTicked(line.shown[0]));
  const rest = all.filter(row => !ticked.some(line => line.row.label === row.label) && row.label !== 'Other');
  return (
    <>
      <ul className="cds-checks">
        {ticked.map(({row, shown}) => {
          const text = shown[0]!.text;
          return <li key={row.label}><Check size={14} aria-hidden="true" /><span><QuestionName row={row} />{text !== 'Yes' && <>: {text}</>}{shown[0]!.unsure && <Unsure />}</span></li>;
        })}
      </ul>
      {rest.length > 0 && <p className="cds-rest">Not ticked: {rest.map(row => row.label).join(', ')}.</p>}
    </>
  );
}

const LEVELS = ['Very important', 'Important', 'Considered', 'Not considered'];
function FactorsBlock({lines}: {lines: Line[]}) {
  const note = lines.find(line => !LEVELS.includes(line.shown[0]?.text ?? ''));
  return (
    <>
      <div className="cds-factors">
        {LEVELS.map(level => {
          const rows = lines.filter(line => line.shown[0]?.text === level);
          return (
            <div key={level}>
              <h4>{level}</h4>
              {rows.length ? <ul>{rows.map(({row, shown}) => <li key={row.label}><QuestionName row={row} />{shown[0]!.unsure && <Unsure />}</li>)}</ul> : <p>None</p>}
            </div>
          );
        })}
      </div>
      {note?.shown[0] && <p className="cds-quote">{note.shown[0].text}</p>}
    </>
  );
}

// 'C14–C16' covers C14, C15 and C16.
function covers(blockId: string, question: string): boolean {
  const [first, last = first] = blockId.split('–');
  if (blockId === question) return true;
  const number = (id: string) => Number(/\d+/.exec(id)?.[0] ?? NaN);
  return first[0] === question[0] && number(question) >= number(first) && number(question) <= number(last) && /^[A-J]\d+$/.test(question) && blockId.includes('–');
}

function linesOf(block: Block, answers: CdsAnswers, search: string): Line[] {
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const inTitle = (text: string) => words.every(word => text.toLowerCase().includes(word));
  let heading: string | undefined;
  const lines: Line[] = [];
  for (const row of block.rows) {
    if (row.heading) heading = row.heading;
    if (words.length && !inTitle(`${block.id} ${block.title} ${row.label}`)) continue;
    const shown = row.cells.map(cell => showCell(cell, answers));
    if (!shown.some(Boolean)) continue;
    lines.push({row: {...row, heading}, shown});
    heading = undefined;
  }
  // Two-year programs and similar tables are often filled with zeros by the form itself.
  return block.id === 'B12–B21' && lines.every(line => line.shown.every(cell => !cell || cell.value === 0)) ? [] : lines;
}

function BlockView({block, file, search = '', notes}: {block: Block; file: CdsFile; search?: string; notes: CdsFile['notes']}) {
  const lines = linesOf(block, file.answers, search);
  if (!lines.length || (block.kind === 'checks' && !lines.some(line => isTicked(line.shown[0])))) return null;
  const pages = lines.flatMap(line => line.shown.flatMap(cell => (cell?.page ? [cell.page] : [])));
  const first = pages.length ? Math.min(...pages) : null;
  const last = pages.length ? Math.max(...pages) : null;
  const link = sourceLink(file, first);
  const pageText = first && last ? (first === last ? `Page ${first}` : `Pages ${first}–${last}`) : '';
  return (
    <section className={`cds-block${block.kind === 'factors' || (block.columns?.length ?? 0) > 4 ? ' cds-block-wide' : ''}`}>
      <header>
        <h3>{forYear(block.title, file.year)}</h3>
        <span className="cds-source">
          <span title="Number of this question in the official form">{block.id}</span>
          {pageText && (link ? <a href={link} target="_blank" rel="noopener noreferrer" title="Open the official file">{pageText}</a> : <span>{pageText}</span>)}
        </span>
      </header>
      {block.kind === 'table' && <TableBlock block={{...block, columns: block.columns?.map(title => forYear(title, file.year))}} lines={lines} />}
      {block.kind === 'list' && <ListBlock lines={lines} />}
      {block.kind === 'checks' && <ChecksBlock lines={lines} all={search ? [] : block.rows} />}
      {block.kind === 'factors' && <FactorsBlock lines={lines} />}
      {block.kind === 'bars' && (
        <ShareBars rows={lines.filter(line => typeof line.shown[0]?.value === 'number').map(line => ({key: line.row.label, label: <QuestionName row={line.row} />, value: line.shown[0]!.value as number, text: <AnswerText shown={line.shown[0]} />, total: line.row.total}))} />
      )}
      {notes.map(note => (
        <p className="cds-mistake" key={note.says}>
          <TriangleAlert size={15} aria-hidden="true" />
          <span><strong>Problem in the official file.</strong> {note.says}. {note.problem}.</span>
        </p>
      ))}
    </section>
  );
}

function GroupView({groups, file, search}: {groups: Group[]; file: CdsFile; search: string}) {
  const seen = new Set<string>();
  const blocks = groups.flatMap(group => group.blocks.map((block, i) => {
    // A note goes to the first block of its question only.
    const notes = file.notes.filter(note => covers(block.id, note.question) && !seen.has(note.question + note.says));
    if (linesOf(block, file.answers, search).length) notes.forEach(note => seen.add(note.question + note.says));
    return {key: `${group.id}-${i}`, block, notes: search ? [] : notes};
  }));
  const any = blocks.some(({block}) => linesOf(block, file.answers, search).length);
  if (!any) return <p className="cds-empty">{search ? 'No answer in this file matches these words.' : file.remark ? 'We could not read this part of the file.' : 'This college left this part of the form empty.'}</p>;
  return <div className="cds-blocks">{blocks.map(({key, block, notes}) => <BlockView key={key} block={block} file={file} search={search} notes={notes} />)}</div>;
}

function Fact({label, value, note, long = false}: {label: string; value: ReactNode; note?: ReactNode; long?: boolean}) {
  return (
    <div className={`cx-metric${long ? ' cds-fact-long' : ''}`}>
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1);
// Cuts a long answer after a whole word.
const shorten = (words: string, limit: number) => (words.length <= limit ? words : `${words.slice(0, words.lastIndexOf(' ', limit)).replace(/[\s,;(]+$/, '')}…`);

// The answers an international applicant looks for first.
function InternationalView({file}: {file: CdsFile}) {
  const {answers} = file;
  const show = (cell: string) => showCell(cell, answers);
  const text = (cell: string) => show(cell)?.text;
  const nothing = file.remark ? 'Not read' : 'Not given';
  const value = (cell: string): ReactNode => (show(cell) ? <AnswerText shown={show(cell)} /> : nothing);
  const [applied, admitted] = [text('C.125'), text('C.126')];
  const all = text('X.admit_rate');
  const [students, undergraduates] = [text('B.211'), text('B.220')];
  const [aided, share] = [text('H.604'), text('X.intl_aided_share')];
  const parts = [['tuition', 'X.tuition_intl'], ['fees', 'X.fees_intl'], ['food and housing', 'X.food_housing']].flatMap(([label, code]) => (text(code) ? [`${label} ${text(code)}`] : []));
  const missing = [['fees', 'X.fees_intl'], ['food and housing', 'X.food_housing']].flatMap(([label, code]) => (text(code) ? [] : [label]));
  const priceNote = !text('X.tuition_intl') ? (file.ownership === 1 ? undefined : 'Not in the file. Private colleges usually charge everyone the same: see Tuition at the top') : text('X.cost_intl') ? 'Tuition, fees, food and housing for an international student, before aid' : `${parts.length > 1 ? `${capital(parts.slice(1).join(', '))}. ` : ''}The file does not give the ${missing.join(' or ')}.`;
  const season = withSeason(file.id, answers);
  const dates = (cell: string) => showCell(cell, season)?.text;
  const early = [['Early decision', 'C.2102+C.2103'], ['early decision II', 'C.2106+C.2107'], ['early action', 'C.2202+C.2203']].flatMap(([label, code]) => (dates(code) ? [`${label} ${dates(code)}`] : []));
  const forms = [['the college’s own form', 'H.701'], ['CSS Profile', 'H.702']].flatMap(([label, code]) => (isTicked(show(code)) ? [label] : []));
  const otherForm = isTicked(show('H.703+H.704')) ? text('H.703+H.704')!.replace(/^Yes$/, 'another form') : '';
  // Some colleges write a long list here. All of it is under "Financial aid".
  const formNotes = [
    ...(forms.length && otherForm ? [`Also ${shorten(otherForm, 80)}`] : []),
    ...(text('H.902+H.903') ? [`Send by ${text('H.902+H.903')}`] : text('H.905+H.906') ? [`Deadline ${text('H.905+H.906')}`] : []),
  ];
  const formNames = forms.length ? capital(forms.join(', ')) : capital(shorten(otherForm, 80));
  const decisive = CDS_GROUPS[0].blocks.find(block => block.kind === 'factors')!.rows.filter(row => text(row.cells[0]!) === 'Very important').map(row => row.label);
  const aidType = answers['X.intl_aid'];
  const mistakes = file.notes.filter(note => ['H6', 'C8', 'G1'].includes(note.question));
  return (
    <>
      <div className="cx-metrics cds-facts">
        <Fact label="International admit rate" value={value('X.intl_admit_rate')} note={applied && admitted ? `${admitted} of ${applied} admitted.${all ? ` All applicants: ${all}.` : ''}` : all ? `The file does not give it. All applicants: ${all}.` : undefined} />
        <Fact label="International students" value={value('X.intl_share')} note={students && undergraduates ? `${students} of ${undergraduates} undergraduates` : undefined} />
        <Fact label="College aid" value={aidType ? <>{formatAnswer('X.intl_aid', aidType[0])}{aidType[2] === 'u' && <Unsure />}</> : nothing} note={aided ? `${aided} international ${aided === '1' ? 'student' : 'students'} got it${share ? ` (${share} of all)` : ''}` : 'Aid from the college itself for international students'} />
        <Fact label="Average aid" value={value('H.605')} note={text('H.605') ? 'For one year, for each student who got it' : undefined} />
        <Fact label={`${show('X.cost_intl') || !show('X.tuition_intl') ? 'Price' : 'Tuition'}${file.priceYear ? ` for ${shortYear(file.priceYear)}` : ' for a year'}`} value={value(show('X.cost_intl') ? 'X.cost_intl' : 'X.tuition_intl')} note={priceNote} />
        <Fact label={`SAT or ACT for fall ${entryYear(file.year)}`} value={value('X.test_policy')} long={(text('X.test_policy')?.length ?? 0) > 24} note={text('X.sat25~X.sat75') ? `Half of the first-years who sent an SAT scored ${text('X.sat25~X.sat75')}` : undefined} />
        <Fact label="Regular deadline" value={dates('C.1402+C.1403') ?? nothing} note={early.length ? `${capital(early.join(', '))}. Confirm on the college’s website.` : 'Confirm on the college’s website.'} />
        <Fact label="Aid forms" value={formNames || nothing} long={formNames.length > 30} note={formNotes.length ? formNotes.join('. ') : undefined} />
      </div>
      <PriceTable answers={answers} year={file.priceYear ? shortYear(file.priceYear) : 'as in the file'} lastYear={file.priceYear != null && file.priceYear <= manifest.newestYear} />
      {decisive.length > 0 && <p className="cds-decisive"><strong>Very important in the decision:</strong> {decisive.join(', ')}.</p>}
      {mistakes.map(note => (
        <p className="cds-mistake" key={note.says}><TriangleAlert size={15} aria-hidden="true" /><span><strong>Problem in the official file.</strong> {note.says}. {note.problem}.</span></p>
      ))}
      <p className="cx-fine">“International” means students who are not US citizens or permanent residents. The form calls them nonresidents.</p>
    </>
  );
}

function HowRead({file}: {file: CdsFile}) {
  const statuses = Object.values(file.answers).flatMap(answer => (answer && answer[2] !== 'c' ? [answer[2]] : []));
  const share = (...wanted: string[]) => (100 * statuses.filter(status => wanted.includes(status)).length) / statuses.length;
  const unsure = statuses.filter(status => status === 'u').length;
  const source = file.format === 'xlsx' ? 'the cells of an Excel file' : file.format === 'pdf_form' ? 'the fields of a PDF form' : file.format === 'web_page' ? 'the college’s web page' : 'the text of a PDF';
  return (
    <p className="cx-fine cds-how">
      {statuses.length.toLocaleString('en-US')} answers, read by a program from {source}. {share('e', 'v') >= 1 ? `${formatPercentValue(share('e', 'v'))} come straight from a field or cell, or their totals add up. ` : ''}
      {unsure ? <>{unsure === 1 ? 'One answer is' : `${unsure} answers are`} marked <Unsure /> because the file is not clear there. </> : ''}
      Always confirm deadlines and prices on the college’s website.
    </p>
  );
}

const TABS = [{id: 'international', title: 'International students'}, ...CDS_GROUPS.map(({id, title}) => ({id, title}))];
const readDate = (iso: string) => new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', {day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC'});

// The Common Data Set part of a college page.
export function CollegeCds({id, name}: {id: number; name: string}) {
  const [file, setFile] = useState<CdsFile | null | undefined>(undefined);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState('international');
  const [search, setSearch] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    loadCds<{file: CdsFile | null}>(`/api/cds?college=${id}&v=${manifest.version}`, controller.signal)
      .then(body => {
        setFile(body.file && {...body.file, notes: [...body.file.notes, ...seasonNotes(id, body.file.answers)]});
        // Links from the explorer end in #cds, but the section exists only now.
        if (window.location.hash === '#cds') requestAnimationFrame(() => document.getElementById('cds')?.scrollIntoView());
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'The Common Data Set is temporarily unavailable.');
      });
    return () => controller.abort();
  }, [id, attempt]);
  const groups = useMemo(() => (search.trim() ? CDS_GROUPS : CDS_GROUPS.filter(group => group.id === tab)), [search, tab]);

  if (error) {
    return (
      <section className="wx-section cds" id="cds">
        <h2>Common Data Set</h2>
        <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
      </section>
    );
  }
  if (file === undefined) return <section className="wx-section cds cx-skeleton cds-loading" id="cds" aria-busy="true" aria-label="Loading the Common Data Set" />;
  if (file === null) {
    return (
      <section className="wx-section wx-pending cds" id="cds">
        <h2>Common Data Set</h2>
        <p>We have not read {name}’s Common Data Set yet. <a className="inline-link" href="/colleges/cds">See the {manifest.colleges} colleges we have</a>.</p>
      </section>
    );
  }
  const official = sourceLink(file, null);
  const old = file.year < manifest.newestYear;
  return (
    <section className="wx-section cds" id="cds" aria-labelledby="cds-title">
      <div className="wx-section-head">
        <div>
          <h2 id="cds-title">Common Data Set {shortYear(file.year)}</h2>
          <p className="cds-intro">
            {file.short}’s own answers, read on {readDate(file.retrievedOn)}. {old ? 'This is the newest file we found, so some numbers are older. ' : ''}{file.remark ? `${file.remark} ` : ''}Select any line to see it for all {manifest.colleges} colleges.
          </p>
        </div>
        {official && <a className="secondary cds-official" href={official} target="_blank" rel="noopener noreferrer">Official file <ExternalLink size={16} /></a>}
      </div>
      <div className="cds-bar">
        <label className="search-field cds-search">
          <Search size={17} />
          <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search this file" aria-label="Search this college’s answers" maxLength={60} />
          {search && <button type="button" className="cx-clear-input" onClick={() => setSearch('')} aria-label="Clear search"><X size={16} /></button>}
        </label>
        <nav className="cx-chips cds-tabs" aria-label="Parts of the Common Data Set">
          {TABS.map(item => {
            const current = !search.trim() && tab === item.id;
            return <button key={item.id} type="button" className={`cx-chip${current ? ' cx-chip-active' : ''}`} aria-pressed={current} onClick={() => { setSearch(''); setTab(item.id); }}>{item.title}</button>;
          })}
        </nav>
      </div>
      {tab === 'international' && !search.trim() ? <InternationalView file={file} /> : <GroupView groups={groups} file={file} search={search.trim()} />}
      <HowRead file={file} />
    </section>
  );
}
