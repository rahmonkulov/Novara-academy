'use client';
import {useState, type FormEvent} from 'react';
import {ArrowLeft, ArrowRight, CalendarDays, ExternalLink, Minus, Pencil, Pin, PinOff, Plus, Reply, Trash2} from 'lucide-react';
import {SoftLink} from '../../soft-link';
import {communityHref, shortOf} from '../first';
import {act, askToSignIn, useMe} from '../me';
import {Body, Light, PlaceTag, Report, Share, TextBox, Time, Vote, Who, nowSeconds} from '../parts';
import type {Answer, Thread} from '../posts';
import {KINDS, LIMITS, TOPICS, hasContact, plural, showDay} from '../rules';

const DEEPEST = 3; // replies further down stand below each other, or the lines get too short on a phone

async function reload(id: string): Promise<Thread> {
  const response = await fetch(`/api/community?id=${id}`);
  const body = (await response.json().catch(() => ({}))) as Thread & {error?: string};
  if (!response.ok) throw new Error(body.error || 'The post did not load.');
  return body;
}

// The box for an answer, for a reply and for changing a text.
function Write({label, button, start = '', lit, most = LIMITS.answer, autoFocus = false, onSend, onCancel}: {
  label: string; button: string; start?: string; lit?: string; most?: number; autoFocus?: boolean; onSend: (text: string, official: boolean) => Promise<void>; onCancel?: () => void;
}) {
  const {me} = useMe();
  const [text, setText] = useState(start);
  const [official, setOfficial] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!me) return askToSignIn('Sign in to answer');
    setBusy(true);
    setError('');
    try {
      await onSend(text, Boolean(lit) && official);
      setText('');
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  };
  return (
    <form className="th-write" onSubmit={send}>
      <TextBox value={text} onChange={setText} label={label} placeholder={label} most={most} rows={autoFocus ? 3 : 2} autoFocus={autoFocus} />
      {hasContact(text) && !start && <p className="co-warn">Everyone can read this. Please leave out phone numbers, emails and personal accounts.</p>}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div>
        {lit && <label className="th-as"><input type="checkbox" checked={official} onChange={event => setOfficial(event.target.checked)} /> Answer as <Light name={lit} /></label>}
        {onCancel && <button type="button" className="quiet" onClick={onCancel}>Cancel</button>}
        <button type="submit" className="primary" disabled={busy || text.trim().length < LIMITS.answerMin}>{busy ? 'Sending…' : button}</button>
      </div>
    </form>
  );
}

function Delete({onDelete}: {onDelete: () => Promise<void>}) {
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  if (error) return <span className="po-tool" role="alert">{error}</span>;
  return sure ? (
    <span className="po-sure">
      Delete it for good? <button type="button" className="inline-link" onClick={() => void onDelete().catch((problem: Error) => setError(problem.message))}>Delete</button> <button type="button" className="inline-link" onClick={() => setSure(false)}>Keep it</button>
    </span>
  ) : <button type="button" className="po-tool" onClick={() => setSure(true)}><Trash2 size={15} /> Delete</button>;
}

export function ThreadView({first, now: atRequest}: {first: Thread; now: number}) {
  const {me} = useMe();
  const [{post, answers}, setThread] = useState(first);
  const [now, setNow] = useState(atRequest);
  const [at, setAt] = useState(''); // the answer that someone replies to or changes: 'reply:a…', 'edit:a…', 'edit:p…'
  const [gone, setGone] = useState(false);
  const [title, setTitle] = useState(post.title);
  const [newest, setNewest] = useState(false); // the best answers first, or the newest
  // Answers that are folded to one line, with everything below them. Those that many voted down start like that.
  const [folded, setFolded] = useState(() => new Set(answers.filter(item => item.folded).map(item => item.id)));
  const again = async () => {
    setThread(await reload(post.id));
    setNow(nowSeconds());
    setAt('');
  };
  const office = post.place && me?.offices.find(item => item.place === post.place!.key);
  const answer = (parent?: string) => async (text: string, official: boolean) => {
    await act('answer', {post: post.id, parent, text, official});
    await again();
  };
  const change = (id: string) => async (text: string) => {
    await act('edit', {id, text, title});
    await again();
  };
  const remove = (id: string) => async () => {
    await act('remove', {id});
    if (id !== post.id) return again();
    const rest = await reload(id).catch(() => null);
    if (rest) setThread(rest);
    else setGone(true);
  };
  const children = (parent: string) => {
    const list = answers.filter(item => item.parent === parent);
    return newest && !parent ? list.sort((a, b) => b.created - a.created) : list;
  };
  // A deleted answer stays as a line while others stand below it.
  const alive = (item: Answer): boolean => item.status === 'ok' || (item.status === 'held' && Boolean(item.text)) || children(item.id).some(alive);
  const under = (item: Answer): number => children(item.id).filter(alive).reduce((sum, child) => sum + 1 + under(child), 0);
  const fold = (id: string) => {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFolded(next);
  };

  const show = (item: Answer, depth: number) => {
    const below = children(item.id).filter(alive);
    const readable = item.status === 'ok' || Boolean(item.text);
    const closed = folded.has(item.id);
    const more = under(item);
    const line = (
      <button type="button" className="an-fold" aria-expanded={!closed} aria-label={closed ? 'Open this answer' : 'Fold this answer and everything below it'} onClick={() => fold(item.id)}>
        {closed ? <Plus size={14} strokeWidth={2.4} /> : <Minus size={14} strokeWidth={2.4} />}
      </button>
    );
    if (closed) {
      return (
        <li key={item.id} id={item.id}>
          <p className="an-top an-closed">{line}{readable ? <Who post={{...item, place: post.place}} /> : <span>Deleted</span>}<Time at={item.created} now={now} />{more > 0 && <span>{plural(more, 'answer')} below</span>}{item.folded && <span>Many did not find this helpful</span>}</p>
        </li>
      );
    }
    return (
      <li key={item.id} id={item.id}>
        <article className="an" data-lit={(item.official && readable) || undefined}>
          {readable ? (
            <>
              <p className="an-top">{line}<Who post={{...item, place: post.place}} /><Time at={item.created} now={now} edited={item.edited} />{item.status === 'held' && <span className="po-held">Reported, waits for a check</span>}</p>
              {at === `edit:${item.id}` ? <Write label="Your answer" button="Save" start={item.text} autoFocus onSend={change(item.id)} onCancel={() => setAt('')} /> : <Body text={item.text} />}
              <div className="po-tools">
                <Vote id={item.id} score={item.score} vote={item.vote} mine={item.mine} wide />
                {post.status === 'ok' && <button type="button" className="po-tool" onClick={() => (me ? setAt(`reply:${item.id}`) : askToSignIn('Sign in to reply'))}><Reply size={16} /> Reply</button>}
                {item.mine && <button type="button" className="po-tool" onClick={() => setAt(`edit:${item.id}`)}><Pencil size={15} /> Change</button>}
                {(item.mine || me?.admin) && <Delete onDelete={remove(item.id)} />}
                {!item.mine && <Report id={item.id} />}
              </div>
              {at === `reply:${item.id}` && <Write label="Your reply" button="Reply" lit={office?.name} autoFocus onSend={answer(item.id)} onCancel={() => setAt('')} />}
            </>
          ) : <p className="an-gone">{line} This answer was deleted.</p>}
        </article>
        {below.length > 0 && <ol data-flat={depth >= DEEPEST || undefined}>{below.map(child => show(child, depth + 1))}</ol>}
      </li>
    );
  };

  if (gone) {
    return (
      <div className="co-none co-lost">
        <h1>Your post is deleted</h1>
        <SoftLink className="more" href="/community">All questions <ArrowRight size={18} /></SoftLink>
      </div>
    );
  }
  const top = children('').filter(alive);
  const lit = post.official && Boolean(post.place);
  const readable = Boolean(post.title);
  const canPin = Boolean(post.place) && post.status === 'ok' && (Boolean(office) || Boolean(me?.admin));
  return (
    <>
      {post.place
        ? <SoftLink className="quiet cx-back" href={communityHref(post.place.key)}><ArrowLeft size={16} /> {shortOf(post.place)}</SoftLink>
        : <SoftLink className="quiet cx-back" href="/community"><ArrowLeft size={16} /> Community</SoftLink>}
      <article className="th" data-lit={lit || undefined}>
        <p className="po-top">
          {!lit && post.place && <PlaceTag place={post.place} />}
          {readable && <Who post={post} />}
          <Time at={post.created} now={now} edited={post.edited} />
          {post.pinned && <span className="po-pin"><Pin size={14} /> Pinned</span>}
          {post.kind !== 'question' && <span className="po-kind">{KINDS[post.kind]}</span>}
          {post.topic && <span>{TOPICS[post.topic]}</span>}
          {readable && post.status === 'held' && <span className="po-held">Reported, waits for a check</span>}
        </p>
        {!readable ? <h1 className="an-gone">{post.status === 'held' ? 'This post was reported. We are looking at it.' : 'This post was deleted'}</h1> : at === `edit:${post.id}` ? (
          <div className="th-edit">
            <input value={title} onChange={event => setTitle(event.target.value)} aria-label="Title" maxLength={LIMITS.title} />
            <Write label="More about it" button="Save" start={post.text} most={LIMITS.post} autoFocus onSend={change(post.id)} onCancel={() => setAt('')} />
          </div>
        ) : (
          <>
            <h1>{post.title}</h1>
            {post.day && <p className="po-day"><CalendarDays size={19} /> {showDay(post.day)}</p>}
            {post.text && <Body text={post.text} />}
            {post.link && <a className="secondary th-link" href={post.link} target="_blank" rel="noopener noreferrer">Read more on the university’s site <ExternalLink size={16} /></a>}
          </>
        )}
        {readable && (
          <div className="po-tools">
            <Vote id={post.id} score={post.score} vote={post.vote} mine={post.mine} wide />
            <Share title={post.title} />
            {canPin && <button type="button" className="po-tool" onClick={() => void act('pin', {id: post.id, on: !post.pinned}).then(again).catch(() => {})}>{post.pinned ? <><PinOff size={15} /> Take down</> : <><Pin size={15} /> Pin to the top</>}</button>}
            {post.mine && post.status !== 'gone' && <button type="button" className="po-tool" onClick={() => setAt(`edit:${post.id}`)}><Pencil size={15} /> Change</button>}
            {(post.mine || me?.admin) && <Delete onDelete={remove(post.id)} />}
            {!post.mine && <Report id={post.id} />}
          </div>
        )}
      </article>

      <section className="th-answers" aria-labelledby="answers-title">
        <div className="th-head">
          <h2 id="answers-title">{post.answers ? plural(post.answers, 'answer') : post.kind === 'question' ? 'No answer yet' : 'Nobody has said anything yet'}</h2>
          {top.length > 1 && (
            <div className="dl-only" role="group" aria-label="In which order">
              <button type="button" aria-pressed={!newest} onClick={() => setNewest(false)}>Best</button>
              <button type="button" aria-pressed={newest} onClick={() => setNewest(true)}>New</button>
            </div>
          )}
        </div>
        {post.status === 'ok' && <Write label={post.kind === 'question' ? 'Do you know the answer?' : 'What do you think?'} button="Answer" lit={office?.name} onSend={answer()} />}
        {top.length > 0 && <ol className="th-list">{top.map(item => show(item, 0))}</ol>}
      </section>
    </>
  );
}
