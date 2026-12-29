'use client';
import {useEffect, useRef, useState, type CSSProperties} from 'react';
import {ArrowRight, Check, ChevronRight, ExternalLink, Info, Link2, Mail, MoreHorizontal, Plus} from 'lucide-react';
import {BRAND} from '../../brand';
import {hostOf, iconUrl} from '../../site-icons';
import {SoftLink} from '../../soft-link';
import {type Route} from '../address';
import {ABROAD, communityHref, firstOf, firstPlace, shortOf} from '../first';
import {JoinButton, Members} from '../join';
import {Body, Window} from '../parts';
import type {Community} from '../places';
import {placeHref, plural} from '../rules';
import type {Rail} from '../screens';
import {PlaceIcon} from './card';
import {Empty, Feed, Ideas, Order, Trouble} from './feed';
import {BackButton, Bar, SearchButton, usePassed, useWriteHref} from './frame';
import {Menu} from './menu';
import {useRooms, useScreen} from './store';
import {goTo, useTitle} from './way';

// The community of one university.

// Its color is the one that its own sign has most of. So each community looks like itself, and nobody has to choose
// colors for 30,000 universities.
const tones = new Map<string, string>();
function toneOf(image: HTMLImageElement): string {
  const [size, canvas] = [24, document.createElement('canvas')];
  canvas.width = canvas.height = size;
  const paper = canvas.getContext('2d', {willReadFrequently: true});
  if (!paper) return '';
  paper.drawImage(image, 0, 0, size, size);
  const {data} = paper.getImageData(0, 0, size, size);
  const bins = Array.from({length: 18}, () => ({weight: 0, x: 0, y: 0, s: 0, l: 0}));
  for (let i = 0; i < data.length; i += 4) {
    const [r, g, b, a] = [data[i] / 255, data[i + 1] / 255, data[i + 2] / 255, data[i + 3] / 255];
    const [high, low] = [Math.max(r, g, b), Math.min(r, g, b)];
    const [l, d] = [(high + low) / 2, high - low];
    const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1));
    if (a < 0.6 || s < 0.25 || l < 0.08 || l > 0.9) continue;
    const hue = 60 * (high === r ? ((g - b) / d + 6) % 6 : high === g ? (b - r) / d + 2 : (r - g) / d + 4);
    const bin = bins[Math.floor(hue / 20) % 18];
    const weight = s * a * (hue > 14 && hue < 76 ? 0.15 : 1); // dark orange and yellow are brown: any other color is better
    bin.weight += weight;
    bin.x += Math.cos((hue * Math.PI) / 180) * weight;
    bin.y += Math.sin((hue * Math.PI) / 180) * weight;
    bin.s += s * weight;
    bin.l += l * weight;
  }
  const best = bins.reduce((a, b) => (b.weight > a.weight ? b : a));
  if (best.weight < 4) return '';
  const hue = (Math.atan2(best.y, best.x) * 180) / Math.PI;
  return `hsl(${Math.round((hue + 360) % 360)} ${Math.round(Math.max(0.5, Math.min(0.72, best.s / best.weight)) * 100)}% ${Math.round(Math.max(0.24, Math.min(0.38, best.l / best.weight)) * 100)}%)`;
}
function useTone(website: string): string | undefined {
  const host = hostOf(website);
  const [tone, setTone] = useState(() => tones.get(host));
  useEffect(() => {
    if (!host) return;
    if (tones.has(host)) return setTone(tones.get(host));
    const image = new Image();
    image.onload = () => {
      tones.set(host, toneOf(image));
      setTone(tones.get(host));
    };
    image.src = iconUrl(host);
    return () => {
      image.onload = null;
    };
  }, [host]);
  return tone || undefined;
}

const RULES: [string, string][] = [
  ['Be kind', 'No insults, and no jokes about someone’s scores, country or money.'],
  ['Say where you know it from', '“I got in with 6.5” and “I read that 6.5 is enough” are two different answers.'],
  ['Keep private things private', 'No phone numbers, emails or passport numbers. Everyone can read this.'],
  ['Do not sell anything', 'No advertising, no paid essays, no agents.'],
  ['Do not help anyone cheat', 'No forged papers, no exam answers, no essays written for others.'],
];
export const RulesBox = () => (
  <section>
    <h3>Rules</h3>
    {RULES.map(([title, text]) => <details key={title}><summary>{title}<ChevronRight size={16} /></summary><p>{text}</p></details>)}
    <SoftLink className="sd-all" href="/rules">All rules</SoftLink>
  </section>
);

const ABOUT_ABROAD = 'For questions that are not about one university: tests, money, visas, moving, and how to choose.';

// Everything about a community in one place: on the right of a computer, behind a button on a phone.
export function About({rail: {room, facts}, home = false}: {rail: Rail; home?: boolean}) {
  const {key, short, open, about, apply, contact, jobs} = room;
  if (key === ABROAD.key) return <div className="sd sd-about"><h2>{room.name}</h2><p>{ABOUT_ABROAD}</p><RulesBox /></div>;
  return (
    <div className="sd sd-about">
      {home ? (
        <header><SoftLink href={communityHref(key)}><PlaceIcon place={room} /><span><strong>{short}</strong><small><Members community={room} /></small></span></SoftLink><JoinButton community={room} /></header>
      ) : <h2>{room.name}</h2>}
      {about ? <Body text={about} /> : !home && <p>Ask about admission, money, visas and life there. Students answer, and so does the university when its light is on.</p>}
      {!home && <dl className="sd-count"><div><dd>{room.members}</dd><dt>{room.members === 1 ? 'member' : 'members'}</dt></div><div><dd>{room.posts}</dd><dt>{room.posts === 1 ? 'post' : 'posts'}</dt></div></dl>}
      <section className="sd-light" data-on={open || undefined}>
        <h3><i aria-hidden="true" />{open ? 'The light is on' : 'The light is off'}</h3>
        {open ? <p>{short} answers here itself{jobs.length > 0 && <>: {jobs.join(', ')}</>}. We checked who is behind it.</p>
          : <p>{short} has not joined yet, so students answer. <SoftLink href={`/for-universities?place=${key}`}>Do you work there?</SoftLink></p>}
        {(apply || contact) && (
          <p className="sd-links">
            {apply && <a href={apply} target="_blank" rel="noopener noreferrer">Apply on its site <ExternalLink size={15} /></a>}
            {contact && <a href={`mailto:${contact}`}><Mail size={16} /> {contact}</a>}
          </p>
        )}
      </section>
      <section>
        <h3>{facts ? 'Before you apply' : 'Prices and chances'}</h3>
        {facts && <dl className="sd-facts">{facts.rows.map(([label, value, note]) => <div key={label}><dt>{label}</dt><dd>{value}{note && <small>{note}</small>}</dd></div>)}</dl>}
        {facts && <p className="sd-small">{facts.intake}. Checked on its own pages in {facts.checked}.</p>}
        <SoftLink className="sd-all" href={placeHref(key)}>{facts ? 'Prices, scholarships, chances' : `Open the page of ${short}`}</SoftLink>
      </section>
      {!home && <RulesBox />}
    </div>
  );
}

// On a phone the most useful facts stand above the posts, in a row that moves sideways.
function Highlights({rail: {room, facts}}: {rail: Rail}) {
  if (!facts?.rows.length) return null;
  return (
    <div className="hl only-phone" data-sideways="">
      {facts.rows.map(([label, value, note]) => <SoftLink key={label} href={placeHref(room.key)}><small>{label}</small><strong>{value}</strong>{note && <span>{note}</span>}</SoftLink>)}
    </div>
  );
}

export function RoomScreen({href, route}: {href: string; route: Extract<Route, {at: 'room'}>}) {
  const {kept, error} = useScreen(href);
  const listed = useRooms().find(room => room.key === route.key);
  const rail = kept?.screen.at === 'room' ? kept.screen.rail : undefined;
  // Before the answer is there: what the list on the left knows already.
  const place = route.key === ABROAD.key ? ABROAD : firstPlace(route.key);
  const room: Community | undefined = rail?.room ?? listed ?? (place ? {...place, short: shortOf(place), city: firstOf(place.key)?.city ?? '', members: 0, posts: 0, open: false, joined: false} : undefined);
  const write = useWriteHref();
  const tone = useTone(room?.website ?? '');
  const [mark, passed] = usePassed<HTMLHeadingElement>();
  const [about, setAbout] = useState(false);
  const [copied, setCopied] = useState(false);
  const top = useRef<HTMLElement>(null);
  useTitle(room ? `${room.short}: questions, answers and news · ${BRAND.name}` : `Community · ${BRAND.name}`);
  if (!room) {
    return (
      <div className="sc">
        <Bar left={<BackButton to="/c" />} title="Community" />
        <div className="sc-main">{error ? <Trouble error={error} href={href} /> : <div className="cx-skeleton rm-wait" aria-busy="true" />}</div>
      </div>
    );
  }
  const general = room.key === ABROAD.key;
  const menu = (
    <Menu
      label="More"
      title={room.short}
      className="ic"
      groups={[{choices: [
        {key: 'about', label: `About ${room.short}`, icon: <Info size={19} />, onChoose: () => (window.matchMedia('(min-width: 1000px)').matches ? goTo(general ? '/rules' : placeHref(room.key)) : setAbout(true))},
        {key: 'link', label: copied ? 'Link copied' : 'Copy the link', icon: copied ? <Check size={19} /> : <Link2 size={19} />, onChoose: () => void navigator.clipboard.writeText(window.location.origin + communityHref(room.key)).then(() => setCopied(true), () => {})},
        ...(general ? [] : [{key: 'page', label: 'Prices, scholarships, chances', icon: <ArrowRight size={19} />, onChoose: () => goTo(placeHref(room.key))}]),
      ]}]}
    >
      <MoreHorizontal size={21} />
    </Menu>
  );
  return (
    <div className="sc sc-room" style={{'--tone': tone} as CSSProperties}>
      <Bar left={<BackButton to="/c" />} title={room.short} shown={passed} right={<><SearchButton place={room.key} />{menu}</>} />
      <header className="rm" ref={top}>
        <div className="rm-sky" aria-hidden="true" />
        <PlaceIcon place={room} />
        <div className="rm-name">
          <h1 ref={mark}>{room.short}</h1>
          <p>
            {room.short !== room.name && <span>{room.name}</span>}
            {!general && <span>{room.city && room.city !== room.country ? `${room.city}, ${room.country}` : room.country}</span>}
            {general ? <span>{plural(room.posts, 'post')}</span> : <span><Members community={room} /></span>}
          </p>
        </div>
        <div className="rm-do">
          <SoftLink className="rm-new only-wide" href={write}><Plus size={19} /> Create a post</SoftLink>
          {!general && <JoinButton community={room} />}
          <span className="only-wide">{menu}</span>
        </div>
        <button type="button" className="rm-about only-phone" onClick={() => setAbout(true)}>{general ? ABOUT_ABROAD : room.open ? `${room.short} answers here itself.` : 'About the community, and its rules'} <ChevronRight size={16} /></button>
      </header>
      <div className="sc-main">
        {rail && <Highlights rail={rail} />}
        <Order route={route} own={room.open ? room.short : undefined} />
        <Feed
          href={href}
          withPlace={false}
          empty={route.sort === 'open' ? <Empty title="Every question has an answer"><p>Come back later, or ask one yourself.</p></Empty>
            : route.own ? <Empty title={`${room.short} has not posted yet`} />
            : <Empty title={route.topic ? 'Nobody has asked about this yet' : general ? 'Be the first to ask' : `Be the first to ask about ${room.short}`}><p>Someone who was in your place a year ago knows the answer. For example:</p><Ideas place={general ? '' : room.key} /></Empty>}
        />
      </div>
      <aside className="sc-side">{rail ? <About rail={rail} /> : <div className="cx-skeleton rm-wait" />}</aside>
      {rail && <Window open={about} title={`About ${room.short}`} onClose={() => setAbout(false)} className="win-about"><About rail={rail} /></Window>}
    </div>
  );
}
