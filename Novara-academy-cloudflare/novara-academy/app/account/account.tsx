'use client';
import {useEffect, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {act, askToSignIn, forgetMe, refresh, signOut, useMe} from '../community/me';
import {Notes} from '../community/notes';
import {Light, PostRow, nowSeconds} from '../community/parts';
import type {Feed} from '../community/posts';
import {personHref} from '../community/rules';
import {loadJson} from '../load-json';
import {SoftLink} from '../soft-link';

const TROUBLE = 'This did not load.';

function Posts() {
  const [feed, setFeed] = useState<Feed | null>(null);
  const [page, setPage] = useState(0);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    loadJson<Feed>(`/api/community?own=1&page=${page}`, controller.signal, TROUBLE)
      .then(body => setFeed(now => ({posts: [...(page ? now?.posts ?? [] : []), ...body.posts], more: body.more})))
      .catch(problem => controller.signal.aborted || setError((problem as Error).message));
    return () => controller.abort();
  }, [page]);
  return (
    <section id="posts" aria-labelledby="posts-title">
      <h2 id="posts-title">My posts</h2>
      {error ? <p className="form-error" role="alert">{error}</p> : !feed ? <div className="cx-skeleton ac-wait" /> : !feed.posts.length ? (
        <p>You have not asked anything yet. <SoftLink href="/community/ask">Ask your first question</SoftLink></p>
      ) : (
        <>
          {feed.posts.map(post => <PostRow key={post.id} post={post} now={nowSeconds()} />)}
          {feed.more && <button type="button" className="secondary co-more" onClick={() => setPage(page + 1)}>Show more</button>}
        </>
      )}
    </section>
  );
}

function Name({name}: {name: string}) {
  const [value, setValue] = useState(name);
  const [state, setState] = useState('');
  const [error, setError] = useState('');
  return (
    <form
      id="name"
      className="ac-name"
      onSubmit={event => {
        event.preventDefault();
        setError('');
        setState('');
        act('rename', {name: value}).then(refresh).then(() => setState('Saved')).catch((problem: Error) => setError(problem.message));
      }}
    >
      <label className="co-field"><span>Your name here <em>Everyone sees it next to what you write</em></span><input value={value} onChange={event => setValue(event.target.value)} maxLength={24} autoComplete="nickname" /></label>
      <button type="submit" className="secondary" disabled={value.trim() === name || value.trim().length < 2}>Save the name</button>
      {state && value.trim() === name && <span role="status">{state}</span>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </form>
  );
}

// For people who came with a personal link and have no Google account here.
function Key() {
  const [key, setKey] = useState('');
  const [error, setError] = useState('');
  return (
    <div className="ac-leave">
      <h3>Your key</h3>
      {key ? <><p className="ac-key">{key}</p><p>Keep it. We cannot show it to you again, and the old one does not work any more.</p></> : (
        <>
          <p>With it you sign in on another device. If you lost it, make a new one while you are still signed in here.</p>
          <button type="button" className="secondary" onClick={() => act<{key: string}>('new-key').then(answer => setKey(answer.key)).catch((problem: Error) => setError(problem.message))}>Make a new key</button>
        </>
      )}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

function Leave() {
  const [sure, setSure] = useState(false);
  const [error, setError] = useState('');
  return (
    <div className="ac-leave">
      <h3>Delete the account</h3>
      <p>Your name, your posts and answers, your votes and the copy of My list go for good. What others answered you stays, without your question. My list on this device stays too.</p>
      {sure ? (
        <p>
          <button type="button" className="primary" onClick={() => act('leave').then(forgetMe).catch((problem: Error) => setError(problem.message))}>Yes, delete everything</button>{' '}
          <button type="button" className="quiet" onClick={() => setSure(false)}>Keep my account</button>
        </p>
      ) : <button type="button" className="secondary" onClick={() => setSure(true)}>Delete my account</button>}
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

export function Account() {
  const {me, loaded} = useMe();
  useEffect(() => {
    // The parts below load after the page, so the browser cannot find the part in the address by itself.
    if (me && window.location.hash) setTimeout(() => document.querySelector(window.location.hash)?.scrollIntoView({block: 'start'}), 400);
  }, [me]);
  if (!loaded) return <div className="cx-skeleton ac-wait" aria-busy="true" />;
  if (!me) {
    return (
      <div className="co-none co-lost">
        <h1>You are not signed in</h1>
        <p>With an account you can ask, answer and vote, and My list is the same on every device.</p>
        <button type="button" className="primary" onClick={() => askToSignIn()}>Sign in</button>
      </div>
    );
  }
  return (
    <>
      <section className="cx-heading"><h1>{me.name}</h1><p><SoftLink className="inline-link" href={personHref(me.name)}>See your page as others do</SoftLink></p></section>
      <div className="ac">
        {me.offices.length > 0 && (
          <section aria-labelledby="offices-title">
            <h2 id="offices-title">You speak for</h2>
            {me.offices.map(office => <SoftLink key={office.place} className="ac-office" href={`/manage/${office.place}`}><Light name={office.name} job={office.job} /><ArrowRight size={18} /></SoftLink>)}
          </section>
        )}
        {me.claims.length > 0 && (
          <section aria-labelledby="claims-title">
            <h2 id="claims-title">Your requests</h2>
            {me.claims.map(claim => <p key={claim.id}>{claim.status === 'no' ? `We could not confirm that you work at ${claim.name}. You can ask again with your work email.` : `${claim.name}: we are checking your request.`} <SoftLink href={`/for-universities?place=${claim.place}`}>{claim.status === 'no' ? 'Ask again' : 'See what is missing'}</SoftLink></p>)}
          </section>
        )}
        <section aria-labelledby="notes-title">
          <h2 id="notes-title">For you</h2>
          <Notes />
        </section>
        <Posts />
        <section aria-labelledby="account-title">
          <h2 id="account-title">Name and account</h2>
          <Name key={me.name} name={me.name} />
          <p><button type="button" className="secondary" onClick={() => void signOut()}>Sign out on this device</button></p>
          {me.keyed && <Key />}
          <Leave />
        </section>
      </div>
    </>
  );
}
