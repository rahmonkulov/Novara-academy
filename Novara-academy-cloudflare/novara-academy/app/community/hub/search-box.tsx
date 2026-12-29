'use client';
import {useEffect, useId, useRef, useState} from 'react';
import {Clock, Search, X} from 'lucide-react';
import {cleanSearch, hrefOf} from '../address';
import {communityHref, shortOf} from '../first';
import type {Place} from '../places';
import {LIMITS} from '../rules';
import {PlaceIcon} from './card';
import {findPlaces, nearPlaces} from './find-place';
import {useRooms} from './store';
import {goTo, useWay} from './way';

// One box for everything: universities while someone types, and all posts with Enter.

const RECENT = 'novara-searches';
export function recentSearches(): string[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter(item => typeof item === 'string').slice(0, 6) : [];
  } catch {
    return [];
  }
}
export function keepSearch(q: string | null) {
  try {
    if (q === null) localStorage.removeItem(RECENT);
    else localStorage.setItem(RECENT, JSON.stringify([q, ...recentSearches().filter(item => item !== q)].slice(0, 6)));
  } catch {
    // Without storage nothing is suggested.
  }
}

// Universities for what is typed: those in the list at once, all others a moment later.
export function usePlaces(typed: string, most = 5): {places: Place[]; waiting: boolean} {
  const rooms = useRooms();
  const q = cleanSearch(typed);
  const [found, setFound] = useState<{q: string; list: Place[]}>({q: '', list: []});
  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => void findPlaces(q, controller.signal).then(list => controller.signal.aborted || setFound({q, list})), 300);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);
  const near: Place[] = nearPlaces(q, rooms, most);
  const known = new Set(near.map(place => place.key));
  return {places: [...near, ...(found.q === q ? found.list.filter(place => !known.has(place.key)) : [])].slice(0, most), waiting: q.length >= 2 && found.q !== q};
}

export function PlaceLine({place}: {place: Place}) {
  const short = shortOf(place);
  return <><PlaceIcon place={place} /><span><strong>{short}</strong><small>{short === place.name ? place.country : place.name}</small></span></>;
}

export function SearchBox() {
  const {route} = useWay();
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const [recent, setRecent] = useState<string[]>([]);
  const q = cleanSearch(text);
  const {places} = usePlaces(open ? text : '', 5);
  const here = route.at === 'room' ? route.key : '';

  useEffect(() => setText(route.at === 'search' ? route.q : ''), [route]);
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== '/' || event.ctrlKey || event.metaKey || (event.target as HTMLElement).closest('input,textarea,select,[contenteditable]')) return;
      event.preventDefault();
      input.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const leave = () => {
    setOpen(false);
    setAt(-1);
    input.current?.blur();
  };
  const find = (words: string, place = '') => {
    if (!words) return;
    keepSearch(words);
    leave();
    goTo(hrefOf({at: 'search', q: words, place, sort: 'hot'}));
  };
  type Row = {key: string; go: () => void; line: React.ReactNode};
  const rows: Row[] = q.length > 1 ? [
    ...places.map(place => ({key: place.key, go: () => { leave(); goTo(communityHref(place.key)); }, line: <PlaceLine place={place} />})),
    ...(here ? [{key: 'here', go: () => find(q, here), line: <><Search size={18} /><span>Posts here with “{q}”</span></>}] : []),
    {key: 'all', go: () => find(q), line: <><Search size={18} /><span>All posts with “{q}”</span></>},
  ] : recent.map(item => ({key: item, go: () => find(item), line: <><Clock size={18} /><span>{item}</span></>}));

  return (
    <div className="sx" ref={box} onBlur={event => !box.current?.contains(event.relatedTarget as Node) && setOpen(false)}>
      <Search size={18} />
      <input
        ref={input}
        type="text"
        value={text}
        placeholder="Find a university or a post"
        aria-label="Find a university or a post"
        role="combobox"
        aria-expanded={open && rows.length > 0}
        aria-controls={`${id}-list`}
        aria-activedescendant={at >= 0 && rows[at] ? `${id}-${at}` : undefined}
        autoComplete="off"
        maxLength={LIMITS.search}
        onChange={event => {
          setText(event.target.value);
          setOpen(true);
          setAt(-1);
        }}
        onFocus={() => {
          setRecent(recentSearches());
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') return leave();
          if (event.key === 'Enter') {
            event.preventDefault();
            return rows[at] ? rows[at].go() : find(q);
          }
          const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
          if (!step || !rows.length) return;
          event.preventDefault();
          setAt((at + step + rows.length) % rows.length);
        }}
      />
      {text ? <button type="button" className="ic" aria-label="Clear" onClick={() => { setText(''); input.current?.focus(); }}><X size={17} /></button> : <kbd>/</kbd>}
      <div id={`${id}-list`} className="sx-list" role="listbox" aria-label="Suggestions" hidden={!open || !rows.length}>
        {rows.map((row, i) => <div key={row.key} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={event => event.preventDefault()} onPointerMove={() => setAt(i)} onClick={row.go}>{row.line}</div>)}
        {q.length < 2 && recent.length > 0 && <button type="button" className="inline-link" onPointerDown={event => event.preventDefault()} onClick={() => { keepSearch(null); setRecent([]); }}>Forget these</button>}
      </div>
    </div>
  );
}
