'use client';
import {useCallback, useEffect, useState, type FormEvent} from 'react';
import {ArrowRight, Check, Copy} from 'lucide-react';
import {communityHref} from '../../community/first';
import {PostCard} from '../../community/hub/card';
import {act, askToSignIn, useMe} from '../../community/me';
import {Light, TextBox, Time, nowSeconds} from '../../community/parts';
import type {OfficeView} from '../../community/places';
import type {Post} from '../../community/posts';
import {INVITE_DAYS, KINDS, LIMITS, OFFICIAL_KINDS, placeHref, plural, postHref, type Kind} from '../../community/rules';
import {loadJson} from '../../load-json';
import {SiteIcon} from '../../site-icon';
import {SoftLink} from '../../soft-link';

// Where a university works: it posts news, answers questions and writes what stands at the top of its page.

const EXAMPLES: Record<string, [title: string, text: string]> = {
  news: ['A new programme in Data Science starts in September', 'Who it is for, what it costs, how to apply'],
  deadline: ['Applications for scholarships close', 'What has to be in by then, and who can apply'],
  change: ['The application fee changes on March 1', 'What it was before, what it is now, whom it concerns'],
};

function Announce({place, name, onPosted}: {place: string; name: string; onPosted: () => void}) {
  const [kind, setKind] = useState<Kind>('news');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [posted, setPosted] = useState('');
  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    setPosted('');
    try {
      const {id} = await act<{id: string}>('post', {kind, place, title, text, link, day});
      setTitle('');
      setText('');
      setLink('');
      setDay('');
      setPosted(id);
      onPosted();
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  };
  return (
    <form className="co-form" onSubmit={send}>
      <div className="dl-only" role="group" aria-label="What is it?">
        {OFFICIAL_KINDS.map(item => <button key={item} type="button" aria-pressed={kind === item} onClick={() => setKind(item)}>{KINDS[item]}</button>)}
      </div>
      <label className="co-field"><span>Title</span><input value={title} onChange={event => setTitle(event.target.value)} maxLength={LIMITS.title} placeholder={EXAMPLES[kind][0]} /></label>
      {kind === 'deadline' && <label className="co-field co-day"><span>Last day</span><input type="date" value={day} onChange={event => setDay(event.target.value)} required /></label>}
      <div className="co-field"><span>Text</span><TextBox value={text} onChange={setText} label="Text" placeholder={EXAMPLES[kind][1]} most={LIMITS.post} rows={4} /></div>
      <label className="co-field"><span>Link <em>If there is more to read on your site</em></span><input type="url" inputMode="url" value={link} onChange={event => setLink(event.target.value)} placeholder="https://" maxLength={500} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {posted && <p className="of-done" role="status">It is online. <SoftLink href={postHref(posted)}>See your post</SoftLink></p>}
      <button type="submit" className="primary" disabled={busy || title.trim().length < LIMITS.titleMin || text.trim().length < LIMITS.answerMin}>{busy ? 'Posting…' : `Post as ${name}`}</button>
    </form>
  );
}

function Waiting({post, name, onAnswered}: {post: Post; name: string; onAnswered: () => void}) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  return (
    <li>
      <p className="of-ask"><span>{post.author || 'Someone who left'}</span><Time at={post.created} now={nowSeconds()} />{post.answers > 0 && <span>{plural(post.answers, 'answer')} from students</span>}</p>
      <h3><SoftLink href={postHref(post.id)}>{post.title}</SoftLink></h3>
      {post.text && <p className="of-text">{post.text}</p>}
      <form
        className="of-answer"
        onSubmit={event => {
          event.preventDefault();
          setBusy(true);
          setError('');
          act('answer', {post: post.id, text, official: true}).then(onAnswered).catch((problem: Error) => {
            setError(problem.message);
            setBusy(false);
          });
        }}
      >
        <TextBox value={text} onChange={setText} label={`Answer “${post.title}”`} placeholder={`Answer as ${name}`} most={LIMITS.answer} rows={2} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <div><button type="submit" className="primary" disabled={busy || text.trim().length < LIMITS.answerMin}>{busy ? 'Sending…' : 'Answer'}</button></div>
      </form>
    </li>
  );
}

function OwnPage({place, start}: {place: string; start: Pick<OfficeView, 'about' | 'apply' | 'contact'>}) {
  const [form, setForm] = useState(start);
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const [error, setError] = useState('');
  const change = (patch: Partial<typeof form>) => {
    setForm({...form, ...patch});
    setState('');
  };
  return (
    <form
      className="co-form"
      onSubmit={event => {
        event.preventDefault();
        setState('saving');
        setError('');
        act('page', {place, ...form}).then(() => setState('saved')).catch((problem: Error) => {
          setError(problem.message);
          setState('');
        });
      }}
    >
      <div className="co-field"><span>What should every student know about you?</span><TextBox value={form.about} onChange={about => change({about})} label="What should every student know about you?" most={LIMITS.about} rows={4} /></div>
      <label className="co-field"><span>Where they apply</span><input type="url" inputMode="url" value={form.apply} onChange={event => change({apply: event.target.value})} placeholder="https://" maxLength={500} /></label>
      <label className="co-field"><span>Email for students <em>Everyone sees it. Leave it empty if you do not want that</em></span><input type="email" value={form.contact} onChange={event => change({contact: event.target.value})} maxLength={LIMITS.email} /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      {state === 'saved' && <p className="of-done" role="status">Saved. <SoftLink href={placeHref(place)}>See your page</SoftLink></p>}
      <button type="submit" className="primary" disabled={state === 'saving'}>{state === 'saving' ? 'Saving…' : 'Save'}</button>
    </form>
  );
}

function Colleague({place}: {place: string}) {
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const make = () => {
    setBusy(true);
    setError('');
    act<{path: string}>('invite', {place})
      .then(({path}) => setLink(window.location.origin + path))
      .catch((problem: Error) => setError(problem.message))
      .finally(() => setBusy(false));
  };
  return (
    <>
      {link && (
        <p className="of-link">
          <input readOnly value={link} aria-label="Link for a colleague" onFocus={event => event.target.select()} />
          <button type="button" className="primary" onClick={() => void navigator.clipboard.writeText(link).then(() => setCopied(true), () => {})}>{copied ? <Check size={17} /> : <Copy size={17} />} {copied ? 'Copied' : 'Copy'}</button>
        </p>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
      {!link && <button type="button" className="secondary" disabled={busy} onClick={make}>{busy ? 'One moment…' : 'Make a link for a colleague'}</button>}
    </>
  );
}

export function Office({place}: {place: string}) {
  const {me, loaded} = useMe();
  const [view, setView] = useState<OfficeView | null>(null);
  const [error, setError] = useState('');
  const signedIn = Boolean(me);
  const load = useCallback(() => {
    loadJson<OfficeView>(`/api/community?office=${place}`, new AbortController().signal, 'This page did not load.').then(setView).catch((problem: Error) => setError(problem.message));
  }, [place]);
  useEffect(() => {
    if (signedIn) load();
  }, [signedIn, load]);

  if (!loaded || (signedIn && !view && !error)) return <div className="cx-skeleton ac-wait" aria-busy="true" />;
  if (!view) {
    return (
      <div className="co-none co-lost">
        <h1>{signedIn ? 'This page is not open for you' : 'Sign in to open this page'}</h1>
        <p>{signedIn ? error : 'It is for people who work at this university.'}</p>
        {signedIn ? <SoftLink className="more" href={`/for-universities?place=${place}`}>Ask for the page <ArrowRight size={18} /></SoftLink> : <button type="button" className="primary" onClick={() => askToSignIn()}>Sign in</button>}
      </div>
    );
  }
  const {name} = view.place;
  const speaks = me?.offices.some(office => office.place === view.place.key);
  return (
    <div className="of">
      <section className="of-head">
        <div className="cx-name"><SiteIcon website={view.place.website} text={view.place.sign} /><h1>{name}</h1></div>
        <p>{speaks ? <Light name="Your light is on" /> : 'You see this page because you run the site.'} <SoftLink href={communityHref(view.place.key)}>Your community</SoftLink> <SoftLink href={placeHref(view.place.key)}>Your page</SoftLink></p>
        <dl>
          <div><dt>{view.saved === 1 ? 'member' : 'members'} in your community</dt><dd>{view.saved.toLocaleString('en-US')}</dd></div>
          <div><dt>{view.questions === 1 ? 'question' : 'questions'} about you</dt><dd>{view.questions.toLocaleString('en-US')}</dd></div>
          <div><dt>answered by you</dt><dd>{view.answered.toLocaleString('en-US')}</dd></div>
          <div><dt>{view.news === 1 ? 'post' : 'posts'} from you</dt><dd>{view.news.toLocaleString('en-US')}</dd></div>
        </dl>
      </section>

      {speaks && (
        <section aria-labelledby="announce-title">
          <div><h2 id="announce-title">Tell students something new</h2><p>It goes to every member of your community, to the news of all universities and to your page.</p></div>
          <Announce place={view.place.key} name={name} onPosted={load} />
        </section>
      )}
      <section aria-labelledby="waiting-title">
        <div><h2 id="waiting-title">{view.waiting.length ? `${plural(view.waiting.length, 'question')} for you` : 'No question is waiting'}</h2><p>{view.waiting.length ? 'Your answer stands first, with your light.' : 'New questions about you come here. You do not have to look for them.'}</p></div>
        {speaks && view.waiting.length > 0 && <ul className="of-waiting">{view.waiting.map(post => <Waiting key={post.id} post={post} name={name} onAnswered={load} />)}</ul>}
      </section>
      {speaks && (
        <section aria-labelledby="page-title">
          <div><h2 id="page-title">Your words at the top of your page</h2><p>The numbers on your page come from official sources. If one is wrong, <SoftLink href="/contact">write to us</SoftLink> with a link that shows the right one.</p></div>
          <OwnPage place={view.place.key} start={{about: view.about, apply: view.apply, contact: view.contact}} />
        </section>
      )}
      <section aria-labelledby="own-title">
        <div><h2 id="own-title">What you posted</h2><p>Open a post to change or delete it, or to pin it to the top of your community.</p></div>
        <div>{view.own.length ? view.own.map(post => <PostCard key={post.id} post={post} now={nowSeconds()} />) : <p>Nothing yet.</p>}</div>
      </section>
      <section aria-labelledby="people-title">
        <div><h2 id="people-title">Who speaks for you</h2><p>A link for a colleague works once, for {INVITE_DAYS} days. Whoever opens it speaks for you, so send it only to someone who works with you.</p></div>
        <div>
          <ul className="of-people">{view.people.map(person => <li key={person.name}><strong>{person.name}</strong> {person.job}</li>)}</ul>
          {speaks && <Colleague place={view.place.key} />}
        </div>
      </section>
    </div>
  );
}
