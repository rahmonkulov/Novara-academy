'use client';
import {useState, type FormEvent} from 'react';
import {ArrowLeft, ArrowRight, CalendarDays, ExternalLink, Pencil, Reply, Trash2} from 'lucide-react';
import {SoftLink} from '../../soft-link';
import {act, askToSignIn, useMe} from '../me';
import {Body, Light, PlaceTag, Report, Share, TextBox, Time, Vote, Who, nowSeconds} from '../parts';
import type {Answer, Post, Thread} from '../posts';
import {KINDS, LIMITS, TOPICS, hasContact, placeHref, plural, postHref, showDay} from '../rules';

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

export function ThreadView({first, near, now: atRequest}: {first: Thread; near: Post[]; now: number}) {
  const {me} = useMe();
  const [{post, answers}, setThread] = useState(first);
  const [now, setNow] = useState(atRequest);
  const [at, setAt] = useState(''); // the answer that someone replies to or changes: 'reply:a…', 'edit:a…', 'edit:p…'
  const [gone, setGone] = useState(false);
  const [title, setTitle] = useState(post.title);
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
  const children = (parent: string) => answers.filter(item => item.parent === parent);
  // A deleted answer stays as a line while others stand below it.
  const alive = (item: Answer): boolean => item.status === 'ok' || (item.status === 'held' && Boolean(item.text)) || children(item.id).some(alive);

  const show = (item: Answer, depth: number) => {
    const below = children(item.id).filter(alive);
    const readable = item.status === 'ok' || Boolean(item.text);
    return (
      <li key={item.id} id={item.id}>
        <article className="an" data-lit={(item.official && readable) || undefined}>
          {readable ? (
            <>
              <p className="an-top"><Who post={{...item, place: post.place}} /><Time at={item.created} now={now} edited={item.edited} />{item.status === 'held' && <span className="po-held">Reported, waits for a check</span>}</p>
              {at === `edit:${item.id}` ? <Write label="Your answer" button="Save" start={item.text} autoFocus onSend={change(item.id)} onCancel={() => setAt('')} /> : <Body text={item.text} />}
              <div className="po-tools">
                <Vote id={item.id} score={item.score} voted={item.voted} mine={item.mine} wide />
                {post.status === 'ok' && <button type="button" className="po-tool" onClick={() => (me ? setAt(`reply:${item.id}`) : askToSignIn('Sign in to reply'))}><Reply size={16} /> Reply</button>}
                {item.mine && <button type="button" className="po-tool" onClick={() => setAt(`edit:${item.id}`)}><Pencil size={15} /> Change</button>}
                {(item.mine || me?.admin) && <Delete onDelete={remove(item.id)} />}
                {!item.mine && <Report id={item.id} />}
              </div>
              {at === `reply:${item.id}` && <Write label="Your reply" button="Reply" lit={office?.name} autoFocus onSend={answer(item.id)} onCancel={() => setAt('')} />}
            </>
          ) : <p className="an-gone">This answer was deleted.</p>}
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
  return (
    <>
      <SoftLink className="quiet cx-back" href="/community"><ArrowLeft size={16} /> Community</SoftLink>
      <div className="co-grid">
        <div>
          <article className="th" data-lit={lit || undefined}>
            <p className="po-top">
              {lit ? <Light name={post.place!.name} job={post.job} /> : post.place && <PlaceTag place={post.place} />}
              {post.kind !== 'question' && <span className="po-kind">{KINDS[post.kind]}</span>}
              {post.topic && <span>{TOPICS[post.topic]}</span>}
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
              <>
                <p className="po-end">{!lit && <Who post={post} />}<Time at={post.created} now={now} edited={post.edited} />{post.status === 'held' && <span className="po-held">Reported, waits for a check</span>}</p>
                <div className="po-tools">
                  <Vote id={post.id} score={post.score} voted={post.voted} mine={post.mine} wide />
                  <Share title={post.title} />
                  {post.mine && post.status !== 'gone' && <button type="button" className="po-tool" onClick={() => setAt(`edit:${post.id}`)}><Pencil size={15} /> Change</button>}
                  {(post.mine || me?.admin) && <Delete onDelete={remove(post.id)} />}
                  {!post.mine && <Report id={post.id} />}
                </div>
              </>
            )}
          </article>

          <section className="th-answers" aria-labelledby="answers-title">
            <h2 id="answers-title">{post.answers ? plural(post.answers, 'answer') : post.kind === 'question' ? 'No answer yet' : 'Nobody has said anything yet'}</h2>
            {post.status === 'ok' && <Write label={post.kind === 'question' ? 'Do you know the answer?' : 'What do you think?'} button="Answer" lit={office?.name} onSend={answer()} />}
            {top.length > 0 && <ol className="th-list">{top.map(item => show(item, 0))}</ol>}
          </section>
        </div>
        <aside>
          {near.length > 0 && (
            <section className="co-rules">
              <h2>{post.place ? `More about ${post.place.name}` : 'More like this'}</h2>
              <ul className="co-near">{near.map(item => <li key={item.id}><SoftLink href={postHref(item.id)}>{item.title}</SoftLink>{item.answers > 0 && <span>{plural(item.answers, 'answer')}</span>}</li>)}</ul>
            </section>
          )}
          {post.place && (
            <section className="co-rules">
              <h2>Prices, deadlines and your chances</h2>
              <p>What we know about {post.place.name} is on its page.</p>
              <SoftLink className="more" href={placeHref(post.place.key)}>Open its page <ArrowRight size={18} /></SoftLink>
            </section>
          )}
        </aside>
      </div>
    </>
  );
}
