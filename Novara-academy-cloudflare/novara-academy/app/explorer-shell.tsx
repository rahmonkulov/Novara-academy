'use client';
import {useEffect, useMemo, useRef, useState, type AnchorHTMLAttributes, type ReactNode} from 'react';
import {useRouter, useSearchParams} from 'next/navigation';
import {Search, Star, Table2, X} from 'lucide-react';
import {BRAND} from './brand';
import {EVERYWHERE, PLACES, SAVED, SAVED_HREF, US_LISTS, type UsList} from './explorer-lib';
import {ProfileNote, SiteFooter, SiteHeader, type Saved} from './site-chrome';
import type {ProfileSummary} from './profile-store';
import {REGIONS, US_COUNTRY, WORLD_DATA_VERSION, type Country} from './world-lib';

// What /universities, /colleges and /colleges/cds have in common: the title, the menu, the search box and the
// address. Moving between them keeps the page in place, so it feels like one list with different places.

// The address is the state of a list: chips and filters change it, and Back returns to the list before.
export function useAddress<T>(path: string, parse: (params: URLSearchParams) => T, toSearch: (query: T) => string) {
  const search = useSearchParams().toString();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const query = useMemo(() => parse(new URLSearchParams(search)), [search]);
  const setQuery = (next: T, history: 'push' | 'replace' = 'push') => {
    const nextSearch = toSearch(next);
    const url = path + (nextSearch ? `?${nextSearch}` : '');
    if (url === window.location.pathname + window.location.search) return;
    if (history === 'push') window.history.pushState(null, '', url);
    else window.history.replaceState(null, '', url);
  };
  return [query, setQuery] as const;
}

// The text in the search box. It goes to the address after a short pause in typing, and follows the address
// when that changes in another way (a chip, Back).
export function useTypedSearch(q: string, clean: (text: string) => string, onSearch: (q: string) => void, pause = 350) {
  const [text, setText] = useState(q);
  const current = useRef(q);
  const send = useRef(onSearch);
  useEffect(() => {
    send.current = onSearch;
  });
  useEffect(() => {
    if (q === current.current) return;
    current.current = q;
    setText(q);
  }, [q]);
  useEffect(() => {
    const next = clean(text);
    if (next === current.current) return;
    const timer = setTimeout(() => {
      current.current = next;
      send.current(next);
    }, pause);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [text]);
  return [text, setText] as const;
}

let countryList: Promise<Country[]> | null = null;
function loadCountries(): Promise<Country[]> {
  countryList ??= fetch(`/api/universities?countries=1&v=${WORLD_DATA_VERSION}`)
    .then(response => (response.ok ? response.json() : {}))
    .then((body: unknown) => {
      const {countries} = body as {countries?: Country[]};
      return Array.isArray(countries) ? countries : [];
    })
    .catch(() => [])
    .then(countries => {
      if (!countries.length) countryList = null; // ask again on the next page
      return countries;
    });
  return countryList;
}

export function useCountries(): Country[] {
  const [countries, setCountries] = useState<Country[]>([]);
  useEffect(() => {
    let open = true;
    void loadCountries().then(list => {
      if (open) setCountries(list);
    });
    return () => {
      open = false;
    };
  }, []);
  return countries;
}

// A link that swaps the page without loading everything again, so the menu stays under the pointer. (The
// <Link> of vinext 1.0.0-beta.5 fails in the production build; its router works.) `onChoose` handles the click
// without leaving the page and returns false when the link belongs to another page.
export function SoftLink({href, onChoose, children, ...rest}: {href: string; onChoose?: () => boolean} & AnchorHTMLAttributes<HTMLAnchorElement>) {
  const router = useRouter();
  return (
    <a
      {...rest}
      href={href}
      onClick={event => {
        if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // new tab or window
        event.preventDefault();
        if (!onChoose?.()) router.push(href, {scroll: false});
      }}
    >
      {children}
    </a>
  );
}

// On a phone the menu is one row that scrolls sideways. This brings the chosen place into view.
function useChosenInView(chosen: string | undefined) {
  const row = useRef<HTMLElement>(null);
  useEffect(() => {
    const item = row.current?.querySelector<HTMLElement>('[aria-current]');
    if (row.current && item) row.current.scrollLeft = item.offsetLeft - row.current.offsetLeft - (row.current.clientWidth - item.offsetWidth) / 2;
  }, [chosen]);
  return row;
}

const marked = (className: string, active: boolean) => ({
  className: active ? `${className} ${className}-active` : className,
  'aria-current': active ? ('page' as const) : undefined,
});

export function ExplorerShell({what, where, lead, place, usList, savedCount, className, onPlace, onUsList, children}: {
  what: string;
  where: string;
  lead: ReactNode;
  place: string; // a key of PLACES, or a region or country without a chip of its own
  usList?: UsList;
  savedCount: number;
  className?: string;
  onPlace?: (key: string) => boolean;
  onUsList?: (key: UsList) => boolean;
  children: ReactNode;
}) {
  useEffect(() => {
    document.title = `${what}, ${where} · ${BRAND.name}`;
  }, [what, where]);
  const known = place === SAVED || PLACES.some(item => item.key === place);
  const places = useChosenInView(place);
  const lists = useChosenInView(usList);
  return (
    <div className="app-shell">
      <SiteHeader active="universities" />
      <main className={`cx-layout${className ? ` ${className}` : ''}`}>
        <section className="cx-heading">
          <p className="eyebrow"><span className="tiny-star">✳</span> UNIVERSITY EXPLORER</p>
          <h1>{what}.<br /><em>{where}.</em></h1>
          <p className="lead">{lead}</p>
        </section>

        <nav className="cx-chips" aria-label="Countries and regions" ref={places}>
          {PLACES.map(item => (
            <SoftLink key={item.key} href={item.href} {...marked('cx-chip', place === item.key)} onChoose={() => onPlace?.(item.key) ?? false}>{item.label}</SoftLink>
          ))}
          {!known && <span {...marked('cx-chip', true)}>{where}</span>}
          <SoftLink href={SAVED_HREF} {...marked('cx-chip', place === SAVED)} onChoose={() => onPlace?.(SAVED) ?? false}>
            <Star size={14} />My list{savedCount ? ` (${savedCount})` : ''}
          </SoftLink>
        </nav>
        {usList && (
          <nav className="cx-tabs" aria-label="Lists for the United States" ref={lists}>
            {US_LISTS.map(item => (
              <SoftLink key={item.key} href={item.href} {...marked('cx-tab', usList === item.key)} onChoose={() => onUsList?.(item.key) ?? false}>
                {item.key === 'cds' && <Table2 size={14} />}{item.label}
              </SoftLink>
            ))}
          </nav>
        )}

        {children}
      </main>
      <SiteFooter />
    </div>
  );
}

// Search and place come first on every list. `children` are the filters that only this list has.
export function ExplorerControls({text, onText, placeholder, place, onPlace, countries, where, saved, profile, children}: {
  text: string;
  onText: (text: string) => void;
  placeholder: string;
  place: string;
  onPlace: (key: string) => void;
  countries: Country[];
  where: string;
  saved: Saved;
  profile: ProfileSummary | null;
  children?: ReactNode;
}) {
  const value = place === EVERYWHERE ? '' : place;
  const listed = !value || value in REGIONS || countries.some(country => country.code === value);
  return (
    <section className="cx-controls cx-explorer" aria-label="Search and filters">
      <label className="search-field cx-search">
        <Search size={18} />
        <input type="search" value={text} onChange={event => onText(event.target.value)} placeholder={placeholder} aria-label={placeholder} maxLength={80} />
        {text && <button type="button" className="cx-clear-input" onClick={() => onText('')} aria-label="Clear search"><X size={16} /></button>}
      </label>
      <div className="cx-select">
        <select value={value} onChange={event => onPlace(event.target.value || EVERYWHERE)} aria-label="Country or region">
          <option value="">All countries</option>
          {!listed && <option value={value}>{where}</option>}
          <optgroup label="Regions">
            {Object.entries(REGIONS).map(([key, region]) => <option key={key} value={key}>{region.label}</option>)}
          </optgroup>
          <optgroup label="Countries">
            {!countries.length && value !== US_COUNTRY && <option value={US_COUNTRY}>United States</option>}
            {countries.map(country => <option key={country.code} value={country.code}>{country.name}{country.code === US_COUNTRY ? '' : ` (${country.count.toLocaleString('en-US')})`}</option>)}
          </optgroup>
        </select>
      </div>
      {children && <div className="cx-filters cx-filters-5">{children}</div>}
      <ProfileNote saved={saved} summary={profile} />
    </section>
  );
}

export function SatField({value, onChange, className = ''}: {value: string; onChange: (sat: string) => void; className?: string}) {
  return (
    <label className={`cx-sat ${className}`}>
      <span>Your SAT</span>
      <input inputMode="numeric" value={value} onChange={event => onChange(event.target.value.replace(/\D/g, '').slice(0, 4))} placeholder="e.g. 1450" title="Optional. Saved on this device and used on every college page." />
    </label>
  );
}
