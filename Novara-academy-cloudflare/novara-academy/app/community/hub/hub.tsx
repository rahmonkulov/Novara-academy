'use client';
import {Activity, useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {flushSync} from 'react-dom';
import {useRouter} from 'next/navigation';
import {setInside} from '../../inside';
import {hrefOf, routeOf, type Route} from '../address';
import {SignIn} from '../sign-in';
import {knownName, useMe} from '../me';
import type {Community} from '../places';
import type {Screen} from '../screens';
import {Drawer, Side, Tabs, Top} from './frame';
import {HomeScreen} from './home';
import {InboxScreen} from './inbox';
import {PersonScreen} from './person';
import {PostScreen} from './post';
import {RoomScreen} from './room';
import {RoomsScreen} from './rooms';
import {SearchScreen} from './search';
import {First, Rooms, forgetScreens, keepFirst, look, setRooms} from './store';
import {WayContext, move, type Motion, type Way} from './way';
import {WriteScreen} from './write';

// The community as one app: the server draws the first screen, and from then on the browser swaps them. Screens that
// were left stay in the page, hidden, so going back finds everything as it was: the place in the list, an open menu, a
// half-written answer.

type Step = {key: number; id: number; href: string; hash: string}; // id: its place in the history of the browser
type Trail = {steps: Step[]; at: number};
const DEEP = 6; // so many screens stay in the page

function Shown({step, route}: {step: Step; route: Route}) {
  const {href, hash} = step;
  switch (route.at) {
    case 'home': return <HomeScreen href={href} route={route} />;
    case 'room': return <RoomScreen href={href} route={route} />;
    case 'post': return <PostScreen href={href} id={route.id} hash={hash} />;
    case 'rooms': return <RoomsScreen href={href} />;
    case 'search': return <SearchScreen href={href} route={route} />;
    case 'write': return <WriteScreen href={href} route={route} />;
    case 'person': return <PersonScreen href={href} route={route} />;
    case 'inbox': return <InboxScreen />;
  }
}

const HOME: Route = routeOf('/community')!;
// Pages that stand next to each other, at the bottom of a phone. Between them nothing slides.
const isRoot = (route: Route) => route.at === 'home' || route.at === 'rooms' || route.at === 'inbox';
// Screens without that bar: they have something else there, or need the place.
const isBare = (href: string) => ['post', 'write', 'search'].includes(routeOf(href)?.at ?? '');

export function Hub({href, screen, rooms, now: atRequest}: {href: string; screen: Screen | null; rooms: Community[]; now: number}) {
  const router = useRouter();
  const {me, loaded} = useMe();
  const [trail, setTrail] = useState<Trail>(() => {
    if (typeof window !== 'undefined') {
      keepFirst(href, screen);
      setRooms(rooms);
    }
    return {steps: [{key: 0, id: 0, href, hash: ''}], at: 0};
  });
  const [now, setNow] = useState(atRequest);
  const [side, setSide] = useState(false);
  const live = useRef(trail);
  const last = useRef(0);
  const places = useRef(new Map<number | string, number>()); // how far each screen was scrolled
  const first = useMemo(() => ({href, screen}), [href, screen]);

  const show = useCallback((next: Trail, y: number, motion: Motion) => {
    const another = next.at !== live.current.at;
    const hrefOfStep = ({steps, at}: Trail) => steps.find(step => step.key === at)!.href;
    const tabs = !isBare(hrefOfStep(live.current)) && !isBare(hrefOfStep(next));
    live.current = next;
    setSide(false);
    move(() => {
      flushSync(() => setTrail(next));
      window.scrollTo(0, y);
      // Whoever goes by keyboard or listens to the page starts at the new screen.
      if (another) document.getElementById('screen')?.focus({preventScroll: true});
    }, motion, tabs);
  }, []);

  const go = useCallback<Way['go']>((to, {replace = false, motion} = {}) => {
    const url = new URL(to, window.location.href);
    const route = url.origin === window.location.origin ? routeOf(url.pathname + url.search) : null;
    if (!route) return false;
    const {steps, at} = live.current;
    const i = steps.findIndex(step => step.key === at);
    const here = steps[i];
    const target = hrefOf(route);
    if (target === here.href && !url.hash) {
      // Pressing where one is: up to the start, and from there the newest.
      if (window.scrollY > 4) {
        if (window.scrollY > 2 * window.innerHeight) window.scrollTo(0, window.innerHeight); // from far below it would take seconds
        window.scrollTo({top: 0, behavior: 'smooth'});
      } else void look(target, true);
      setSide(false);
      return true;
    }
    places.current.set(here.key, window.scrollY).set(here.href, window.scrollY);
    if (!replace) window.history.replaceState({...window.history.state, hub: here.id, y: window.scrollY}, '');
    const from = routeOf(here.href)!;
    // The same screen with another order or other words stays the same: what is typed there and its focus stay too.
    const step: Step = {key: replace && from.at === route.at ? here.key : ++last.current, id: here.id + (replace ? 0 : 1), href: target, hash: url.hash.slice(1)};
    window.history[replace ? 'replaceState' : 'pushState']({hub: step.id}, '', target + url.hash);
    void look(target);
    show({steps: [...steps.slice(0, replace ? i : i + 1), step].slice(-DEEP), at: step.key}, replace ? places.current.get(target) ?? 0 : 0, motion ?? (replace || (isRoot(route) && isRoot(from)) ? '' : 'push'));
    return true;
  }, [show]);

  const back = useCallback<Way['back']>(to => {
    const {steps, at} = live.current;
    if (steps.find(step => step.key === at)!.id > 0) window.history.back();
    else go(to, {replace: true, motion: 'back'});
  }, [go]);

  // Links of the whole site use this while the community is open, and so do Back and Forward of the browser.
  useEffect(() => {
    setInside({go, warm: to => {
      const route = routeOf(to);
      if (route && route.at !== 'write' && route.at !== 'inbox') void look(hrefOf(route));
    }});
    const {history} = window;
    const own = (history.state as {hub?: number} | null)?.hub;
    live.current.steps[0].id = typeof own === 'number' ? own : 0;
    history.replaceState({...history.state, hub: live.current.steps[0].id}, '');
    const was = history.scrollRestoration;
    history.scrollRestoration = 'manual';
    const onPop = (event: PopStateEvent) => {
      const route = routeOf(window.location.pathname + window.location.search);
      const state = event.state as {hub?: number; y?: number} | null;
      if (!route || typeof state?.hub !== 'number') return; // another page of the site
      event.stopImmediatePropagation();
      const {steps, at} = live.current;
      const here = steps.find(step => step.key === at)!;
      places.current.set(here.key, window.scrollY);
      const target = hrefOf(route);
      const known = steps.find(step => step.id === state.hub && step.href === target);
      const step = known ?? {key: ++last.current, id: state.hub, href: target, hash: ''};
      void look(target);
      const motion = (event as {hasUAVisualTransition?: boolean}).hasUAVisualTransition ? '' : step.id < here.id ? 'back' : 'push';
      show({steps: known ? steps : [...steps, step].sort((a, b) => a.id - b.id).slice(-DEEP), at: step.key}, places.current.get(step.key) ?? state.y ?? 0, motion);
    };
    const onHide = () => {
      history.scrollRestoration = 'auto'; // so that loading the page again finds the place
    };
    // Listeners of the window are called in the order in which they came, and the framework would load the page from the
    // server. So the first listener is a line in layout.tsx, and it calls this.
    const page = window as {novaraBack?: (event: PopStateEvent) => void};
    page.novaraBack = onPop;
    window.addEventListener('pagehide', onHide);
    return () => {
      page.novaraBack = undefined;
      window.removeEventListener('pagehide', onHide);
      history.scrollRestoration = was;
      setInside(null);
    };
  }, [go, show]);

  // "5 min" goes on while someone reads.
  useEffect(() => {
    const tick = () => setNow(Math.floor(Date.now() / 1000));
    tick();
    const timer = setInterval(tick, 60_000);
    return () => clearInterval(timer);
  }, []);

  // Another person: everything is asked for again.
  const who = useRef<string | null>(null);
  useEffect(() => {
    who.current ??= knownName() ?? '';
    if (!loaded || who.current === (me?.name ?? '')) return;
    who.current = me?.name ?? '';
    forgetScreens();
    void look(live.current.steps.find(step => step.key === live.current.at)!.href, true);
    void look('/c', true);
  }, [me?.name, loaded]);

  const step = trail.steps.find(item => item.key === trail.at)!;
  const route = useMemo(() => routeOf(step.href) ?? HOME, [step.href]);
  const way = useMemo<Way>(() => ({route, now, go: (to, options) => go(to, options) || (router.push(to), true), back, openSide: () => setSide(true)}), [route, now, go, back, router]);
  const bare = isBare(step.href);
  return (
    <WayContext.Provider value={way}>
      <First.Provider value={first}>
        <Rooms.Provider value={rooms}>
          <div className="hb" data-bare={bare || undefined}>
            <a className="sk" href="#screen" onClick={event => { event.preventDefault(); document.getElementById('screen')?.focus(); }}>Skip the menus</a>
            <Top />
            <div className="hb-in">
              <Side />
              <main id="screen" tabIndex={-1}>
                {trail.steps.map(item => (
                  <Activity key={item.key} mode={item.key === trail.at ? 'visible' : 'hidden'}><Shown step={item} route={routeOf(item.href) ?? HOME} /></Activity>
                ))}
              </main>
            </div>
            {!bare && <Tabs />}
            <Drawer open={side} onClose={() => setSide(false)} />
            <SignIn />
          </div>
        </Rooms.Provider>
      </First.Provider>
    </WayContext.Provider>
  );
}
