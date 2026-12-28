'use client';
import {useEffect, useId, useRef, useState} from 'react';
import {Search, X} from 'lucide-react';
import {SiteIcon} from '../site-icon';
import {cleanWorldSearch} from '../world-lib';
import {findPlaces} from './hub/find-place';
import type {Place} from './places';

// Choosing one university out of more than 30,000.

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
      void findPlaces(q, controller.signal).then(list => {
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
