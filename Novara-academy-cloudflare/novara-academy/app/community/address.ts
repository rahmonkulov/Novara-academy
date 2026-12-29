// Every screen of the community by its address. Pure functions, shared by the server, the browser and the tests.
import {communityHref, keyOf} from './first';
import {LIMITS, cleanLine, isRange, isSort, isTab, isTopic, nameKey, postHref, usualSort, type Range, type Sort, type Tab, type Topic} from './rules';

export type Order = {sort: Sort; range: Range; topic: Topic | ''};
export type Show = 'posts' | 'answers' | 'saved';
export type Route =
  | ({at: 'home'; tab: Tab} & Order)
  | ({at: 'room'; key: string; own: boolean} & Order) // own: only what the university itself wrote
  | {at: 'post'; id: string}
  | {at: 'rooms'}
  | {at: 'search'; q: string; place: string; sort: Sort}
  | {at: 'write'; place: string; title: string; topic: Topic | ''}
  | {at: 'person'; name: string; show: Show}
  | {at: 'inbox'};
export type FeedRoute = Extract<Route, {at: 'home' | 'room'}>;

export const cleanSearch = (text: unknown): string => cleanLine(text).slice(0, LIMITS.search);
const SHOWS: readonly string[] = ['posts', 'answers', 'saved'];

function orderOf(params: URLSearchParams, usual: Sort): Order {
  const [sort, range, topic] = [params.get('sort'), params.get('t'), params.get('topic')];
  // ?tab=open is the address that open questions had before.
  return {sort: params.get('tab') === 'open' ? 'open' : isSort(sort) ? sort : usual, range: sort === 'top' && isRange(range) ? range : 'all', topic: isTopic(topic) ? topic : ''};
}

const decoded = (text: string): string => {
  try {
    return decodeURIComponent(text);
  } catch {
    return '';
  }
};

// '/c/hku?sort=new' → the screen. null: this page is not a part of the community.
export function routeOf(href: string): Route | null {
  const [path, query = ''] = href.split('#')[0].split('?');
  const params = new URLSearchParams(query);
  const [first = '', second = '', ...rest] = path.replace(/^\/+|\/+$/g, '').split('/');
  if (rest.length) return null;
  if (first === 'community') {
    if (!second && !params.get('q')) {
      const tab = params.get('tab');
      const chosen = isTab(tab) ? tab : 'all';
      return {at: 'home', tab: chosen, ...orderOf(params, usualSort(chosen))};
    }
    if (!second || second === 'search') {
      const sort = params.get('sort');
      return {at: 'search', q: cleanSearch(params.get('q')), place: keyOf(params.get('in')) ?? '', sort: isSort(sort) ? sort : 'hot'};
    }
    if (second === 'ask') {
      const topic = params.get('topic');
      return {at: 'write', place: keyOf(params.get('place')) ?? '', title: cleanLine(params.get('title')).slice(0, LIMITS.title), topic: isTopic(topic) ? topic : ''};
    }
    return /^p[a-z0-9]{9}$/.test(second) ? {at: 'post', id: second} : null;
  }
  if (first === 'c') {
    if (!second) return {at: 'rooms'};
    const key = keyOf(decoded(second));
    return key ? {at: 'room', key, own: params.get('tab') === 'news', ...orderOf(params, 'hot')} : null;
  }
  if (first === 'u' && nameKey(decoded(second))) {
    const show = params.get('show') ?? '';
    return {at: 'person', name: nameKey(decoded(second)), show: SHOWS.includes(show) ? (show as Show) : 'posts'};
  }
  return first === 'inbox' && !second ? {at: 'inbox'} : null;
}

// Back to the address, without what is usual. One screen has one address, so it is also its name in memory.
export function hrefOf(route: Route): string {
  const params: Record<string, string> = {};
  const order = ({sort, range, topic}: Order, usual: Sort) => {
    if (sort !== usual) params.sort = sort;
    if (sort === 'top' && range !== 'all') params.t = range;
    if (topic) params.topic = topic;
  };
  let path = '/community';
  switch (route.at) {
    case 'home':
      if (route.tab !== 'all') params.tab = route.tab;
      order(route, usualSort(route.tab));
      break;
    case 'room':
      path = communityHref(route.key);
      if (route.own) params.tab = 'news';
      order(route, 'hot');
      break;
    case 'post':
      return postHref(route.id);
    case 'rooms':
      return '/c';
    case 'search':
      path = '/community/search';
      if (route.q) params.q = route.q;
      if (route.place) params.in = communityHref(route.place).slice(3);
      if (route.sort !== 'hot') params.sort = route.sort;
      break;
    case 'write':
      path = '/community/ask';
      if (route.place) params.place = communityHref(route.place).slice(3);
      if (route.title) params.title = route.title;
      if (route.topic) params.topic = route.topic;
      break;
    case 'person':
      path = `/u/${encodeURIComponent(route.name)}`;
      if (route.show !== 'posts') params.show = route.show;
      break;
    case 'inbox':
      return '/inbox';
  }
  const query = new URLSearchParams(params).toString();
  return query ? `${path}?${query}` : path;
}
