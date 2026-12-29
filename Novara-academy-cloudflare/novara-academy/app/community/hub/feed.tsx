'use client';
import {useEffect, useRef, type ReactNode} from 'react';
import {ArrowRight, ChevronDown, Clock, Flame, HelpCircle, LayoutList, Rows3, TrendingUp} from 'lucide-react';
import {SoftLink} from '../../soft-link';
import {hrefOf, type FeedRoute} from '../address';
import {IDEAS, IDEAS_HERE, askHref} from '../ideas';
import type {Post} from '../posts';
import {RANGES, SORTS, TOPICS, type Range, type Sort, type Topic} from '../rules';
import {CardsWait, PostCard} from './card';
import {Menu, type Choice} from './menu';
import {look, more, useScreen} from './store';
import {usePull} from './touch';
import {useWay} from './way';

// A list of posts, and the row that sorts it.

const SORT_ICONS: Record<Sort, ReactNode> = {hot: <Flame size={18} />, new: <Clock size={18} />, top: <TrendingUp size={18} />, open: <HelpCircle size={18} />};
const VIEW = 'novara-view'; // layout.tsx reads it before the page is drawn

function setCompact(on: boolean) {
  document.documentElement.classList.toggle('compact', on);
  try {
    if (on) localStorage.setItem(VIEW, 'compact');
    else localStorage.removeItem(VIEW);
  } catch {
    // Without storage the choice holds for this page.
  }
}

export function SortMenu({sort, range, onSort, onRange, view = false}: {sort: Sort; range?: Range; onSort: (sort: Sort) => void; onRange?: (range: Range) => void; view?: boolean}) {
  const sorts: Choice[] = (Object.entries(SORTS) as [Sort, string][]).map(([key, label]) => ({key, label, icon: SORT_ICONS[key], on: key === sort, onChoose: () => onSort(key)}));
  const compact = typeof document !== 'undefined' && document.documentElement.classList.contains('compact');
  return (
    <>
      <Menu
        label={`Order: ${SORTS[sort]}`}
        title="Order"
        className="od-menu"
        groups={[{choices: sorts}, ...(view ? [{title: 'How posts look', choices: [
          {key: 'cards', label: 'Cards', icon: <LayoutList size={18} />, on: !compact, onChoose: () => setCompact(false)},
          {key: 'compact', label: 'Only titles', icon: <Rows3 size={18} />, on: compact, onChoose: () => setCompact(true)},
        ]}] : [])]}
      >
        {SORT_ICONS[sort]} {SORTS[sort]} <ChevronDown size={16} />
      </Menu>
      {sort === 'top' && range && onRange && (
        <Menu label={`From: ${RANGES[range]}`} title="The best of" className="od-menu" groups={[{choices: (Object.entries(RANGES) as [Range, string][]).map(([key, label]) => ({key, label, on: key === range, onChoose: () => onRange(key)}))}]}>
          {RANGES[range]} <ChevronDown size={16} />
        </Menu>
      )}
    </>
  );
}

// One row: the order, then the topics. In the community of a university that is here also what it wrote itself.
export function Order({route, own}: {route: FeedRoute; own?: string}) {
  const {go} = useWay();
  const change = (patch: Partial<{sort: Sort; range: Range; topic: Topic | ''; own: boolean}>) => void go(hrefOf({...route, ...patch} as FeedRoute), {replace: true});
  return (
    <div className="od" data-sideways="">
      <SortMenu sort={route.sort} range={route.range} view onSort={sort => change({sort})} onRange={range => change({range})} />
      <Menu label={`Topic: ${route.topic ? TOPICS[route.topic] : 'all'}`} title="Topic" className="od-menu only-wide" groups={[{choices: [
        {key: 'all', label: 'All topics', on: !route.topic, onChoose: () => change({topic: ''})},
        ...(Object.entries(TOPICS) as [Topic, string][]).map(([key, label]) => ({key, label, icon: <i className="dot" data-topic={key} aria-hidden="true" />, on: route.topic === key, onChoose: () => change({topic: key})})),
      ]}]}>{route.topic ? <><i className="dot" data-topic={route.topic} aria-hidden="true" />{TOPICS[route.topic]}</> : 'All topics'} <ChevronDown size={16} /></Menu>
      {own && route.at === 'room' && <button type="button" className="od-chip" aria-pressed={route.own} onClick={() => change({own: !route.own})}><i className="lamp" aria-hidden="true" />From {own}</button>}
      {(Object.entries(TOPICS) as [Topic, string][]).map(([key, label]) => (
        <button key={key} type="button" className="od-chip only-phone" data-topic={key} aria-pressed={route.topic === key} onClick={() => change({topic: route.topic === key ? '' : key})}>{label}</button>
      ))}
    </div>
  );
}

export function Trouble({error, href}: {error: string; href: string}) {
  return <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => void look(href, true)}>Try again</button></div>;
}

// More posts come before the reader is at the end.
function End({href, state}: {href: string; state: '' | 'loading' | 'failed'}) {
  const mark = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!mark.current || state === 'failed') return;
    const eye = new IntersectionObserver(([entry]) => entry.isIntersecting && void more(href), {rootMargin: '900px'});
    eye.observe(mark.current);
    return () => eye.disconnect();
  }, [href, state]);
  if (state === 'failed') return <p className="fd-end">The next posts did not load. <button type="button" className="inline-link" onClick={() => void more(href)}>Try again</button></p>;
  return <div ref={mark}><CardsWait count={2} /></div>;
}

export function Feed({href, withPlace = true, empty, pull = true}: {href: string; withPlace?: boolean; empty: ReactNode; pull?: boolean}) {
  const {now} = useWay();
  const {kept, error, busy} = useScreen(href);
  const list = usePull(() => (pull ? look(href, true) : Promise.resolve()));
  const posts: Post[] | undefined = kept && 'feed' in kept.screen ? kept.screen.feed.posts : undefined;
  const last = kept && 'feed' in kept.screen ? !kept.screen.feed.more : true;
  return (
    <div className="fd" ref={list} aria-busy={busy || undefined}>
      <span className="fd-lamp" aria-hidden="true"><i /></span>
      {!posts ? (error ? <Trouble error={error} href={href} /> : <CardsWait />) : !posts.length ? empty : (
        <>
          {posts.map(post => <PostCard key={post.id} post={post} now={now} withPlace={withPlace} />)}
          {last ? posts.length > 5 && <p className="fd-end">You have seen everything here.</p> : <End href={href} state={kept!.more} />}
        </>
      )}
    </div>
  );
}

export const Ideas = ({place = ''}: {place?: string}) => (
  <ul className="co-ideas">{(place ? IDEAS_HERE : IDEAS).map(([title, topic]) => <li key={title}><SoftLink href={askHref(title, topic, place)}>{title}</SoftLink></li>)}</ul>
);

export function Empty({title, children, more: next}: {title: string; children?: ReactNode; more?: [label: string, href: string]}) {
  return (
    <div className="co-none">
      <h2>{title}</h2>
      {children}
      {next && <SoftLink className="more" href={next[1]}>{next[0]} <ArrowRight size={18} /></SoftLink>}
    </div>
  );
}
