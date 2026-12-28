'use client';
import {useEffect, useRef, useState} from 'react';
import {Clock, Search, X} from 'lucide-react';
import {BRAND} from '../../brand';
import {SoftLink} from '../../soft-link';
import {cleanSearch, hrefOf, type Route} from '../address';
import {communityHref, firstPlace, shortOf} from '../first';
import {askHref} from '../ideas';
import {LIMITS} from '../rules';
import {Empty, Feed, SortMenu} from './feed';
import {BackButton, Bar} from './frame';
import {PlaceLine, keepSearch, recentSearches, usePlaces} from './search-box';
import {useRooms} from './store';
import {useTitle, useWay} from './way';

// What was found: universities first, then posts. On a phone this screen is also where one types.
export function SearchScreen({href, route}: {href: string; route: Extract<Route, {at: 'search'}>}) {
  const {go} = useWay();
  const {q, place, sort} = route;
  const [text, setText] = useState(q);
  const [recent, setRecent] = useState<string[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const rooms = useRooms();
  const typed = cleanSearch(text);
  const {places, waiting} = usePlaces(text, 6);
  const room = place && (rooms.find(item => item.key === place)?.short ?? (firstPlace(place) ? shortOf(firstPlace(place)!) : 'this community'));
  useTitle(q ? `“${q}” · ${BRAND.name}` : `Search · ${BRAND.name}`);
  useEffect(() => {
    setRecent(recentSearches());
    if (!q && window.matchMedia('(max-width: 760px)').matches) input.current?.focus();
  }, [q]);
  const find = (words: string, where = place) => {
    if (words) keepSearch(words);
    go(hrefOf({at: 'search', q: words, place: where, sort}), {replace: true});
  };
  // Posts follow what is typed, after a short pause.
  useEffect(() => {
    if (typed === q || typed.length === 1) return;
    const timer = setTimeout(() => go(hrefOf({at: 'search', q: typed, place, sort}), {replace: true}), 500);
    return () => clearTimeout(timer);
  }, [typed, q, place, sort, go]);
  return (
    <div className="sc sc-search">
      <Bar left={<BackButton to="/community" />}>
        <form
          className="bar-find"
          onSubmit={event => {
            event.preventDefault();
            input.current?.blur();
            find(typed);
          }}
        >
          <Search size={18} />
          <input ref={input} type="search" enterKeyHint="search" value={text} onChange={event => setText(event.target.value)} placeholder={room ? `Search in ${room}` : 'A university or a post'} aria-label={room ? `Search in ${room}` : 'Find a university or a post'} maxLength={LIMITS.search} />
          {text && <button type="button" className="ic" aria-label="Clear" onClick={() => { setText(''); input.current?.focus(); }}><X size={18} /></button>}
        </form>
      </Bar>
      <div className="sc-main">
        <h1 className={q ? 'only-wide se-title' : 'sr-only'}>{q ? `“${q}”` : 'Search'}</h1>
        {room && <p className="se-in">Only in {room}. <button type="button" className="inline-link" onClick={() => find(typed, '')}>Search everywhere</button></p>}
        {typed.length < 2 ? recent.length > 0 && (
          <section className="se-recent"><h2>You looked for</h2><ul>{recent.map(item => <li key={item}><button type="button" onClick={() => { setText(item); find(item); }}><Clock size={18} />{item}</button></li>)}</ul><button type="button" className="inline-link" onClick={() => { keepSearch(null); setRecent([]); }}>Forget these</button></section>
        ) : !place && (places.length > 0 || waiting) && (
          <section className="se-places"><h2>Universities</h2>{places.length ? <ul>{places.map(item => <li key={item.key}><SoftLink href={communityHref(item.key)}><PlaceLine place={item} /></SoftLink></li>)}</ul> : <div className="cx-skeleton se-wait" />}</section>
        )}
        {q && (
          <section>
            <div className="se-head"><h2>Posts</h2><SortMenu sort={sort} onSort={next => void go(hrefOf({at: 'search', q, place, sort: next}), {replace: true})} /></div>
            <Feed href={href} pull={false} empty={<Empty title={`Nobody has written about “${q}”`} more={['Ask it now', askHref(q, '', place)]}><p>Then it is a good question.</p></Empty>} />
          </section>
        )}
      </div>
    </div>
  );
}
