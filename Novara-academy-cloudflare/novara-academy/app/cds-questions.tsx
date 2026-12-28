'use client';
import {useEffect, useMemo, useState} from 'react';
import {ArrowLeft, Search, X} from 'lucide-react';
import manifest from './cds-data/manifest.json';
import {loadCds} from './cds-load';
import {CDS_GROUPS, CDS_QUESTIONS, cellCodes, findQuestion, forYear, type Question} from './cds-layout';
import {compareKeys, formatAnswer, isDate, isTicked, kindOf, shortYear, showCell, sortKey, startsDown, type CdsAnswers, type CdsCollege, type Shown} from './cds-lib';
import {AnswerText} from './cds-view';
import {isSeasonDate, withSeason} from './season';

type Answered = {items: {code: string; question: string; detail: string}[]; rows: {id: number; answers: CdsAnswers}[]};
type Line = {college: CdsCollege; shown: (Shown | null)[]};

// Good places to start for an international applicant.
const SUGGESTED = ['C.125', 'H.604', 'H.601', 'C.705', 'C.708', 'C.802', 'C.202', 'C.8G03', 'E.107', 'F.407', 'C.1302', 'J.187'];

function matches(question: Question, words: string[]): boolean {
  const text = `${question.block.id} ${question.name} ${question.group.title}`.toLowerCase();
  return words.every(word => text.includes(word));
}

function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function Summary({question, lines, column}: {question: Question; lines: Line[]; column: number}) {
  const cell = question.row.cells[column];
  const given = lines.flatMap(line => (line.shown[column] ? [{college: line.college, shown: line.shown[column]!}] : []));
  if (!cell || !given.length) return null;
  if (question.block.kind === 'checks') {
    return <p className="cds-summary"><strong>{given.filter(item => isTicked(item.shown)).length}</strong> of {lines.length} colleges tick this.</p>;
  }
  const code = cellCodes(cell)[0];
  if (!isDate(cell) && given.every(item => typeof item.shown.value === 'number')) {
    const sorted = [...given].sort((a, b) => (a.shown.value as number) - (b.shown.value as number));
    const [low, high] = [sorted[0], sorted[sorted.length - 1]];
    const middle = median(given.map(item => item.shown.value as number));
    return (
      <p className="cds-summary">
        Half of the {given.length} colleges are above <strong>{cell.includes('/') ? formatAnswer('X.admit_rate', middle) : formatAnswer(code, Math.abs(middle) >= 100 ? Math.round(middle) : middle)}</strong>, half below.
        Lowest: {low.college.short}, {low.shown.text}. Highest: {high.college.short}, {high.shown.text}.
      </p>
    );
  }
  const counts = new Map<string, number>();
  for (const {shown} of given) counts.set(shown.text, (counts.get(shown.text) ?? 0) + 1);
  const ranked = [...counts].sort((a, b) => b[1] - a[1]);
  if (counts.size > 6) return ranked[0][1] > 2 ? <p className="cds-summary">Most common answer: <strong>{ranked[0][0]}</strong>, at {ranked[0][1]} colleges.</p> : null;
  return (
    <ul className="cds-counts">
      {ranked.map(([text, count]) => <li key={text}><strong>{count}</strong> {text}</li>)}
    </ul>
  );
}

// The wording of the official form, or how we worked the value out.
function Wording({items}: {items: Answered['items']}) {
  const own = items.find(item => item.code.startsWith('X.'));
  const official = [...new Set(items.filter(item => !item.code.startsWith('X.')).map(item => item.question.replace(/[\s:]*\b(Month|Day)$/, '').trim()))].slice(0, 3);
  if (official.length) return <p className="cds-official-words">In the official form: “{official.join('” / “')}”</p>;
  return own ? <p className="cds-official-words">We work this out from the official numbers: {own.detail}.</p> : null;
}

function Answers({question, colleges, saved, onlyMine, onOnlyMine}: {question: Question; colleges: CdsCollege[]; saved: number[]; onlyMine: boolean; onOnlyMine: (value: boolean) => void}) {
  const [data, setData] = useState<Answered | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const cells = question.row.cells;
  const titles = question.block.columns ?? ['Answer'];
  const [sort, setSort] = useState<{column: number; down: boolean} | null>(null);
  useEffect(() => {
    const controller = new AbortController();
    const codes = [...new Set(cells.flatMap(cellCodes))];
    setData(null);
    setError('');
    setSort(null);
    loadCds<Answered>(`/api/cds?codes=${codes.join(',')}&v=${manifest.version}`, controller.signal)
      .then(setData)
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'The Common Data Set is temporarily unavailable.');
      });
    return () => controller.abort();
  }, [question, cells, attempt]);

  const lines = useMemo<Line[]>(() => {
    const answers = new Map(data?.rows.map(row => [row.id, row.answers]));
    return colleges.map(college => ({college, shown: cells.map(cell => showCell(cell, withSeason(college.id, answers.get(college.id) ?? {})))}));
  }, [data, colleges, cells]);
  const first = Math.max(0, cells.findIndex((cell, i) => cell && lines.some(line => line.shown[i])));
  const down = (column: number) => startsDown(cells[column], lines.map(line => line.shown[column]));
  const order = sort ?? {column: first, down: down(first)};
  const visible = useMemo(() => {
    const chosen = lines.filter(line => (!onlyMine || saved.includes(line.college.id)) && line.shown.some(Boolean));
    const key = (line: Line) => sortKey(cells[order.column], line.shown[order.column]);
    return chosen.sort((a, b) => {
      const [left, right] = [key(a), key(b)];
      const byName = a.college.short.localeCompare(b.college.short, 'en');
      if (left == null || right == null) return left == null && right == null ? byName : left == null ? 1 : -1;
      return (order.down ? -1 : 1) * compareKeys(left, right) || byName;
    });
  }, [lines, cells, onlyMine, saved, order.column, order.down]);
  const used = cells.map((_, i) => i).filter(i => lines.some(line => line.shown[i]));
  const bars = used.length === 1 && lines.every(line => !line.shown[used[0]] || typeof line.shown[used[0]]!.value === 'number') && !isDate(cells[used[0]]);
  const max = bars ? Math.max(...lines.map(line => Number(line.shown[used[0]]?.value ?? 0)), 1) : 1;
  const numeric = (i: number) => !cells[i]!.includes('+') && lines.every(line => typeof (line.shown[i]?.value ?? 0) === 'number');
  const missing = lines.filter(line => !line.shown.some(Boolean)).length;
  const mine = lines.filter(line => saved.includes(line.college.id)).length;

  return (
    <section className="cds-answer" aria-labelledby="question-title">
      <header>
        <div>
          <span className="cds-source"><span title="Number of this question in the official form">{question.block.id}</span> {question.group.title}</span>
          <h2 id="question-title">{forYear(question.name, manifest.newestYear)}</h2>
        </div>
      </header>
      {error ? (
        <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
      ) : !data ? (
        <div className="cx-skeleton cds-loading" aria-busy="true" aria-label="Loading answers" />
      ) : (
        <>
          <Summary question={question} lines={lines} column={order.column} />
          <Wording items={data.items} />
          {cells.some(isSeasonDate) && <p className="cds-official-words">These are this season’s dates, from Common App. The files are a year older. <a className="inline-link" href="/deadlines">What closes next</a></p>}
          <div className="cx-results-bar cds-answer-bar">
            <p>{visible.length} {visible.length === 1 ? 'college' : 'colleges'}{missing && !onlyMine ? `. ${missing} gave no answer${question.block.kind === 'checks' ? ' or did not tick it' : ''}.` : ''}</p>
            {mine > 0 && <button type="button" className={`cx-chip${onlyMine ? ' cx-chip-active' : ''}`} aria-pressed={onlyMine} onClick={() => onOnlyMine(!onlyMine)}>My list only</button>}
          </div>
          <div className="cds-scroll">
            <table className="cds-table cds-colleges">
              <thead>
                <tr>
                  <th scope="col">College</th>
                  {used.map(i => (
                    <th key={titles[i] ?? i} scope="col" className={numeric(i) && !bars ? 'cds-num' : undefined} aria-sort={order.column === i ? (order.down ? 'descending' : 'ascending') : 'none'}>
                      <button type="button" onClick={() => setSort({column: i, down: order.column === i ? !order.down : down(i)})}>{forYear(titles[i] ?? 'Answer', manifest.newestYear)}{order.column === i && <i aria-hidden="true">{'\u00a0'}{order.down ? '↓' : '↑'}</i>}</button>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {visible.map(({college, shown}) => (
                  <tr key={college.id}>
                    <th scope="row"><a href={`/colleges/${college.id}#cds`}>{college.short}</a>{college.year < manifest.newestYear && <small>{shortYear(college.year)} file</small>}</th>
                    {used.map(i => (
                      <td key={i} className={shown[i] && shown[i]!.text.length > 60 ? 'cds-words' : numeric(i) && !bars ? 'cds-num' : undefined}>
                        {bars && shown[i] ? <span className="cds-inline-bar"><span className="cds-track" aria-hidden="true"><span style={{width: `${(100 * Number(shown[i]!.value)) / max}%`}} /></span><span><AnswerText shown={shown[i]} /></span></span> : <AnswerText shown={shown[i]} />}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  );
}

export function CdsQuestions({colleges, saved, ask, onAsk}: {colleges: CdsCollege[]; saved: number[]; ask: string; onAsk: (code: string) => void}) {
  const [search, setSearch] = useState('');
  const [onlyMine, setOnlyMine] = useState(false);
  const words = search.toLowerCase().split(/\s+/).filter(Boolean);
  const found = useMemo(() => (words.length ? CDS_QUESTIONS.filter(question => matches(question, words)) : []), [search]); // eslint-disable-line react-hooks/exhaustive-deps
  const question = ask ? findQuestion(ask) : null;

  if (question && !words.length) {
    return (
      <>
        <button type="button" className="quiet cds-back" onClick={() => onAsk('')}><ArrowLeft size={16} /> All questions</button>
        <Answers question={question} colleges={colleges} saved={saved} onlyMine={onlyMine} onOnlyMine={setOnlyMine} />
      </>
    );
  }
  const choose = (code: string) => {
    setSearch('');
    onAsk(code);
    window.scrollTo({top: 0});
  };
  const list = (items: Question[]) => (
    <ul className="cds-found">
      {items.map(item => <li key={item.ask}><button type="button" onClick={() => choose(item.ask)}><span>{item.block.id}</span>{forYear(item.name, manifest.newestYear)}</button></li>)}
    </ul>
  );
  return (
    <section className="cds-lookup" aria-label="Look up a question">
      <label className="search-field cds-search">
        <Search size={18} />
        <input type="search" value={search} onChange={event => setSearch(event.target.value)} placeholder="Try “waiting list”, “AP” or “housing”" aria-label="Search the questions" maxLength={60} />
        {search && <button type="button" className="cx-clear-input" onClick={() => setSearch('')} aria-label="Clear search"><X size={16} /></button>}
      </label>
      {words.length > 0 ? (
        found.length ? (
          <>
            <p className="cds-summary" aria-live="polite">{found.length} {found.length === 1 ? 'line' : 'lines'} of the form</p>
            {list(found.slice(0, 40))}
            {found.length > 40 && <p className="cds-rest">Showing the first 40. Add a word to narrow it down.</p>}
          </>
        ) : <div className="empty-state"><Search size={28} /><h3>No question has these words.</h3><p>Try one word, such as “essay”, “aid” or “fee”.</p></div>
      ) : (
        <>
          <h2>Good questions to start with</h2>
          {list(SUGGESTED.flatMap(code => findQuestion(code) ?? []))}
          <h2>All questions</h2>
          {CDS_GROUPS.map(group => (
            <details className="cds-group" key={group.id}>
              <summary>{group.title}</summary>
              {list(CDS_QUESTIONS.filter(item => item.group.id === group.id))}
            </details>
          ))}
        </>
      )}
    </section>
  );
}
