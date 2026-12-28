'use client';
import {useEffect, useId, useRef, useState} from 'react';
import {Search, X} from 'lucide-react';
import {DATA_VERSION, type College} from '../colleges-lib';
import {initials, signOf} from '../initials';
import {loadJson} from '../load-json';
import {SiteIcon} from '../site-icon';
import {US_COUNTRY, WORLD_DATA_VERSION, cleanWorldSearch, type WorldUniversity} from '../world-lib';
import type {Place} from './places';
import {placeKey} from './rules';

// Choosing one university out of more than 30,000. US colleges come from their own list, because that is where their
// page is; the rest of the world comes from the world list.

const place = (key: string, name: string, sign: string, country: string, website: string | null): Place => ({key, name, sign, country, website: website ?? ''});

async function search(q: string, signal: AbortSignal): Promise<Place[]> {
  const ask = <T,>(path: string, version: number) =>
    loadJson<{results?: T[]}>(`${path}?${new URLSearchParams({q, v: String(version)})}`, signal, '').then(body => body.results ?? []).catch(() => [] as T[]);
  const [colleges, world] = await Promise.all([ask<College>('/api/colleges', DATA_VERSION), ask<WorldUniversity>('/api/universities', WORLD_DATA_VERSION)]);
  const found = [
    ...world.map(item => ({order: item.citations ?? 0, place: place(placeKey(item.id) ?? item.id, item.name, signOf(item), [item.city, item.country].filter(Boolean).join(', '), item.website), us: item.countryCode === US_COUNTRY})),
    ...colleges.map(item => ({order: 0, place: place(`us-${item.id}`, item.name, initials(item.name), `${item.city}, ${item.state}`, item.website), us: true})),
  ];
  // A US university that both lists have is shown once; one that only the world list has stays when the US list is silent.
  const known = new Set(colleges.map(item => `us-${item.id}`));
  const seen = new Set<string>();
  return found
    .filter(item => !item.us || item.place.key.startsWith('us-') || !known.size)
    .filter(item => !seen.has(item.place.key) && seen.add(item.place.key))
    .map(item => item.place)
    .slice(0, 8);
}

export function PlacePicker({value, onChange, label, placeholder = 'Type a university', autoFocus = false}: {value: Place | null; onChange: (place: Place | null) => void; label: string; placeholder?: string; autoFocus?: boolean}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{q: string; list: Place[]} | null>(null);
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState(0);
  const q = cleanWorldSearch(text);

  useEffect(() => {
    if (q.length < 2) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      void search(q, controller.signal).then(list => {
        if (controller.signal.aborted) return;
        setFound({q, list});
        setAt(0);
      });
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q]);

  const choose = (chosen: Place) => {
    onChange(chosen);
    setText('');
    setOpen(false);
  };
  if (value) {
    return (
      <div className="pp-chosen">
        <SiteIcon website={value.website} text={value.sign} />
        <span><strong>{value.name}</strong>{value.country}</span>
        <button type="button" onClick={() => onChange(null)} aria-label={`Choose another university instead of ${value.name}`}><X size={18} /></button>
      </div>
    );
  }
  const list = q.length >= 2 ? found?.list ?? [] : [];
  const waiting = q.length >= 2 && found?.q !== q;
  const shown = open && q.length >= 2;
  return (
    <div className="pp" ref={box} onBlur={event => !box.current?.contains(event.relatedTarget as Node) && setOpen(false)}>
      <Search size={18} />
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
          if (event.key === 'Enter' && shown) {
            event.preventDefault();
            if (!waiting && list[at]) choose(list[at]);
          }
          if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
          event.preventDefault();
          if (list.length) setAt(now => (now + (event.key === 'ArrowDown' ? 1 : -1) + list.length) % list.length);
        }}
        placeholder={placeholder}
        aria-label={label}
        role="combobox"
        aria-expanded={shown}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={shown && list[at] ? `${id}-${at}` : undefined}
        autoComplete="off"
        autoFocus={autoFocus}
        maxLength={80}
      />
      <ul id={`${id}-list`} role="listbox" aria-label="Universities" hidden={!shown}>
        {list.map((item, i) => (
          <li key={item.key} id={`${id}-${i}`} role="option" aria-selected={i === at} onPointerDown={event => event.preventDefault()} onPointerMove={() => setAt(i)} onClick={() => choose(item)}>
            <SiteIcon website={item.website} text={item.sign} />
            <span><strong>{item.name}</strong>{item.country}</span>
          </li>
        ))}
        {!list.length && <li className="pp-note">{waiting ? 'Looking…' : 'No university has this name. Try its English name.'}</li>}
      </ul>
    </div>
  );
}
