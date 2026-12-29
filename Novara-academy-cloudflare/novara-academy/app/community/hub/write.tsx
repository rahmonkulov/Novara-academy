'use client';
import {useEffect, useRef, useState, type FormEvent} from 'react';
import {BarChart3, ChevronDown, CircleHelp, Link2, MessagesSquare, Plus, Search, X} from 'lucide-react';
import {BRAND} from '../../brand';
import {type Route} from '../address';
import {ABROAD, communityHref, firstPlace, shortOf} from '../first';
import {useJoined} from '../join';
import {act, askToSignIn, useMe} from '../me';
import {Window} from '../parts';
import type {Place} from '../places';
import {LIMITS, POLL, TOPICS, cleanLink, hasContact, plural, postHref, type Kind, type Topic} from '../rules';
import {BackButton, Bar} from './frame';
import {PlaceIcon} from './card';
import {PlaceLine, usePlaces} from './search-box';
import {forgetLists, useRooms, useScreen} from './store';
import {goTo, useTitle, useWay} from './way';
import {ContactWarning, Editor} from './writer';

// Writing a post: a question, something to discuss, a poll or a link.

type What = 'question' | 'talk' | 'poll' | 'link';
const WHAT: Record<What, {label: string; icon: React.ReactNode; title: string; text: string; example: string}> = {
  question: {label: 'Question', icon: <CircleHelp size={19} />, title: 'Your question', text: 'What others should know to answer: your grades, the programme, what you already found', example: 'Is IELTS 6.5 enough for Computer Science at HKU in 2027?'},
  talk: {label: 'Discussion', icon: <MessagesSquare size={19} />, title: 'Title', text: 'Your text', example: 'How I chose between two offers'},
  poll: {label: 'Poll', icon: <BarChart3 size={19} />, title: 'What do you want to know?', text: 'Say more, if you want', example: 'HKU or HKUST for economics?'},
  link: {label: 'Link', icon: <Link2 size={19} />, title: 'Title', text: 'Why is it worth reading?', example: 'The new list of accepted certificates'},
};

// What someone typed stays in this browser until it is posted, also when they leave the page to sign in.
const DRAFT = 'novara-draft';
type Draft = {what: What; title: string; text: string; options: string[]; link: string};
const EMPTY: Draft = {what: 'question', title: '', text: '', options: ['', ''], link: ''};
function readDraft(): Draft | null {
  try {
    const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Partial<Draft> | null;
    return draft && typeof draft.title === 'string' ? {...EMPTY, ...draft, what: draft.what && draft.what in WHAT ? draft.what : 'question'} : null;
  } catch {
    return null;
  }
}
function keepDraft(draft: Draft | null) {
  try {
    if (draft) sessionStorage.setItem(DRAFT, JSON.stringify(draft));
    else sessionStorage.removeItem(DRAFT);
  } catch {
    // The form works without keeping a draft.
  }
}

function ChoosePlace({onChoose, onClose}: {onChoose: (place: Place | null) => void; onClose: () => void}) {
  const rooms = useRooms();
  const joined = useJoined();
  const [text, setText] = useState('');
  const {places, waiting} = usePlaces(text, 8);
  const typed = text.trim().length > 1;
  const list = typed ? places : [...rooms.filter(joined), ...rooms.filter(room => !joined(room))].slice(0, 24);
  const choose = (place: Place | null) => {
    onChoose(place);
    onClose();
  };
  return (
    <Window open title="Where do you post it?" onClose={onClose} className="win-tall">
      <label className="bar-find"><Search size={18} /><input type="search" value={text} onChange={event => setText(event.target.value)} placeholder="Type a university" aria-label="Type a university" maxLength={80} autoFocus /></label>
      <ul className="cp-list">
        {!typed && <li><button type="button" onClick={() => choose(null)}><PlaceIcon place={ABROAD} /><span><strong>{ABROAD.name}</strong><small>Not about one university</small></span></button></li>}
        {list.map(place => <li key={place.key}><button type="button" onClick={() => choose(place)}><PlaceLine place={place} /></button></li>)}
        {typed && !list.length && <li className="cp-note">{waiting ? 'Looking…' : 'No university has this name. Try its English name.'}</li>}
      </ul>
    </Window>
  );
}

export function WriteScreen({href, route}: {href: string; route: Extract<Route, {at: 'write'}>}) {
  const {go} = useWay();
  const {me, loaded} = useMe();
  const {kept} = useScreen(href);
  const given = kept?.screen.at === 'write' ? kept.screen.place : firstPlace(route.place);
  const [chosen, setChosen] = useState<Place | null | undefined>(undefined); // undefined: what the address says
  const place = chosen === undefined ? given : chosen;
  const [draft, setDraft] = useState<Draft>({...EMPTY, title: route.title});
  const [topic, setTopic] = useState<Topic | ''>(route.topic);
  const [days, setDays] = useState<number>(POLL.days[1]);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const form = useRef<HTMLFormElement>(null);
  const {what, title, text, options, link} = draft;
  useTitle(`Create a post · ${BRAND.name}`);

  useEffect(() => {
    const kept = readDraft();
    if (kept && !route.title) setDraft(kept);
  }, [route.title]);
  const change = (patch: Partial<Draft>) => {
    const next = {...draft, ...patch};
    setDraft(next);
    setError('');
    keepDraft(next.title || next.text || next.link || next.options.some(Boolean) ? next : null);
  };

  const answers = options.map(option => option.trim()).filter(Boolean);
  const ready = [...title.trim()].length >= LIMITS.titleMin && (what !== 'poll' || answers.length >= POLL.least) && (what !== 'link' || cleanLink(link) !== '');
  const send = async () => {
    if (!me) return askToSignIn('Sign in to post', () => form.current?.requestSubmit());
    setBusy(true);
    setError('');
    try {
      const kind: Kind = what === 'link' ? 'talk' : what;
      const {id} = await act<{id: string}>('post', {kind, place: place?.key, title, text, topic, ...(what === 'poll' && {options: answers, days}), ...(what === 'link' && {link})});
      keepDraft(null);
      forgetLists();
      go(postHref(id), {replace: true});
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !busy) void send();
  };
  const words = WHAT[what];
  const back = place ? communityHref(place.key) : '/community';
  const button = <button type="submit" form="write" className="go" disabled={busy || !loaded || !ready}>{busy ? 'Posting…' : 'Post'}</button>;
  return (
    <div className="sc sc-write">
      <Bar left={<BackButton to={back} />} title="Create a post" right={button} />
      <div className="sc-main">
        <h1 className="only-wide se-title">Create a post</h1>
        <form id="write" ref={form} className="wr" onSubmit={submit}>
          <button type="button" className="wr-place" onClick={() => setChoosing(true)} aria-haspopup="dialog"><PlaceIcon place={place ?? ABROAD} /><strong>{shortOf(place ?? ABROAD)}</strong><ChevronDown size={18} /></button>
          <div className="ft-tabs3 wr-what" role="tablist" aria-label="What is it?" data-sideways="">
            {(Object.entries(WHAT) as [What, (typeof WHAT)[What]][]).map(([key, {label, icon}]) => <button key={key} type="button" role="tab" aria-selected={what === key} onClick={() => change({what: key})}>{icon}{label}</button>)}
          </div>
          <div className="wr-title">
            <textarea value={title} rows={1} onChange={event => change({title: event.target.value.replace(/\n/g, ' ')})} onKeyDown={event => event.key === 'Enter' && event.preventDefault()} maxLength={LIMITS.title} placeholder={words.example} aria-label={words.title} />
            <small>{[...title].length}/{LIMITS.title}</small>
          </div>
          {what === 'link' && <input className="wr-link" type="url" inputMode="url" value={link} onChange={event => change({link: event.target.value})} placeholder="https://" aria-label="The link" />}
          {what === 'poll' && (
            <fieldset className="wr-poll">
              <legend>Answers to choose from</legend>
              {options.map((option, i) => (
                <div key={i}>
                  <input value={option} onChange={event => change({options: options.map((old, j) => (i === j ? event.target.value : old))})} maxLength={LIMITS.option} placeholder={`Answer ${i + 1}`} aria-label={`Answer ${i + 1}`} />
                  {options.length > POLL.least && <button type="button" className="ic" aria-label={`Take answer ${i + 1} away`} onClick={() => change({options: options.filter((_, j) => i !== j)})}><X size={18} /></button>}
                </div>
              ))}
              <div>
                {options.length < POLL.most && <button type="button" className="act" onClick={() => change({options: [...options, '']})}><Plus size={18} /> Another answer</button>}
                <label>Open for <select value={days} onChange={event => setDays(Number(event.target.value))}>{POLL.days.map(count => <option key={count} value={count}>{plural(count, 'day')}</option>)}</select></label>
              </div>
            </fieldset>
          )}
          <Editor value={text} onChange={next => change({text: next})} label="More about it" placeholder={words.text} most={LIMITS.post} rows={what === 'question' || what === 'talk' ? 6 : 3} />
          {hasContact(`${title} ${text}`) && <ContactWarning />}
          <div className="wr-topics" role="group" aria-label="What is it about?">
            {(Object.entries(TOPICS) as [Topic, string][]).map(([key, label]) => <button key={key} type="button" className="od-chip" data-topic={key} aria-pressed={topic === key} onClick={() => setTopic(topic === key ? '' : key)}>{label}</button>)}
          </div>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="wr-do only-wide">{button}</div>
        </form>
      </div>
      <aside className="sc-side">
        <section className="sd">
          <h2>Questions that get answers</h2>
          <p>Name the programme and the year. “Is 6.5 enough?” is hard to answer. “Is IELTS 6.5 enough for Economics at HKU in 2027?” is easy.</p>
          <p>Say what you already read. Then nobody repeats it to you.</p>
          <p>If you choose a university with its light on, it sees your question itself.</p>
          <button type="button" className="sd-all" onClick={() => goTo('/rules')}>The rules, on one page</button>
        </section>
      </aside>
      {choosing && <ChoosePlace onChoose={setChosen} onClose={() => setChoosing(false)} />}
    </div>
  );
}
