'use client';
import {useEffect, useId, useMemo, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {Globe2, GraduationCap, Search, X} from 'lucide-react';
import {PLACES} from './explorer-lib';
import {loadJson} from './load-json';
import {showQs} from './qs-credit';
import {WORLD_DATA_VERSION, cleanWorldSearch, type WorldUniversity} from './world-lib';

// The search box of the home page. Universities we know well and countries appear while the student types; the
// rest of the world is asked after a pause, so one search costs one request to OpenAlex.

export type Known = {href: string; name: string; aka: string; place: string; note?: string};
type Option = {href: string; name: string; place: string; note?: string; icon: 'place' | 'university'};

const plain = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
// 2: the name starts with it. 1: a word in it does. 0: no.
function matches(text: string, words: string): number {
  const all = plain(text);
  return all.startsWith(words) ? 2 : ` ${all}`.includes(` ${words}`) ? 1 : 0;
}

export function searchKnown(known: readonly Known[], text: string): Option[] {
  const words = plain(text);
  if (words.length < 2) return [];
  const places = PLACES.filter(place => matches(place.label.replace(/^Top /, ''), words) === 2)
    .map(place => ({href: place.href, name: place.label, place: 'All universities there', icon: 'place' as const}));
  const universities = known
    .map(item => ({item, score: Math.max(matches(item.name, words) * 2, matches(item.aka, words))}))
    .filter(({score}) => score)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .map(({item: {href, name, place, note}}) => ({href, name, place, note, icon: 'university' as const}));
  return [...places.slice(0, 2), ...universities].slice(0, 6);
}

export function UniversitySearch({known}: {known: readonly Known[]}) {
  const router = useRouter();
  const id = useId();
  const box = useRef<HTMLFormElement>(null);
  const [text, setText] = useState('');
  const [world, setWorld] = useState<{q: string; list: WorldUniversity[]}>({q: '', list: []});
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(-1);
  const q = cleanWorldSearch(text);

  useEffect(() => {
    if (q.length < 3) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      loadJson<{results?: WorldUniversity[]}>(`/api/universities?${new URLSearchParams({q, v: String(WORLD_DATA_VERSION)})}`, controller.signal, '')
        .then(body => setWorld({q, list: body.results ?? []}))
        .catch(() => {}); // the list of known universities stays, and Search opens the explorer
    }, 420);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const options = useMemo(() => {
    const near = searchKnown(known, q);
    const names = new Set(known.flatMap(item => [plain(item.name), plain(item.aka)]));
    const far = (q.length >= 3 && world.q && q.toLowerCase().startsWith(world.q.toLowerCase()) ? world.list : [])
      .filter(item => !names.has(plain(item.name)) && (q === world.q || plain(item.name).includes(plain(q))))
      .map((item): Option => ({href: `/universities/${item.id}`, name: item.name, place: [...new Set([item.city, item.country].filter(Boolean))].join(', '), note: item.qs ? `QS ${showQs(item.qs)}` : undefined, icon: 'university'}));
    return [...near, ...far].slice(0, 8);
  }, [known, q, world]);
  useEffect(() => setAt(-1), [q]);

  const shown = open && options.length > 0;
  const go = (href: string) => {
    setOpen(false);
    router.push(href);
  };
  const everything = () => go(q ? `/universities?${new URLSearchParams({q})}` : '/universities');

  return (
    <form
      ref={box}
      className="us"
      role="search"
      onSubmit={event => {
        event.preventDefault();
        if (shown && options[at]) go(options[at].href);
        else everything();
      }}
      onBlur={event => {
        if (!box.current?.contains(event.relatedTarget as Node)) setOpen(false);
      }}
    >
      <div className="us-box">
        <Search size={20} />
        <input
          type="text"
          value={text}
          onChange={event => {
            setText(event.target.value);
            setOpen(true);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={event => {
            if (event.key === 'Escape') setOpen(false);
            if (!options.length || (event.key !== 'ArrowDown' && event.key !== 'ArrowUp')) return;
            event.preventDefault();
            setOpen(true);
            const count = options.length + 1; // one step past the end goes back to the text
            setAt(now => ((now + 1 + (event.key === 'ArrowDown' ? 1 : -1) + count) % count) - 1);
          }}
          placeholder="University or country"
          aria-label="Search a university or a country"
          role="combobox"
          aria-expanded={shown}
          aria-controls={`${id}-list`}
          aria-autocomplete="list"
          aria-activedescendant={shown && at >= 0 ? `${id}-${at}` : undefined}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={80}
        />
        {text && <button type="button" className="us-clear" onClick={() => setText('')} aria-label="Clear"><X size={18} /></button>}
        <button type="submit" className="us-go">Search</button>
      </div>
      <ul id={`${id}-list`} className="us-list" role="listbox" aria-label="Suggestions" hidden={!shown}>
        {options.map((option, i) => (
          <li
            key={option.href}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === at}
            onPointerDown={event => event.preventDefault()}
            onPointerMove={() => setAt(i)}
            onClick={() => go(option.href)}
          >
            {option.icon === 'place' ? <Globe2 size={18} /> : <GraduationCap size={18} />}
            <span><strong>{option.name}</strong>{option.place}</span>
            {option.note && <em>{option.note}</em>}
          </li>
        ))}
      </ul>
    </form>
  );
}
