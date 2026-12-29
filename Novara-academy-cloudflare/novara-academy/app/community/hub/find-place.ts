'use client';
import {DATA_VERSION, type College} from '../../colleges-lib';
import {initials, signOf} from '../../initials';
import {loadJson} from '../../load-json';
import {US_COUNTRY, WORLD_DATA_VERSION, type WorldUniversity} from '../../world-lib';
import type {Community, Place} from '../places';
import {placeKey} from '../rules';

// Finding one university out of more than 30,000. US colleges come from their own list, because that is where their
// page is; the rest of the world comes from the world list.

const place = (key: string, name: string, sign: string, country: string, website: string | null): Place => ({key, name, sign, country, website: website ?? ''});

export async function findPlaces(q: string, signal: AbortSignal, most = 8): Promise<Place[]> {
  const ask = <T,>(path: string, version: number) =>
    loadJson<{results?: T[]}>(`${path}?${new URLSearchParams({q, v: String(version)})}`, signal, '').then(body => body.results ?? []).catch(() => [] as T[]);
  const [colleges, world] = await Promise.all([ask<College>('/api/colleges', DATA_VERSION), ask<WorldUniversity>('/api/universities', WORLD_DATA_VERSION)]);
  const found = [
    ...world.map(item => ({place: place(placeKey(item.id) ?? item.id, item.name, signOf(item), [item.city, item.country].filter(Boolean).join(', '), item.website), us: item.countryCode === US_COUNTRY})),
    ...colleges.map(item => ({place: place(`us-${item.id}`, item.name, initials(item.name), `${item.city}, ${item.state}`, item.website), us: true})),
  ];
  // A US university that both lists have is shown once; one that only the world list has stays when the US list is silent.
  const known = new Set(colleges.map(item => `us-${item.id}`));
  const seen = new Set<string>();
  return found
    .filter(item => !item.us || item.place.key.startsWith('us-') || !known.size)
    .filter(item => !seen.has(item.place.key) && seen.add(item.place.key))
    .map(item => item.place)
    .slice(0, most);
}

// Those that are in the list already, which needs no request: "hku", "Hong Kong" and "baptist" all find something.
export function nearPlaces(q: string, rooms: Community[], most = 5): Community[] {
  const words = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!words.length) return [];
  const rank = (room: Community) => (room.short.toLowerCase().startsWith(words[0]) ? 0 : room.name.toLowerCase().includes(words[0]) ? 1 : 2);
  return rooms.filter(room => words.every(word => `${room.short} ${room.name} ${room.city} ${room.country}`.toLowerCase().includes(word))).sort((a, b) => rank(a) - rank(b) || b.members - a.members).slice(0, most);
}
