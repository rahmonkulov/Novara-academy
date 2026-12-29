'use client';
import {createContext, useContext, useEffect, useSyncExternalStore} from 'react';
import {goInside} from '../../inside';
import type {Route} from '../address';

// Where the reader is, for the parts of the frame.

export type Motion = '' | 'push' | 'back' | 'left' | 'right';
export type Way = {
  route: Route; // the screen that is shown
  now: number; // seconds, for "5 h"
  go: (href: string, options?: {replace?: boolean; motion?: Motion}) => boolean;
  back: (href: string) => void; // one step back, or to this screen when the visit began here
  openSide: () => void;
};
export const WayContext = createContext<Way | null>(null);
export const useWay = (): Way => useContext(WayContext)!;
export const goTo = (href: string): void => void (goInside(href) || window.location.assign(href));

export function useTitle(title: string) {
  useEffect(() => {
    document.title = title;
  }, [title]);
}

const quietly = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
// Changes the page. On a phone a new screen slides over the old one, and back it slides away. `tabs`: both screens have
// the bar at the bottom, so it stands still.
export function move(change: () => void, motion: Motion, tabs: boolean) {
  const start = (document as {startViewTransition?: (work: () => void) => {ready: Promise<void>; finished: Promise<void>}}).startViewTransition;
  if (!motion || !start || document.visibilityState !== 'visible' || quietly() || !window.matchMedia('(max-width: 760px)').matches) return change();
  const root = document.documentElement;
  root.dataset.go = motion;
  root.toggleAttribute('data-tabs', tabs);
  const run = start.call(document, change);
  run.ready.catch(() => {}); // turning the phone meanwhile ends it, and the new screen is there anyway
  void run.finished.catch(() => {}).finally(() => {
    delete root.dataset.go;
    delete root.dataset.tabs;
  });
}

const watchWidth = (query: string) => (tell: () => void) => {
  const list = window.matchMedia(query);
  list.addEventListener('change', tell);
  return () => list.removeEventListener('change', tell);
};
const PHONE = '(max-width: 760px)';
const watchPhone = watchWidth(PHONE);
export const usePhone = (): boolean => useSyncExternalStore(watchPhone, () => window.matchMedia(PHONE).matches, () => false);
