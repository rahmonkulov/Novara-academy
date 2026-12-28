'use client';
import {useEffect, useRef, useState} from 'react';
import {ArrowRight, MessageCircleQuestion, Star} from 'lucide-react';
import {useAddress} from '../explorer-shell';
import {loadJson} from '../load-json';
import {FilterSelect, savedPages, useSaved} from '../site-chrome';
import {SoftLink} from '../soft-link';
import {feedSearch, parseFeed, type FeedState} from './feed-query';
import {IDEAS, askHref} from './ideas';
import {useMe} from './me';
import {Light, PostRow, Time, nowSeconds} from './parts';
import type {Feed, Post} from './posts';
import {TABS, TOPICS, placeHref, postHref, type Tab, type Topic} from './rules';

const TOPIC_OPTIONS = Object.entries(TOPICS).map(([value, label]) => ({value, label}));
const TROUBLE = 'The posts did not load.';
function requestOf(query: FeedState, page: number, signedIn: boolean): string {
  const params = new URLSearchParams(feedSearch(query));
  if (query.tab === 'mine' && !signedIn) params.set('places', savedPages().join(','));
  if (page) params.set('page', String(page));
  return `/api/community?${params}`;
}

function Nothing({query, listed}: {query: FeedState; listed: number}) {
  if (query.tab === 'mine') {
    return (
      <div className="co-none">
        <h2>{listed ? 'Nothing about your universities yet' : 'Your list is empty'}</h2>
        <p>{listed ? 'When someone asks about a university on My list, or it posts news, you see it here.' : 'Star a university, and everything that people ask and that the university says about itself comes here.'}</p>
        <SoftLink className="more" href="/universities">Find universities <ArrowRight size={18} /></SoftLink>
      </div>
    );
  }
  if (query.tab === 'news') {
    return (
      <div className="co-none">
        <h2>No university has posted yet</h2>
        <p>News, moved deadlines and changed fees come here straight from the universities. Do you work at one?</p>
        <SoftLink className="more" href="/for-universities">Turn on its light <ArrowRight size={18} /></SoftLink>
      </div>
    );
  }
  if (query.tab === 'open') return <div className="co-none"><h2>Every question has an answer</h2><p>Come back later, or ask one yourself.</p></div>;
  return (
    <div className="co-none">
      <h2>Nobody has asked {query.place || query.topic ? 'about this' : 'anything'} yet</h2>
      <p>Be the first. Someone who was in your place a year ago knows the answer. For example:</p>
      <ul className="co-ideas">{IDEAS.map(([title, topic]) => <li key={title}><SoftLink href={askHref(title, topic)}>{title}</SoftLink></li>)}</ul>
    </div>
  );
}

function News({news, now}: {news: Post[]; now: number}) {
  return (
    <section className="co-news" aria-labelledby="co-news-title">
      <h2 id="co-news-title">{news.length ? 'The lights that are on' : 'No light is on yet'}</h2>
      {news.length ? (
        <>
          <ul>
            {news.map(post => (
              <li key={post.id}>
                <Light name={post.place?.name ?? ''} />
                <SoftLink href={postHref(post.id)}>{post.title}</SoftLink>
                <Time at={post.created} now={now} />
              </li>
            ))}
          </ul>
          <p>A light means that the university itself wrote this. We checked who is behind it.</p>
        </>
      ) : <p>When a university answers here itself, its name gets a light. We check every one by hand.</p>}
      <SoftLink className="more" href="/for-universities">Do you work at a university? <ArrowRight size={18} /></SoftLink>
    </section>
  );
}

export function CommunityFeed({first, news, now: atRequest}: {first: Feed | null; news: Post[]; now: number}) {
  const [query, setQuery] = useAddress<FeedState>('/community', parseFeed, feedSearch);
  const {me, loaded} = useMe();
  const {saved} = useSaved();
  const [now, setNow] = useState(atRequest);
  const [feed, setFeed] = useState<Feed | null>(first);
  const [page, setPage] = useState(0);
  const [state, setState] = useState<'' | 'loading' | 'more'>('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const signedIn = Boolean(me);
  const address = `${feedSearch(query)}|${query.tab === 'mine' ? signedIn : ''}`;
  const shown = useRef(first ? address : ''); // what the server already drew

  useEffect(() => {
    if (shown.current === address && !attempt) return;
    if (query.tab === 'mine' && !loaded) return; // first find out whose list
    const controller = new AbortController();
    setState('loading');
    setError('');
    loadJson<Feed>(requestOf(query, 0, signedIn), controller.signal, TROUBLE)
      .then(body => {
        shown.current = address;
        setFeed(body);
        setPage(0);
        setNow(nowSeconds());
        setState('');
      })
      .catch(problem => {
        if (controller.signal.aborted) return;
        setError((problem as Error).message);
        setState('');
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [address, loaded, attempt]);

  const more = async () => {
    setState('more');
    setError('');
    try {
      const next = await loadJson<Feed>(requestOf(query, page + 1, signedIn), new AbortController().signal, TROUBLE);
      const known = new Set(feed?.posts.map(post => post.id)); // new posts move the pages while someone reads
      setFeed({posts: [...(feed?.posts ?? []), ...next.posts.filter(post => !known.has(post.id))], more: next.more});
      setPage(page + 1);
    } catch (problem) {
      setError((problem as Error).message);
    }
    setState('');
  };
  const place = query.place ? feed?.posts.find(post => post.place?.key === query.place)?.place ?? null : null;

  return (
    <>
      <section className="cx-heading co-head">
        <h1>Ask anyone.<br /><em>Even the university.</em></h1>
        <SoftLink className="co-ask" href={query.place ? `/community/ask?place=${query.place}` : '/community/ask'}>
          <MessageCircleQuestion size={22} strokeWidth={1.7} />
          <span>What do you want to know?</span>
          <b>Ask</b>
        </SoftLink>
      </section>
      <div className="co-bar">
        <nav className="cx-chips" aria-label="Which posts">
          {(Object.entries(TABS) as [Tab, string][]).map(([tab, label]) => (
            <SoftLink
              key={tab}
              href={`/community${tab === 'popular' ? '' : `?tab=${tab}`}`}
              scroll={false}
              className={`cx-chip${query.tab === tab ? ' cx-chip-active' : ''}`}
              aria-current={query.tab === tab ? 'page' : undefined}
              onChoose={() => {
                setQuery({...query, tab});
                return true;
              }}
            >
              {tab === 'news' && <i className="lamp" aria-hidden="true" />}{tab === 'mine' && <Star size={14} />}{label}
            </SoftLink>
          ))}
        </nav>
        <FilterSelect label="Topic" value={query.topic} onChange={topic => setQuery({...query, topic: topic as Topic | ''})} options={TOPIC_OPTIONS} anyLabel="All topics" compact />
      </div>
      {query.place && (
        <p className="co-place">
          Only about {place ? <SoftLink href={placeHref(place.key)}>{place.name}</SoftLink> : 'one university'}.{' '}
          <button type="button" className="inline-link" onClick={() => setQuery({...query, place: null})}>Show all</button>
        </p>
      )}

      <div className="co-grid">
        <div aria-busy={state === 'loading' || undefined}>
          {error ? (
            <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
          ) : !feed ? (
            <div className="co-wait" aria-hidden="true">{[0, 1, 2].map(i => <div className="cx-skeleton" key={i} />)}</div>
          ) : feed.posts.length ? (
            <div className={state === 'loading' ? 'cx-dim' : undefined}>
              {feed.posts.map(post => <PostRow key={post.id} post={post} now={now} withPlace={!query.place} />)}
              {feed.more && <button type="button" className="secondary co-more" disabled={state !== ''} onClick={more}>{state === 'more' ? 'Loading…' : 'Show more'}</button>}
            </div>
          ) : <Nothing query={query} listed={saved.colleges.length + saved.universities.length} />}
        </div>
        <aside>
          <News news={news} now={now} />
          <section className="co-rules">
            <h2>How we talk here</h2>
            <p>Say where you know it from. Leave out phone numbers and emails, because everyone can read this. Be as kind as you want others to be. <SoftLink href="/rules">All rules</SoftLink></p>
          </section>
        </aside>
      </div>
    </>
  );
}
