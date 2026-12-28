'use client';
// Who is signed in, for the whole page: the header, the forms and My list ask the same store.
import {useSyncExternalStore} from 'react';
import {hearStars, savedPages, setSavedPages} from '../site-chrome';
import type {Me} from './people';

// The sign-in window: why it is open, what to do afterwards, and whether it asks for a key first instead of Google.
export type Asking = {title: string; then?: () => void; withKey?: boolean} | null;
type State = {me: Me | null; loaded: boolean; asking: Asking};

// This device remembers that someone signed in here, with their name. So the header is right at once, and visitors
// without an account cost no request.
const HINT = 'novara-me';
const SERVER: State = {me: null, loaded: false, asking: null};
let state = SERVER;
let started = false;
let starred = 0;
const watchers = new Set<() => void>();

function set(patch: Partial<State>) {
  state = {...state, ...patch};
  watchers.forEach(watcher => watcher());
}
function hint(name?: string | null): string | null {
  try {
    if (name) localStorage.setItem(HINT, name);
    else if (name === null) localStorage.removeItem(HINT);
    return localStorage.getItem(HINT);
  } catch {
    return null; // private mode: the cookie still works
  }
}
export const knownName = (): string | null => hint();

// Asks the server who is signed in, and brings My list of this device in step with the account.
export async function refresh(): Promise<Me | null> {
  const before = starred;
  const me = await fetch('/api/community?me=1').then(response => (response.ok ? (response.json() as Promise<Me | null>) : undefined)).catch(() => undefined);
  if (me === undefined) {
    set({loaded: true}); // no answer: the page works as for a visitor, and the next one asks again
    return null;
  }
  if (before !== starred) return refresh(); // a star was pressed meanwhile
  hint(me?.name ?? null);
  if (me) setSavedPages(me.pages);
  set({me, loaded: true});
  return me;
}

function watch(onChange: () => void) {
  watchers.add(onChange);
  if (!started) {
    started = true;
    hearStars((page, on) => {
      if (!hint()) return;
      starred++;
      void act('star', {pages: [page], on}).catch(() => {});
    });
    if (hint()) void refresh();
    else set({loaded: true});
  }
  return () => void watchers.delete(onChange);
}
export const useMe = (): State => useSyncExternalStore(watch, () => state, () => SERVER);

export const askToSignIn = (title = 'Sign in to Novara', then?: () => void, withKey = false) => set({asking: {title, then, withKey}});
export const closeSignIn = () => set({asking: null});

async function send<T>(url: string, method: string, body?: object): Promise<T> {
  const response = await fetch(url, {method, headers: {'Content-Type': 'application/json'}, body: body && JSON.stringify(body)}).catch(() => {
    throw new Error('The connection dropped. Please try again.');
  });
  const answer = (await response.json().catch(() => ({}))) as T & {error?: string};
  if (!response.ok) {
    if (response.status === 401 && url === '/api/community') {
      hint(null);
      set({me: null, asking: {title: 'Sign in again to go on'}});
    }
    throw new Error(answer.error || 'Something went wrong. Please try again.');
  }
  return answer;
}

// Does something in the community. Throws an Error with words for the person.
export const act = <T extends object = {ok: true}>(what: string, input: object = {}): Promise<T> => send<T>('/api/community', 'POST', {...input, do: what});

// Signs in with the answer of the Google button. Someone new gets a suggestion for a name and calls again with one.
export async function enter(credential: string, name?: string): Promise<{suggestion?: string}> {
  const answer = await send<{ok?: true; suggestion?: string}>('/api/auth', 'POST', {credential, name});
  if (!answer.ok) return {suggestion: answer.suggestion ?? ''};
  await entered();
  return {};
}
export async function enterWithKey(key: string): Promise<void> {
  await send('/api/auth', 'POST', {key});
  await entered();
}
// Uses the personal link of a university. Someone without an account gets one, with a key.
export async function takeInvite(input: {invite: string; name: string; job: string}): Promise<{place: string; key?: string}> {
  const answer = await send<{place: string; key?: string}>('/api/auth', 'POST', input);
  await entered();
  return answer;
}
async function entered(): Promise<void> {
  // What was on My list before the account goes into it.
  const pages = savedPages();
  if (pages.length) await act('star', {pages, on: true}).catch(() => {});
  await refresh();
  const {asking} = state;
  set({asking: null});
  asking?.then?.();
}

export async function signOut(): Promise<void> {
  await send('/api/auth', 'DELETE').catch(() => {});
  forgetMe();
}
export function forgetMe() {
  hint(null);
  set({me: null});
}
