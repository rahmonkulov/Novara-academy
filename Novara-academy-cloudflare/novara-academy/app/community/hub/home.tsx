'use client';
import {useEffect} from 'react';
import {BRAND} from '../../brand';
import {savedPages, useSaved} from '../../site-chrome';
import {SoftLink} from '../../soft-link';
import {hrefOf, routeOf, type Route} from '../address';
import {communityHref} from '../first';
import {JoinButton, Members, useJoined} from '../join';
import {useMe} from '../me';
import type {Community} from '../places';
import {TABS, type Tab} from '../rules';
import {PlaceIcon} from './card';
import {Empty, Feed, Ideas, Order} from './feed';
import {Bar, SearchButton, SideButton} from './frame';
import {look, useRooms} from './store';
import {useSwipe} from './touch';
import {useTitle, useWay} from './way';

// The first screen: three lists next to each other. On a phone a swipe goes from one to the next.

type Home = Extract<Route, {at: 'home'}>;
const ORDER = Object.keys(TABS) as Tab[];
const hrefTo = (tab: Tab) => hrefOf(routeOf(tab === 'all' ? '/community' : `/community?tab=${tab}`)!);

function FeedTabs({tab, className}: {tab: Tab; className: string}) {
  const {go} = useWay();
  return (
    <nav className={`ft-tabs3 ${className}`} aria-label="Which posts">
      {ORDER.map(key => (
        <SoftLink
          key={key}
          href={hrefTo(key)}
          aria-current={tab === key ? 'page' : undefined}
          onChoose={() => go(hrefTo(key), {replace: true, motion: ORDER.indexOf(key) > ORDER.indexOf(tab) ? 'left' : 'right'})}
        >
          {key === 'news' && <i className="lamp" aria-hidden="true" />}{TABS[key]}
        </SoftLink>
      ))}
    </nav>
  );
}

export function RoomRow({room}: {room: Community}) {
  return (
    <li className="rr">
      <SoftLink href={communityHref(room.key)}>
        <PlaceIcon place={room} />
        <span><strong><span>{room.short}</span>{room.open && <><i className="lamp" aria-hidden="true" /><span className="sr-only">, answers here itself</span></>}</strong><small>{room.members ? <Members community={room} /> : room.city && room.city !== room.country ? `${room.city}, ${room.country}` : room.country}</small></span>
      </SoftLink>
      <JoinButton community={room} />
    </li>
  );
}

// Communities that the reader has not joined yet, those with most people first.
function Suggestions({most}: {most: number}) {
  const rooms = useRooms();
  const joined = useJoined();
  const {loaded} = useSaved();
  const list = rooms.filter(room => !(loaded ? joined(room) : room.joined)).sort((a, b) => Number(b.open) - Number(a.open) || b.members - a.members).slice(0, most);
  return list.length > 0 && <ul className="rr-list">{list.map(room => <RoomRow key={room.key} room={room} />)}</ul>;
}

function Nothing({route}: {route: Home}) {
  const {saved} = useSaved();
  if (route.sort === 'open') return <Empty title="Every question has an answer"><p>Come back later, or ask one yourself.</p></Empty>;
  if (route.tab === 'mine') {
    return saved.colleges.length + saved.universities.length
      ? <Empty title="Nothing new in your communities" more={['Find more communities', '/c']}><p>When someone writes there, you see it here.</p></Empty>
      : <Empty title="Follow the universities you think about" more={['All communities', '/c']}><p>Join their communities. What people ask there, and what the universities say, comes to this list.</p><Suggestions most={6} /></Empty>;
  }
  if (route.tab === 'news') return <Empty title="No university has posted yet" more={['Turn on the light of yours', '/for-universities']}><p>Moved deadlines, changed fees and new programmes come here straight from the universities. Do you work at one?</p></Empty>;
  if (route.topic) return <Empty title="Nobody has asked about this yet"><Ideas /></Empty>;
  return <Empty title="Nobody has asked anything yet"><p>Someone who was in your place a year ago knows the answer. For example:</p><Ideas /></Empty>;
}

export function HomeScreen({href, route}: {href: string; route: Home}) {
  const {go} = useWay();
  const {me, loaded} = useMe();
  const at = ORDER.indexOf(route.tab);
  const swipe = useSwipe(at, ORDER.length - 1, to => go(hrefTo(ORDER[to]), {replace: true, motion: to > at ? 'left' : 'right'}));
  useTitle(route.tab === 'mine' ? `Following · ${BRAND.name}` : route.tab === 'news' ? `News from universities · ${BRAND.name}` : `Ask anyone, even the university · ${BRAND.name}`);
  useEffect(() => {
    // The list of a visitor without an account is only in this browser, so the server could not draw it.
    if (route.tab === 'mine' && loaded && !me && savedPages().length) void look(href, true);
  }, [route.tab, loaded, me, href]);
  return (
    <div className="sc">
      <Bar left={<SideButton />} right={<SearchButton />}><FeedTabs tab={route.tab} className="only-phone" /></Bar>
      <div className="sc-main sc-swipe" ref={swipe}>
        <h1 className="sr-only">{TABS[route.tab]}</h1>
        <FeedTabs tab={route.tab} className="only-wide" />
        <Order route={route} />
        <Feed href={href} empty={<Nothing route={route} />} />
      </div>
      <aside className="sc-side">
        <section className="sd">
          <h2>Communities you could join</h2>
          <Suggestions most={6} />
          <SoftLink className="sd-all" href="/c">All communities</SoftLink>
        </section>
        <section className="sd">
          <h2>What the light means</h2>
          <p>A light next to a name means that the university itself wrote this. We check who is behind it. <SoftLink href="/for-universities">Do you work at one?</SoftLink></p>
        </section>
      </aside>
    </div>
  );
}
