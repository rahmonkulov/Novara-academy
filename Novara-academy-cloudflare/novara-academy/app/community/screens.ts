// What every screen of the community shows. The page that the server draws first and the screens that the browser asks
// for later come from here, so they are always the same. Server only.
import type {Route} from './address';
import {factsOf, type Facts} from './facts';
import {ABROAD, firstPlace} from './first';
import {readProfile, type Profile, type Reader} from './people';
import {findPlace, readCommunities, readCommunity, type Community, type CommunityPage, type Place} from './places';
import {readAnswersBy, readFeed, readPost, type Feed, type Said, type Thread} from './posts';
import {nameKey} from './rules';

// What stands next to the posts of a community.
export type Rail = {room: CommunityPage; facts: Facts | null; best: {id: string; title: string; answers: number}[]};
export type Screen =
  | {at: 'home'; feed: Feed}
  | {at: 'room'; rail: Rail; feed: Feed}
  | {at: 'post'; thread: Thread | null; rail?: Rail}
  | {at: 'rooms'; rooms: Community[]}
  | {at: 'search'; feed: Feed}
  | {at: 'write'; place: Place | null}
  | {at: 'person'; person: Profile | null; feed: Feed; said: Said[]}
  | {at: 'inbox'};

const NOTHING: Feed = {posts: [], more: false};

// `best`: also its best posts, which only the page of one post shows.
export async function readRail(db: D1Database, key: string, reader: Reader, best = true): Promise<Rail> {
  const [room, feed] = await Promise.all([readCommunity(db, key, reader), best ? readFeed(db, {tab: 'all', sort: 'top', place: key, most: 5}, null) : NOTHING]);
  return {room, facts: factsOf(key, new Date().toISOString().slice(0, 10)), best: feed.posts.map(({id, title, answers}) => ({id, title, answers}))};
}

// What a person wrote. What they keep for later is only for themselves: that list comes from the reader, not from the
// name in the address.
const postsOf = (db: D1Database, route: Extract<Route, {at: 'person'}>, author: string, reader: Reader, page = 0): Promise<Feed> =>
  readFeed(db, {tab: route.show === 'saved' ? 'saved' : 'by', sort: 'new', author, page}, reader);

// A list of posts, or its next page. `places` is My list of a visitor without an account; others have it in the database.
export async function readPosts(db: D1Database, route: Route, reader: Reader, page = 0, places?: string[]): Promise<Feed> {
  switch (route.at) {
    case 'home':
      return route.tab === 'mine' && !reader && !places ? NOTHING : readFeed(db, {tab: route.tab, sort: route.sort, range: route.range, topic: route.topic, page, ...(route.tab === 'mine' && !reader && {places})}, reader);
    case 'room':
      return readFeed(db, {tab: route.own ? 'news' : 'all', sort: route.sort, range: route.range, topic: route.topic, place: route.key, page}, reader);
    case 'search':
      return route.q ? readFeed(db, {tab: 'all', sort: route.sort, q: route.q, place: route.place || null, page}, reader) : NOTHING;
    case 'person': {
      const person = await readProfile(db, route.name);
      return person ? postsOf(db, route, person.id, reader, page) : NOTHING;
    }
    default:
      return NOTHING;
  }
}

// `rail`: with what stands next to a post, which only the first page of a visit needs from here.
export async function readScreen(db: D1Database, route: Route, reader: Reader, {places, rail = false}: {places?: string[]; rail?: boolean} = {}): Promise<Screen> {
  switch (route.at) {
    case 'home':
      return {at: 'home', feed: await readPosts(db, route, reader, 0, places)};
    case 'search':
      return {at: 'search', feed: await readPosts(db, route, reader)};
    case 'room': {
      const [side, feed] = await Promise.all([readRail(db, route.key, reader, false), readPosts(db, route, reader)]);
      return {at: 'room', rail: side, feed};
    }
    case 'post': {
      const thread = await readPost(db, route.id, reader);
      return {at: 'post', thread, ...(rail && thread && {rail: await readRail(db, thread.post.place?.key ?? ABROAD.key, reader).catch(() => undefined)})};
    }
    case 'rooms':
      return {at: 'rooms', rooms: await readCommunities(db, reader)};
    case 'write':
      return {at: 'write', place: route.place && route.place !== ABROAD.key ? firstPlace(route.place) ?? (await findPlace(db, route.place).catch(() => null)) : null};
    case 'person': {
      const person = nameKey(route.name) ? await readProfile(db, route.name) : null;
      if (!person) return {at: 'person', person, feed: NOTHING, said: []};
      const [feed, said] = await Promise.all([postsOf(db, route, person.id, reader), readAnswersBy(db, person.id)]);
      return {at: 'person', person, feed, said};
    }
    case 'inbox':
      return {at: 'inbox'};
  }
}
