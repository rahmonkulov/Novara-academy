'use client';
import {useEffect, useRef, useState} from 'react';
import {ArrowRight, MessageCircleQuestion, Search} from 'lucide-react';
import {useAddress, useTypedSearch} from '../explorer-shell';
import {loadJson} from '../load-json';
import {FilterSelect, savedPages, useSaved} from '../site-chrome';
import {SoftLink} from '../soft-link';
import {cleanSearch, feedSearch, parseFeed, type FeedState} from './feed-query';
import {shortOf} from './first';
import {IDEAS, IDEAS_HERE, askHref} from './ideas';
import {useMe} from './me';
import {Light, PostRow, Time, nowSeconds} from './parts';
import type {Community} from './places';
import type {Feed, Post} from './posts';
import {LIMITS, SORTS, TABS, TOPICS, postHref, type Sort, type Tab, type Topic} from './rules';

// A list of posts with everything that sorts it: all of them on /community, those of one university on /c/hku.

export type Room = Pick<Community, 'key' | 'short' | 'open'>;

const TOPIC_OPTIONS = Object.entries(TOPICS).map(([value, label]) => ({value, label}));
const TROUBLE = 'The posts did not load.';
function requestOf(query: FeedState, page: number, signedIn: boolean, room?: Room): string {
  const params = new URLSearchParams(feedSearch(query));
  if (room) params.set('place', room.key);
  if (query.tab === 'mine' && !signedIn) params.set('places', savedPages().join(','));
  if (page) params.set('page', String(page));
  return `/api/community?${params}`;
}

// The way into writing. It stands above every list.
export function Ask({room}: {room?: Room}) {
  return (
    <SoftLink className="co-ask" href={`/community/ask${room ? `?place=${room.key}` : ''}`}>
      <MessageCircleQuestion size={22} strokeWidth={1.7} />
      <span>{room ? `Ask ${room.open ? `${room.short} and its students` : `about ${room.short}`}` : 'What do you want to know?'}</span>
      <b>Post</b>
    </SoftLink>
  );
}

function Ideas({room}: {room?: Room}) {
  return <ul className="co-ideas">{(room ? IDEAS_HERE : IDEAS).map(([title, topic]) => <li key={title}><SoftLink href={askHref(title, topic, room?.key)}>{title}</SoftLink></li>)}</ul>;
}

function Nothing({query, listed, room}: {query: FeedState; listed: number; room?: Room}) {
  if (query.q) {
    return (
      <div className="co-none">
        <h2>Nobody has written about “{query.q}”</h2>
        <p>Then it is a good question.</p>
        <SoftLink className="more" href={askHref(query.q, query.topic, room?.key)}>Ask it now <ArrowRight size={18} /></SoftLink>
      </div>
    );
  }
  if (query.tab === 'mine') {
    return (
      <div className="co-none">
        <h2>{listed ? 'Nothing new in your communities' : 'You have not joined a community yet'}</h2>
        <p>{listed ? 'When someone writes there, or the university posts news, you see it here.' : 'Join the universities you think about. Everything people ask there, and everything the universities say, comes to this page.'}</p>
        <SoftLink className="more" href="/c">{listed ? 'Find more communities' : 'Choose your communities'} <ArrowRight size={18} /></SoftLink>
      </div>
    );
  }
  if (query.tab === 'news') {
    return (
      <div className="co-none">
        <h2>{room ? `${room.short} has not posted yet` : 'No university has posted yet'}</h2>
        <p>News, moved deadlines and changed fees come here straight from the {room ? 'university' : 'universities'}. Do you work {room ? 'there' : 'at one'}?</p>
        <SoftLink className="more" href={`/for-universities${room ? `?place=${room.key}` : ''}`}>Turn on its light <ArrowRight size={18} /></SoftLink>
      </div>
    );
  }
  if (query.tab === 'open') return <div className="co-none"><h2>Every question has an answer</h2><p>Come back later, or ask one yourself.</p></div>;
  return (
    <div className="co-none">
      <h2>{query.topic ? 'Nobody has asked about this yet' : room ? `Be the first to ask about ${room.short}` : 'Nobody has asked anything yet'}</h2>
      <p>Someone who was in your place a year ago knows the answer. For example:</p>
      <Ideas room={room} />
    </div>
  );
}

export function PostFeed({path, room, first, now: atRequest}: {path: string; room?: Room; first: Feed | null; now: number}) {
  const [query, setQuery] = useAddress<FeedState>(path, parseFeed, feedSearch);
  const [typed, setTyped] = useTypedSearch(query.q, cleanSearch, q => setQuery({...query, q}, 'replace'));
  const {me, loaded} = useMe();
  const {saved} = useSaved();
  const [now, setNow] = useState(atRequest);
  const [feed, setFeed] = useState<Feed | null>(first);
  const [page, setPage] = useState(0);
  const [state, setState] = useState<'' | 'loading' | 'more'>('');
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const signedIn = Boolean(me);
  const listed = saved.colleges.length + saved.universities.length;
  const address = `${feedSearch(query)}|${query.tab === 'mine' ? `${signedIn}${listed}` : ''}`;
  const drawn = useRef(first ? address : ''); // what the server already drew

  useEffect(() => {
    if (drawn.current === address && !attempt) return;
    if (query.tab === 'mine' && !loaded) return; // first find out whose list
    const controller = new AbortController();
    setState('loading');
    setError('');
    loadJson<Feed>(requestOf(query, 0, signedIn, room), controller.signal, TROUBLE)
      .then(body => {
        drawn.current = address;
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
      const next = await loadJson<Feed>(requestOf(query, page + 1, signedIn, room), new AbortController().signal, TROUBLE);
      const known = new Set(feed?.posts.map(post => post.id)); // new posts move the pages while someone reads
      setFeed({posts: [...(feed?.posts ?? []), ...next.posts.filter(post => !known.has(post.id))], more: next.more});
      setPage(page + 1);
    } catch (problem) {
      setError((problem as Error).message);
    }
    setState('');
  };
  const tabs = (Object.entries(TABS) as [Tab, string][]).filter(([tab]) => !room || tab !== 'mine');

  return (
    <section aria-label="Posts">
      <nav className="cx-chips cm-tabs" data-phone={!room || undefined} aria-label="Which posts">
        {tabs.map(([tab, label]) => (
          <SoftLink
            key={tab}
            href={`${path}${tab === 'all' ? '' : `?tab=${tab}`}`}
            className={`cx-chip${query.tab === tab ? ' cx-chip-active' : ''}`}
            aria-current={query.tab === tab ? 'page' : undefined}
            onChoose={() => {
              setQuery(parseFeed(new URLSearchParams({tab})));
              return true;
            }}
          >
            {tab === 'news' && <i className="lamp" aria-hidden="true" />}{tab === 'news' && room ? `From ${room.short}` : label}
          </SoftLink>
        ))}
      </nav>
      <div className="cm-bar">
        <div className="dl-only" role="group" aria-label="In which order">
          {(Object.entries(SORTS) as [Sort, string][]).map(([sort, label]) => <button key={sort} type="button" aria-pressed={query.sort === sort} onClick={() => setQuery({...query, sort})}>{label}</button>)}
        </div>
        <label className="cm-find"><Search size={17} /><input type="search" value={typed} onChange={event => setTyped(event.target.value)} placeholder="Search" aria-label={room ? `Search in ${room.short}` : 'Search all posts'} maxLength={LIMITS.search} /></label>
        <FilterSelect label="Topic" value={query.topic} onChange={topic => setQuery({...query, topic: topic as Topic | ''})} options={TOPIC_OPTIONS} anyLabel="All topics" compact />
      </div>
      <div aria-busy={state === 'loading' || undefined}>
        {error ? (
          <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
        ) : !feed ? (
          <div className="co-wait" aria-hidden="true">{[0, 1, 2].map(i => <div className="cx-skeleton" key={i} />)}</div>
        ) : feed.posts.length ? (
          <div className={state === 'loading' ? 'cx-dim' : undefined}>
            {feed.posts.map(post => <PostRow key={post.id} post={post} now={now} withPlace={!room} />)}
            {feed.more && <button type="button" className="secondary co-more" disabled={state !== ''} onClick={more}>{state === 'more' ? 'Loading…' : 'Show more'}</button>}
          </div>
        ) : <Nothing query={query} listed={listed} room={room} />}
      </div>
    </section>
  );
}

// On the right of all posts: what universities wrote last, and how many of the first ones are here.
export function Lights({news, on, of, now}: {news: Post[]; on: number; of: number; now: number}) {
  return (
    <section className="co-news" aria-labelledby="co-news-title">
      <h2 id="co-news-title">{news.length ? 'The lights that are on' : 'Which light goes on first?'}</h2>
      {news.length ? (
        <ul>
          {news.map(post => (
            <li key={post.id}>
              <Light name={post.place ? shortOf(post.place) : ''} />
              <SoftLink href={postHref(post.id)}>{post.title}</SoftLink>
              <Time at={post.created} now={now} />
            </li>
          ))}
        </ul>
      ) : <p>A light goes on when a university joins and answers here itself. {on ? `${on} of the first ${of} ${on === 1 ? 'is' : 'are'} on.` : 'Hong Kong and China come first.'}</p>}
      <SoftLink className="more" href="/c">See all lights <ArrowRight size={18} /></SoftLink>
    </section>
  );
}
