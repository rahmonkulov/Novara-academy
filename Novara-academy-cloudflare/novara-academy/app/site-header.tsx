'use client';
import {useEffect, useRef, useState, type FocusEvent, type PointerEvent} from 'react';
import {ArrowRight, ChevronDown, Columns3, Menu, Moon, Star, Sun, X} from 'lucide-react';
import {BRAND} from './brand';
import {AccountMenu, NoteBell} from './community/account-menu';
import {SignIn} from './community/sign-in';
import {PLACES, SAVED_HREF, US_LISTS} from './explorer-lib';
import {Logo} from './logo';
import {useSaved} from './site-chrome';
import {SoftLink} from './soft-link';

export type Section = 'universities' | 'colleges' | 'rankings' | 'deadlines' | 'scholarships' | 'community' | 'saved' | 'fit';

const THEME_KEY = 'novara-theme';
const US_NOTES: Record<(typeof US_LISTS)[number]['key'], string> = {
  all: 'Admission rates, SAT scores and real prices',
  top: 'The colleges that admit fewer than 1 in 10',
  ivy: 'The eight colleges, next to each other',
  arts: 'Small teaching colleges, with a ranking of their own',
  cds: 'What 116 colleges say in their own files',
};

// layout.tsx sets the theme before the page is drawn. This button only switches it.
function ThemeButton({words = false}: {words?: boolean}) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains('dark')), []);
  const flip = () => {
    const next = !dark;
    const apply = () => document.documentElement.classList.toggle('dark', next);
    setDark(next);
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      // Without storage the choice holds for this page.
    }
    if ('startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply);
    else apply();
  };
  return (
    <button type="button" className={words ? 'sh-theme-words' : 'sh-icon sh-theme'} onClick={flip} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
      {dark ? <Sun size={19} /> : <Moon size={19} />}{words && (dark ? 'Light theme' : 'Dark theme')}
    </button>
  );
}

function UniversityLinks({onGo}: {onGo: () => void}) {
  return (
    <>
      <div className="sh-places">
        <h2>By place</h2>
        <ul>
          {PLACES.map(place => <li key={place.key}><SoftLink href={place.href} onClick={onGo}>{place.label}</SoftLink></li>)}
        </ul>
      </div>
      <div className="sh-lists">
        <h2>United States</h2>
        <ul>
          {US_LISTS.map(list => (
            <li key={list.key}><SoftLink href={list.href} onClick={onGo}><strong>{list.label}</strong><span>{US_NOTES[list.key]}</span></SoftLink></li>
          ))}
        </ul>
      </div>
      <SoftLink className="sh-feature" href="/colleges/cds?side=1" onClick={onGo}>
        <Columns3 size={26} strokeWidth={1.6} />
        <strong>Two colleges, one table</strong>
        <span>Put your colleges next to each other: price, aid, tests and real chances.</span>
        <em>Compare <ArrowRight size={16} /></em>
      </SoftLink>
    </>
  );
}

// `night`: the page starts with the dark map, so the header is light until that has scrolled away.
export function SiteHeader({active, night = false}: {active?: Section; night?: boolean}) {
  const [open, setOpen] = useState(false); // the panel under "Universities"
  const [sheet, setSheet] = useState(false); // the whole menu on a phone
  const [scrolled, setScrolled] = useState(false);
  const [onNight, setOnNight] = useState(night);
  const {saved} = useSaved();
  const listed = saved.colleges.length + saved.universities.length;
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const clicked = useRef(false); // opened by a click: moving the pointer away does not close it
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  useEffect(() => {
    const look = () => {
      setScrolled(window.scrollY > 10);
      if (night) setOnNight((document.querySelector('[data-night]')?.getBoundingClientRect().bottom ?? 0) > 60);
    };
    look();
    window.addEventListener('scroll', look, {passive: true});
    return () => window.removeEventListener('scroll', look);
  }, [night]);

  const close = () => {
    clearTimeout(timer.current);
    clicked.current = false;
    setOpen(false);
    setSheet(false);
  };
  useEffect(() => {
    if (!open && !sheet) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      close();
      toggle.current?.focus();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, sheet]);
  useEffect(() => {
    if (!sheet) return;
    const root = document.documentElement;
    root.classList.add('sh-locked');
    return () => root.classList.remove('sh-locked');
  }, [sheet]);
  useEffect(() => () => clearTimeout(timer.current), []);

  const hover = (event: PointerEvent, inside: boolean) => {
    if (event.pointerType !== 'mouse' || clicked.current) return;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpen(inside), inside ? 80 : 220);
  };
  const leave = (event: FocusEvent) => {
    if (open && event.relatedTarget && !header.current?.contains(event.relatedTarget as Node)) close();
  };
  const link = (section: Section, extra = '') => ({
    className: `sh-link${extra}`,
    'aria-current': active === section ? ('page' as const) : undefined,
    onClick: close,
  });
  const inUniversities = active === 'universities' || active === 'colleges';

  return (
    <header ref={header} className="sh" data-over={onNight && !open && !sheet ? 'night' : undefined} data-solid={scrolled || open || sheet || undefined} data-open={open || sheet || undefined} data-on-top={night || undefined} onBlur={leave}>
      <div className="sh-progress" aria-hidden="true" />
      {open && <div className="sh-veil" onClick={close} aria-hidden="true" />}
      <div className="sh-bar">
        <SoftLink href="/" className="sh-brand" aria-label={`${BRAND.name}, home`} onClick={close}><Logo /></SoftLink>
        <nav className="sh-nav" aria-label="Main">
          <div onPointerEnter={event => hover(event, true)} onPointerLeave={event => hover(event, false)}>
            <button
              ref={toggle}
              type="button"
              className="sh-link"
              aria-expanded={open}
              aria-controls="sh-panel"
              data-current={inUniversities || undefined}
              onClick={() => {
                clearTimeout(timer.current);
                const next = !(open && clicked.current);
                clicked.current = next;
                setOpen(next);
              }}
            >
              Universities <ChevronDown size={16} />
            </button>
            <div id="sh-panel" className="sh-panel" hidden={!open}><UniversityLinks onGo={close} /></div>
          </div>
          <SoftLink href="/rankings" {...link('rankings')}>Rankings</SoftLink>
          <SoftLink href="/deadlines" {...link('deadlines')}>Deadlines</SoftLink>
          <SoftLink href="/scholarships" {...link('scholarships')}>Scholarships</SoftLink>
          <SoftLink href="/community" {...link('community')}>Community</SoftLink>
          <SoftLink href={SAVED_HREF} {...link('saved')}>My list{listed > 0 && <b className="sh-count">{listed}</b>}</SoftLink>
        </nav>
        <div className="sh-end">
          <ThemeButton />
          <NoteBell onOpen={close} />
          <AccountMenu onOpen={close} />
          <SoftLink href="/fit" className="sh-cta" aria-current={active === 'fit' ? 'page' : undefined} onClick={close}>Find my fit</SoftLink>
          <button type="button" className="sh-icon sh-burger" aria-expanded={sheet} aria-controls="sh-sheet" aria-label={sheet ? 'Close the menu' : 'Open the menu'} onClick={() => setSheet(!sheet)}>
            {sheet ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </div>
      <div id="sh-sheet" className="sh-sheet" hidden={!sheet}>
        <nav aria-label="Menu">
          <SoftLink href="/universities" {...link('universities', ' sh-big')}>Universities</SoftLink>
          <SoftLink href="/rankings" {...link('rankings', ' sh-big')}>Rankings</SoftLink>
          <SoftLink href="/deadlines" {...link('deadlines', ' sh-big')}>Deadlines</SoftLink>
          <SoftLink href="/scholarships" {...link('scholarships', ' sh-big')}>Scholarships</SoftLink>
          <SoftLink href="/community" {...link('community', ' sh-big')}>Community</SoftLink>
          <SoftLink href={SAVED_HREF} {...link('saved', ' sh-big')}><Star size={22} />My list{listed > 0 && <b className="sh-count">{listed}</b>}</SoftLink>
          <SoftLink href="/fit" className="sh-cta" onClick={close}>Find my fit</SoftLink>
          <ThemeButton words />
        </nav>
        <div className="sh-more"><UniversityLinks onGo={close} /></div>
      </div>
      <SignIn />
    </header>
  );
}
