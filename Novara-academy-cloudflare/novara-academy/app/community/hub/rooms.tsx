'use client';
import {BRAND} from '../../brand';
import {SoftLink} from '../../soft-link';
import {FindCommunity} from '../find';
import {ABROAD, FIRST, FIRST_GROUPS, communityHref} from '../first';
import {useJoined} from '../join';
import type {Community} from '../places';
import {plural} from '../rules';
import {PlaceIcon} from './card';
import {Bar, SearchButton, SideButton} from './frame';
import {RoomRow} from './home';
import {useRooms, useScreen} from './store';
import {useTitle} from './way';

// All communities: those of the reader, the ones that open first, the ones where people talk, and a way to any other.
export function RoomsScreen({href}: {href: string}) {
  const {kept} = useScreen(href);
  const listed = useRooms();
  const rooms = kept?.screen.at === 'rooms' ? kept.screen.rooms : listed;
  const joined = useJoined();
  useTitle(`Communities of universities · ${BRAND.name}`);
  const first = new Set(FIRST.map(place => place.key));
  const byKey = new Map(rooms.map(room => [room.key, room]));
  const groups: [string, Community[]][] = [
    ['Yours', rooms.filter(joined)],
    ...FIRST_GROUPS.map(([label, places]): [string, Community[]] => [label, places.map(place => byKey.get(place.key)).filter(room => room && !joined(room)) as Community[]]),
    ['People also talk about', rooms.filter(room => !first.has(room.key) && !joined(room))],
  ];
  const on = rooms.filter(room => room.open && first.has(room.key)).length;
  return (
    <div className="sc sc-rooms">
      <Bar left={<SideButton />} title="Communities" right={<SearchButton />} />
      <div className="sc-main">
        <header className="ro-top">
          <h1>Communities</h1>
          <p>Every university has one, and a light. The light goes on when the university joins and answers itself. {on ? `${on} of the first ${plural(FIRST.length, 'light')} ${on === 1 ? 'is' : 'are'} on.` : 'Hong Kong and China open first.'}</p>
          <FindCommunity />
          <SoftLink className="ro-abroad" href={communityHref(ABROAD.key)}><PlaceIcon place={ABROAD} /><span><strong>{ABROAD.name}</strong><small>Tests, money, visas, and how to choose. Not about one university</small></span></SoftLink>
        </header>
        {groups.map(([label, list]) => list.length > 0 && <section key={label} aria-label={label}><h2>{label}</h2><ul className="ro-grid">{list.map(room => <RoomRow key={room.key} room={room} />)}</ul></section>)}
        <p className="ro-end">Do you work at a university? <SoftLink href="/for-universities">Turn its light on</SoftLink></p>
      </div>
    </div>
  );
}
