'use client';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {ArrowLeft, Bell, Bookmark, CalendarClock, ChevronDown, CircleUserRound, Compass, GraduationCap, House, LayoutGrid, Menu as MenuIcon, Plus, Search, Star, Trophy, Wallet, X} from 'lucide-react';
import {BRAND} from '../../brand';
import {SAVED_HREF} from '../../explorer-lib';
import {Logo} from '../../logo';
import {SoftLink} from '../../soft-link';
import {ThemeButton} from '../../theme-button';
import {AccountMenu, NoteBell} from '../account-menu';
import {hrefOf} from '../address';
import {ABROAD, FIRST_GROUPS, communityHref} from '../first';
import {useJoined} from '../join';
import {askToSignIn, useMe} from '../me';
import {Avatar} from '../parts';
import type {Community} from '../places';
import {nameKey, personHref} from '../rules';
import {PlaceIcon} from './card';
import {SearchBox} from './search-box';
import {useRooms} from './store';
import {ToPhone} from './to-phone';
import {goTo, useWay} from './way';

// What stays around the screens: on a computer the bar at the top and the list on the left, on a phone the bar at the
// bottom and the same list behind a button.

export const useWriteHref = (): string => {
  const {route} = useWay();
  return hrefOf({at: 'write', place: route.at === 'room' ? route.key : '', title: '', topic: ''});
};

export function Top() {
  const {openSide} = useWay();
  const write = useWriteHref();
  return (
    <header className="ht">
      <button type="button" className="ic ht-side" aria-label="Open the menu" onClick={openSide}><MenuIcon size={22} /></button>
      <SoftLink className="ht-brand" href="/" aria-label={`${BRAND.name}, home`}><Logo /></SoftLink>
      <SearchBox />
      <div className="ht-end">
        <SoftLink className="ht-new" href={write}><Plus size={20} /> Create</SoftLink>
        <ThemeButton />
        <NoteBell />
        <AccountMenu />
      </div>
    </header>
  );
}

// The bar at the top of a screen on a phone. On a computer it is not there.
export function Bar({title, left, right, shown = true, children}: {title?: ReactNode; left?: ReactNode; right?: ReactNode; shown?: boolean; children?: ReactNode}) {
  return (
    <div className="bar" data-shown={shown || undefined}>
      {left}
      {children ?? <strong>{title}</strong>}
      <span>{right}</span>
    </div>
  );
}
export function BackButton({to}: {to: string}) {
  const {back} = useWay();
  return <button type="button" className="ic" aria-label="Back" onClick={() => back(to)}><ArrowLeft size={23} /></button>;
}
export function SideButton() {
  const {openSide} = useWay();
  return <button type="button" className="ic" aria-label="Open the menu" onClick={openSide}><MenuIcon size={23} /></button>;
}
export const SearchButton = ({place = ''}: {place?: string}) => <SoftLink className="ic" href={hrefOf({at: 'search', q: '', place, sort: 'hot'})} aria-label="Search"><Search size={21} /></SoftLink>;

// true: the reader has scrolled past the element, so the bar can say where one is.
export function usePassed<T extends HTMLElement>(): [React.RefObject<T | null>, boolean] {
  const mark = useRef<T>(null);
  const [passed, setPassed] = useState(false);
  useEffect(() => {
    if (!mark.current) return;
    const eye = new IntersectionObserver(([entry]) => setPassed(!entry.isIntersecting && entry.boundingClientRect.top < 60), {rootMargin: '-56px 0px 0px'});
    eye.observe(mark.current);
    return () => eye.disconnect();
  }, []);
  return [mark, passed];
}

// --- The list on the left ----------------------------------------------------------------------------------------

function Part({title, children}: {title: string; children: ReactNode}) {
  return <details open><summary>{title}<ChevronDown size={16} /></summary>{children}</details>;
}

function RoomLink({room, current}: {room: Community; current: boolean}) {
  return (
    <li>
      <SoftLink href={communityHref(room.key)} aria-current={current ? 'page' : undefined} title={room.name}>
        <PlaceIcon place={room} /><span>{room.short}</span>
        {room.open && <><i className="lamp" aria-hidden="true" /><span className="sr-only">, answers here itself</span></>}
      </SoftLink>
    </li>
  );
}

const SITE: [label: string, href: string, icon: ReactNode][] = [
  ['Universities', '/universities', <GraduationCap key="u" size={20} />],
  ['Rankings', '/rankings', <Trophy key="r" size={19} />],
  ['Deadlines', '/deadlines', <CalendarClock key="d" size={19} />],
  ['Scholarships', '/scholarships', <Wallet key="s" size={19} />],
  ['My list', SAVED_HREF, <Star key="m" size={19} />],
  ['Find my fit', '/fit', <Compass key="f" size={19} />],
];

function SideList({children}: {children?: ReactNode}) {
  const {route} = useWay();
  const {me} = useMe();
  const rooms = useRooms();
  const joined = useJoined();
  const here = route.at === 'room' ? route.key : '';
  const yours = rooms.filter(joined);
  const byKey = new Map(rooms.map(room => [room.key, room]));
  const row = (room: Community) => <RoomLink key={room.key} room={room} current={here === room.key} />;
  return (
    <>
      <ul>
        <li><SoftLink href="/community" aria-current={route.at === 'home' ? 'page' : undefined}><House size={20} /><span>Home</span></SoftLink></li>
        <li><SoftLink href="/c" aria-current={route.at === 'rooms' ? 'page' : undefined}><LayoutGrid size={20} /><span>All communities</span></SoftLink></li>
        <li><SoftLink href={communityHref(ABROAD.key)} aria-current={here === ABROAD.key ? 'page' : undefined}><PlaceIcon place={ABROAD} /><span>{ABROAD.name}</span></SoftLink></li>
        {me && <li><SoftLink href={`${personHref(me.name)}?show=saved`} aria-current={route.at === 'person' && route.show === 'saved' && route.name === nameKey(me.name) ? 'page' : undefined}><Bookmark size={20} /><span>Saved posts</span></SoftLink></li>}
      </ul>
      {yours.length > 0 && <Part title="Your communities"><ul>{yours.map(row)}</ul></Part>}
      {FIRST_GROUPS.map(([label, places]) => {
        const list = places.map(place => byKey.get(place.key)).filter(room => room && !joined(room)) as Community[];
        return list.length > 0 && <Part key={label} title={label}><ul>{list.map(row)}</ul></Part>;
      })}
      <Part title="Novara"><ul>{SITE.map(([label, href, icon]) => <li key={href}><SoftLink href={href}>{icon}<span>{label}</span></SoftLink></li>)}</ul></Part>
      {children}
      <div className="hs-end">
        <p><SoftLink href="/rules">Rules</SoftLink><SoftLink href="/privacy">Privacy</SoftLink><SoftLink href="/for-universities">For universities</SoftLink><SoftLink href="/contact">Write to us</SoftLink></p>
        <p>University names and icons belong to the universities. We use them only to show which one is meant.</p>
      </div>
    </>
  );
}

export const Side = () => <nav className="hs" aria-label="Communities"><SideList /></nav>;

export function Drawer({open, onClose}: {open: boolean; onClose: () => void}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (open && !box.current?.open) box.current?.showModal();
    if (!open) box.current?.close();
  }, [open]);
  return (
    <dialog ref={box} className="dr" aria-label="Menu" onClose={onClose} onClick={event => event.target === box.current && onClose()}>
      {open && (
        <nav className="hs" aria-label="Communities">
          <header><SoftLink href="/" aria-label={`${BRAND.name}, home`}><Logo /></SoftLink><ThemeButton className="ic" /><button type="button" className="ic" aria-label="Close the menu" onClick={onClose}><X size={22} /></button></header>
          <SideList><ToPhone /></SideList>
        </nav>
      )}
    </dialog>
  );
}

// --- The bar at the bottom of a phone ----------------------------------------------------------------------------

export function Tabs() {
  const {route} = useWay();
  const {me, loaded} = useMe();
  const write = useWriteHref();
  const mine = me ? personHref(me.name) : '';
  const own = Boolean(me) && route.at === 'person' && route.name === nameKey(me!.name);
  const tab = (label: string, icon: ReactNode, current: boolean, href: string, extra?: ReactNode) => {
    const inside = <><span>{icon}{extra}</span><small>{label}</small></>;
    // Without an account there is nothing of one's own yet.
    if (!href) return <button type="button" disabled={!loaded} onClick={() => askToSignIn('Sign in to Novara', () => goTo(label === 'Inbox' ? '/inbox' : '/community'))}>{inside}</button>;
    return <SoftLink href={href} aria-current={current ? 'page' : undefined}>{inside}</SoftLink>;
  };
  return (
    <nav className="tabs" aria-label="Community">
      {tab('Home', <House size={23} />, route.at === 'home', '/community')}
      {tab('Communities', <LayoutGrid size={22} />, route.at === 'rooms' || route.at === 'room', '/c')}
      <SoftLink className="tabs-new" href={write} aria-label="Create a post"><span><Plus size={24} strokeWidth={2.4} /></span></SoftLink>
      {tab('Inbox', <Bell size={22} />, route.at === 'inbox', me ? '/inbox' : '', me && me.unread > 0 ? <b>{me.unread > 99 ? '99+' : me.unread}</b> : null)}
      {tab('You', me ? <Avatar name={me.name} /> : <CircleUserRound size={23} />, own, mine)}
    </nav>
  );
}
