import {cache} from 'react';
import {hrefOf, routeOf} from '../address';
import {now} from '../db';
import {FIRST} from '../first';
import {readCommunities, type Community} from '../places';
import {readScreen, type Screen} from '../screens';
import {visit} from '../visit';
import {Hub} from './hub';

// The first screen of a visit, drawn by the server. Without an answer of the database the first communities are still
// in the list, and the browser asks again.
const ALONE: Community[] = FIRST.map(({slug: _slug, ...place}) => ({...place, members: 0, posts: 0, open: false, joined: false}));

type First = {screen: Screen | null; rooms: Community[]};
// The title of a page and the page itself both need it, and it is read once.
export const readFirst = cache(async (href: string): Promise<First> => {
  const read = await visit(async (db, reader) => {
    const [screen, rooms] = await Promise.all([readScreen(db, routeOf(href)!, reader, {rail: true}), readCommunities(db, reader)]);
    return {screen, rooms};
  });
  return read ?? {screen: null, rooms: ALONE};
});

export async function FirstPage({href}: {href: string}) {
  const {screen, rooms} = await readFirst(href);
  return <Hub href={href} screen={screen} rooms={rooms} now={now()} />;
}

export type Search = Promise<Record<string, string | string[] | undefined>>;
// The address of the page as this app writes it: without what is usual, and with what it does not know left out.
export async function hrefFrom(path: string, search?: Search): Promise<string | null> {
  const params = new URLSearchParams(Object.entries((await search) ?? {}).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])));
  const route = routeOf(`${path}?${params}`);
  return route && hrefOf(route);
}
