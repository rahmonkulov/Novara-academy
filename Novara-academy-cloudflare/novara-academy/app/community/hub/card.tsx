'use client';
import {useState} from 'react';
import {ArrowUpRight, Bookmark, CalendarDays, Check, ExternalLink, Flag, Link2, MessageSquare, MoreHorizontal, Pin, Share2} from 'lucide-react';
import {LogoMark} from '../../logo';
import {SiteIcon} from '../../site-icon';
import {hostOf} from '../../site-icons';
import {SoftLink} from '../../soft-link';
import {ABROAD, communityHref, shortOf} from '../first';
import {JoinButton} from '../join';
import {act, askToSignIn, useMe} from '../me';
import {Avatar, Flair, Light, Report, Vote, Who, share} from '../parts';
import type {Place} from '../places';
import type {Poll, Post} from '../posts';
import {KINDS, few, linkParts, personHref, plural, postHref, showDay, since} from '../rules';
import {Menu, type Choice} from './menu';
import {change, usePost, useRooms} from './store';

// One post, in a list and on its own page.

export function PlaceIcon({place}: {place: Pick<Place, 'key' | 'website' | 'sign'>}) {
  return place.key === ABROAD.key ? <span className="school-icon ab-icon" aria-hidden="true"><LogoMark /></span> : <SiteIcon website={place.website} text={place.sign} />;
}

export function Since({at, now}: {at: number; now: number}) {
  const date = new Date(at * 1000).toISOString();
  return <time dateTime={date} title={`${date.slice(0, 16).replace('T', ' ')} UTC`}>{since(at, now)}</time>;
}

export function save(post: Post) {
  const on = !post.saved;
  change(post.id, {saved: on});
  act('save', {id: post.id, on}).catch(() => change(post.id, {saved: !on}));
}

// What can be done with a post besides voting and answering. `more` are the choices that only its own page has.
export function PostMenu({post, more = []}: {post: Post; more?: Choice[]}) {
  const {me} = useMe();
  const [reporting, setReporting] = useState(false);
  const choices: Choice[] = [
    {key: 'save', label: post.saved ? 'Remove from saved' : 'Save', icon: <Bookmark size={19} fill={post.saved ? 'currentColor' : 'none'} />, onChoose: () => (me ? save(post) : askToSignIn('Sign in to save posts', () => save(post)))},
    {key: 'link', label: 'Copy the link', icon: <Link2 size={19} />, onChoose: () => void navigator.clipboard.writeText(window.location.origin + postHref(post.id)).catch(() => {})},
    ...more,
    ...(post.mine ? [] : [{key: 'report', label: 'Report', icon: <Flag size={19} />, onChoose: () => (me ? setReporting(true) : askToSignIn('Sign in to report this'))}]),
  ];
  return (
    <>
      <Menu label="More" title="This post" className="ic" groups={[{choices}]}><MoreHorizontal size={20} /></Menu>
      {reporting && <Report id={post.id} onClose={() => setReporting(false)} />}
    </>
  );
}

export function PostActions({post, open = false}: {post: Post; open?: boolean}) {
  const [copied, setCopied] = useState(false);
  return (
    <div className="pc-acts">
      <Vote id={post.id} score={post.score} vote={post.vote} mine={post.mine} />
      {open ? (
        <button type="button" className="act" aria-label={plural(post.answers, 'answer')} onClick={() => document.getElementById('answers')?.scrollIntoView({behavior: 'smooth', block: 'start'})}><MessageSquare size={18} /> {few(post.answers)}</button>
      ) : (
        <SoftLink className="act" href={`${postHref(post.id)}#answers`} aria-label={plural(post.answers, 'answer')}><MessageSquare size={18} /> {few(post.answers)}</SoftLink>
      )}
      <button
        type="button"
        className="act"
        aria-live="polite"
        onClick={() => void share(post.title, postHref(post.id)).then(done => {
          setCopied(done);
          setTimeout(() => setCopied(false), 2200);
        })}
      >
        {copied ? <Check size={18} /> : <Share2 size={17} />} {copied ? 'Link copied' : 'Share'}
      </button>
    </div>
  );
}

const left = (seconds: number) => (seconds > 86400 ? `${plural(Math.ceil(seconds / 86400), 'day')} left` : seconds > 3600 ? `${plural(Math.ceil(seconds / 3600), 'hour')} left` : 'Ends soon');

export function PollBox({post, now}: {post: Post; now: number}) {
  const {me} = useMe();
  const [error, setError] = useState('');
  const poll = post.poll!;
  const open = poll.closes > now;
  const {counts} = poll;
  const most = counts ? Math.max(...counts) : 0;
  const choose = (choice: number) => {
    setError('');
    act<Poll>('choose', {id: post.id, choice}).then(next => change(post.id, {poll: next})).catch((problem: Error) => setError(problem.message));
  };
  return (
    <div className="pl" role="group" aria-label="Poll">
      {poll.options.map((option, i) => {
        if (!counts) return <button key={option} type="button" onClick={() => (me ? choose(i) : askToSignIn('Sign in to vote', () => choose(i)))}><i aria-hidden="true" />{option}</button>;
        const share = poll.total ? Math.round((counts[i] / poll.total) * 100) : 0;
        return (
          <p key={option} data-most={(most > 0 && counts[i] === most) || undefined} style={{'--part': `${share}%`} as React.CSSProperties}>
            <span>{option}{poll.mine === i && <><Check size={16} strokeWidth={2.6} /><span className="sr-only">, your choice</span></>}</span><b>{share}%</b>
          </p>
        );
      })}
      <small>{poll.total ? plural(poll.total, 'vote') : 'No votes yet'}<span>{open ? left(poll.closes - now) : 'It is over'}</span></small>
      {error && <p className="form-error" role="alert">{error}</p>}
    </div>
  );
}

export function LinkBox({href}: {href: string}) {
  const {site, page} = linkParts(href);
  return (
    <a className="lk" href={href} target="_blank" rel="ugc nofollow noopener noreferrer">
      <ExternalLink size={18} />
      <span><strong>{site}</strong>{page && <span>{page}</span>}</span>
      <ArrowUpRight size={18} />
    </a>
  );
}

// Who and where: in a list with many communities the community, inside one the person.
export function PostTop({post, now, withPlace, children}: {post: Post; now: number; withPlace: boolean; children?: React.ReactNode}) {
  const place = post.place ?? ABROAD;
  const lit = post.official && Boolean(post.place);
  const room = useRooms().find(item => item.key === place.key);
  const [offer] = useState(!room?.joined); // the button stays after joining, so that nothing jumps
  return (
    <header className="pc-top">
      {withPlace || lit ? (
        <SoftLink className="pc-from" href={communityHref(place.key)}><PlaceIcon place={place} />{lit ? <Light name={shortOf(place)} job={post.job} /> : <strong>{shortOf(place)}</strong>}</SoftLink>
      ) : post.author ? (
        <SoftLink className="pc-from" href={personHref(post.author)}><Avatar name={post.author} /><strong>{post.author}</strong></SoftLink>
      ) : <span className="pc-from"><Who post={post} /></span>}
      <Since at={post.created} now={now} />
      {post.pinned && !withPlace && <span className="pc-pin"><Pin size={14} /> Pinned</span>}
      {post.status === 'held' && <span className="pc-held">Waits for a check</span>}
      <span className="pc-end">
        {withPlace && post.place && offer && <JoinButton community={{key: place.key, short: shortOf(place), joined: false}} />}
        {children}
      </span>
    </header>
  );
}

export function PostTags({post}: {post: Post}) {
  const news = post.kind === 'news' || post.kind === 'deadline' || post.kind === 'change';
  if (!news && !post.topic && !post.answered && post.kind !== 'poll') return null;
  return (
    <p className="pc-tags">
      {news && <span className="flair" data-topic="lit">{KINDS[post.kind]}</span>}
      {post.kind === 'poll' && <span className="flair">Poll</span>}
      {post.topic && <Flair topic={post.topic} />}
      {post.answered && !post.official && <span className="pc-answered"><i aria-hidden="true" />The university answered</span>}
    </p>
  );
}

export function PostCard({post: given, now, withPlace = true}: {post: Post; now: number; withPlace?: boolean}) {
  const post = usePost(given);
  if (post.status === 'gone') return null;
  return (
    <article className="pc" aria-labelledby={`t-${post.id}`} data-lit={(post.official && Boolean(post.place)) || undefined}>
      <PostTop post={post} now={now} withPlace={withPlace}><PostMenu post={post} /></PostTop>
      <h3 id={`t-${post.id}`}><SoftLink className="pc-link" href={postHref(post.id)}>{post.title}</SoftLink></h3>
      <PostTags post={post} />
      {post.day && <p className="pc-day"><CalendarDays size={17} /> {showDay(post.day)}</p>}
      {post.text && <p className="pc-text">{post.text}</p>}
      {post.poll && <PollBox post={post} now={now} />}
      {post.link && hostOf(post.link) && <LinkBox href={post.link} />}
      <PostActions post={post} />
    </article>
  );
}

export const CardsWait = ({count = 4}: {count?: number}) => (
  <div className="pc-wait" aria-hidden="true">{Array.from({length: count}, (_, i) => <div key={i}><i /><i /><i /><i /></div>)}</div>
);
