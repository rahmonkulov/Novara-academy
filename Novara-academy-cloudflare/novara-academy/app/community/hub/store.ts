'use client';
import {createContext, useContext, useEffect, useSyncExternalStore} from 'react';
import {loadJson} from '../../load-json';
import {savedPages} from '../../site-chrome';
import {routeOf} from '../address';
import {knownName} from '../me';
import type {Community} from '../places';
import type {Feed, Post} from '../posts';
import type {Rail, Screen} from '../screens';

// What the browser remembers of the community while it is open. A screen that was there before is shown at once, and
// asked for again behind it. Nothing is written to the device.

export type Kept = {screen: Screen; at: number; page: number; more: '' | 'loading' | 'failed'};
const FRESH = 45_000; // milliseconds in which a screen is not asked for again
const TROUBLE = 'This did not load.';

const kept = new Map<string, Kept>();
const asked = new Map<string, Promise<void>>();
const failed = new Map<string, string>();
const posts = new Map<string, Post>(); // every post that was in a list, so its page starts with it
const rails = new Map<string, {rail: Rail; at: number}>();
// What can change about a post while it stands on several screens. The newest of it, from the server or from what the
// reader did, counts on all of them: a vote on its page is there in every list.
const LIVE = ['title', 'status', 'score', 'answers', 'answered', 'pinned', 'edited', 'vote', 'saved', 'poll'] as const;
const live = new Map<string, {now: Partial<Post>; at: number}>();
const watchers = new Set<() => void>();
const tell = () => watchers.forEach(watcher => watcher());
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};

function learnFeed(feed: Feed, asking: number) {
  for (const post of feed.posts) {
    posts.set(post.id, post);
    // An answer that was asked for before the last vote does not know it.
    if ((live.get(post.id)?.at ?? 0) < asking) live.set(post.id, {now: Object.fromEntries(LIVE.map(key => [key, post[key]])), at: asking});
  }
}
function learn(screen: Screen, asking: number) {
  if ('feed' in screen) learnFeed(screen.feed, asking);
  if (screen.at === 'post' && screen.thread) learnFeed({posts: [screen.thread.post], more: false}, asking);
  if ('rail' in screen && screen.rail) rails.set(screen.rail.room.key, {rail: screen.rail, at: Date.now()});
  if (screen.at === 'rooms') setRooms(screen.rooms);
}

const requestOf = (href: string, page = 0): string => {
  const route = routeOf(href);
  const params = new URLSearchParams({at: href});
  // My list of a visitor without an account is only in this browser.
  if (route?.at === 'home' && route.tab === 'mine' && !knownName()) params.set('places', savedPages().join(','));
  if (page) params.set('page', String(page));
  return `/api/community?${params}`;
};

// Asks for a screen, unless it is there and new enough.
export function look(href: string, again = false): Promise<void> {
  const have = kept.get(href);
  const running = asked.get(href);
  if (running) return running;
  if (have && !again && Date.now() - have.at < FRESH) return Promise.resolve();
  const asking = Date.now();
  const work = loadJson<Screen>(requestOf(href), new AbortController().signal, TROUBLE)
    .then(screen => {
      learn(screen, asking);
      // Someone may have loaded more of the list meanwhile: then it stays as it is.
      if (again || (kept.get(href)?.page ?? 0) === 0) kept.set(href, {screen, at: Date.now(), page: 0, more: ''});
      failed.delete(href);
    })
    .catch((problem: Error) => void failed.set(href, problem.message))
    .finally(() => {
      asked.delete(href);
      tell();
    });
  asked.set(href, work);
  tell();
  return work;
}

export async function more(href: string): Promise<void> {
  const have = kept.get(href);
  if (!have || have.more === 'loading' || !('feed' in have.screen) || !have.screen.feed.more) return;
  kept.set(href, {...have, more: 'loading'});
  tell();
  const asking = Date.now();
  const next = await loadJson<Feed>(requestOf(href, have.page + 1), new AbortController().signal, TROUBLE).catch(() => null);
  const now = kept.get(href);
  if (!now || !('feed' in now.screen)) return;
  if (!next) kept.set(href, {...now, more: 'failed'});
  else {
    learnFeed(next, asking);
    const there = new Set(now.screen.feed.posts.map(post => post.id)); // new posts move the pages while someone reads
    const feed = {posts: [...now.screen.feed.posts, ...next.posts.filter(post => !there.has(post.id))], more: next.more};
    kept.set(href, {...now, screen: {...now.screen, feed} as Screen, page: now.page + 1, more: ''});
  }
  tell();
}

// The first screen comes with the page.
export const First = createContext<{href: string; screen: Screen | null}>({href: '', screen: null});
const firstKept = new WeakMap<Screen, Kept>();
function asKept(screen: Screen): Kept {
  if (!firstKept.has(screen)) firstKept.set(screen, {screen, at: Date.now(), page: 0, more: ''});
  return firstKept.get(screen)!;
}
export function keepFirst(href: string, screen: Screen | null) {
  if (!screen) return;
  learn(screen, Date.now());
  kept.set(href, asKept(screen));
}

export function useScreen(href: string): {kept: Kept | undefined; error: string; busy: boolean} {
  const first = useContext(First);
  const mine = first.href === href && first.screen ? asKept(first.screen) : undefined;
  const have = useSyncExternalStore(watch, () => kept.get(href), () => undefined) ?? mine;
  const error = useSyncExternalStore(watch, () => failed.get(href) ?? '', () => '');
  const busy = useSyncExternalStore(watch, () => asked.has(href), () => false);
  useEffect(() => void look(href), [href]);
  return {kept: have, error, busy};
}

// After signing in or out nothing that was read before is right any more.
export function forgetScreens() {
  kept.clear();
  live.clear();
  rails.clear();
  tell();
}
// After writing a post: lists have to be asked for again.
export function forgetLists() {
  for (const [href, {screen}] of kept) if ('feed' in screen) kept.delete(href);
  tell();
}

// --- Posts -----------------------------------------------------------------------------------------------------

export const knownPost = (id: string): Post | undefined => posts.get(id);
export function change(id: string, patch: Partial<Post>) {
  live.set(id, {now: {...live.get(id)?.now, ...patch}, at: Date.now()});
  tell();
}
export function usePost(post: Post): Post {
  const newest = useSyncExternalStore(watch, () => live.get(post.id), () => undefined);
  return newest ? {...post, ...newest.now} : post;
}

// --- Communities -----------------------------------------------------------------------------------------------

let rooms: Community[] | null = null;
export function setRooms(list: Community[]) {
  rooms = list;
  tell();
}
export const Rooms = createContext<Community[]>([]);
export function useRooms(): Community[] {
  const first = useContext(Rooms);
  return useSyncExternalStore(watch, () => rooms, () => null) ?? first;
}

const railsAsked = new Map<string, Promise<void>>();
function lookAtRail(key: string): Promise<void> {
  const have = rails.get(key);
  if (have && have.rail.best.length && Date.now() - have.at < 5 * 60_000) return Promise.resolve();
  const running = railsAsked.get(key) ?? loadJson<Rail>(`/api/community?rail=${key}`, new AbortController().signal, TROUBLE)
    .then(rail => {
      rails.set(key, {rail, at: Date.now()});
      tell();
    })
    .catch(() => {}) // the post is complete without it
    .finally(() => railsAsked.delete(key));
  railsAsked.set(key, running);
  return running;
}
// What stands next to a post. A phone has no place for it, so there it is not asked for.
export function useRail(key: string | undefined, given?: Rail): Rail | undefined {
  const have = useSyncExternalStore(watch, () => (key ? rails.get(key)?.rail : undefined), () => undefined) ?? given;
  const there = Boolean(have);
  useEffect(() => {
    if (key && window.matchMedia('(min-width: 1000px)').matches) void lookAtRail(key);
  }, [key, there]);
  return have;
}
