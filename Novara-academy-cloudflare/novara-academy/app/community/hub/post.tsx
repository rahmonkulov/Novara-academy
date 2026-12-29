'use client';
import {useEffect, useRef, useState} from 'react';
import {ArrowDown, CalendarDays, ChevronDown, Flag, MoreHorizontal, Pencil, Pin, PinOff, Plus, Reply, Trash2} from 'lucide-react';
import {BRAND} from '../../brand';
import {hostOf} from '../../site-icons';
import {SoftLink} from '../../soft-link';
import {ABROAD, communityHref, shortOf} from '../first';
import {JoinButton} from '../join';
import {act, askToSignIn, useMe} from '../me';
import {Avatar, Body, Report, Vote, Who, Window} from '../parts';
import type {Answer, Post} from '../posts';
import {LIMITS, plural, postHref, showDay} from '../rules';
import type {Rail} from '../screens';
import {CardsWait, LinkBox, PlaceIcon, PollBox, PostActions, PostMenu, PostTags, Since} from './card';
import {Empty, Trouble} from './feed';
import {BackButton, Bar, usePassed} from './frame';
import {Menu, type Choice} from './menu';
import {About} from './room';
import {change, forgetLists, knownPost, look, usePost, useRail, useRooms, useScreen} from './store';
import {usePhone, useTitle, useWay} from './way';
import {Writer} from './writer';

// One post with its answers.

const DEEPEST = 5; // replies further down stand below each other, or the lines get too short on a phone
type Order = 'best' | 'new' | 'old';
const ORDERS: Record<Order, string> = {best: 'Best', new: 'New', old: 'Old'};
type Writing = {to: string; edit: boolean}; // to: the answer or the post that someone replies to or changes

function Sure({what, onYes, onClose}: {what: string; onYes: () => Promise<void>; onClose: () => void}) {
  const [error, setError] = useState('');
  return (
    <Window open title={`Delete this ${what}?`} onClose={onClose}>
      <p>It goes for good. What others wrote below it stays.</p>
      {error && <p className="form-error" role="alert">{error}</p>}
      <p className="sure"><button type="button" className="secondary" onClick={onClose}>Keep it</button><button type="button" className="primary" onClick={() => void onYes().then(onClose).catch((problem: Error) => setError(problem.message))}>Delete it</button></p>
    </Window>
  );
}

function AnswerMenu({answer, onEdit, onDelete}: {answer: Answer; onEdit: () => void; onDelete: () => void}) {
  const {me} = useMe();
  const [reporting, setReporting] = useState(false);
  const choices: Choice[] = [
    ...(answer.mine ? [{key: 'edit', label: 'Change', icon: <Pencil size={18} />, onChoose: onEdit}] : [{key: 'report', label: 'Report', icon: <Flag size={18} />, onChoose: () => (me ? setReporting(true) : askToSignIn('Sign in to report this'))}]),
    ...(answer.mine || me?.admin ? [{key: 'delete', label: 'Delete', icon: <Trash2 size={18} />, danger: true, onChoose: onDelete}] : []),
  ];
  return (
    <>
      <Menu label="More" title="This answer" className="ic" groups={[{choices}]}><MoreHorizontal size={19} /></Menu>
      {reporting && <Report id={answer.id} onClose={() => setReporting(false)} />}
    </>
  );
}

function Answers({post, answers, hash, lit, onWrite, writing, onSend, onEdit, onDelete, onCancel}: {
  post: Post; answers: Answer[]; hash: string; lit?: string; writing: Writing | null;
  onWrite: (writing: Writing) => void; onSend: (text: string, official: boolean) => Promise<void>; onEdit: (text: string) => Promise<void>; onDelete: (id: string) => void; onCancel: () => void;
}) {
  const {now} = useWay();
  const {me} = useMe();
  const phone = usePhone();
  const [order, setOrder] = useState<Order>('best');
  // Answers that are folded to one line, with everything below them. Those that many voted down start like that.
  const [folded, setFolded] = useState(() => new Set(answers.filter(item => item.folded).map(item => item.id)));
  const children = (parent: string) => {
    const list = answers.filter(item => item.parent === parent);
    return parent || order === 'best' ? list : list.sort((a, b) => (order === 'new' ? b.created - a.created : a.created - b.created));
  };
  // A deleted answer stays as a line while others stand below it.
  const alive = (item: Answer): boolean => item.status === 'ok' || (item.status === 'held' && Boolean(item.text)) || children(item.id).some(alive);
  const under = (item: Answer): number => children(item.id).filter(alive).reduce((sum, child) => sum + 1 + under(child), 0);
  const fold = (id: string) => {
    const next = new Set(folded);
    if (!next.delete(id)) next.add(id);
    setFolded(next);
  };

  const show = (item: Answer, depth: number) => {
    const below = children(item.id).filter(alive);
    const readable = item.status === 'ok' || Boolean(item.text);
    const closed = folded.has(item.id);
    const official = item.official && readable && post.place;
    const here = writing?.to === item.id && !phone ? writing : null;
    return (
      <li key={item.id} id={item.id} className="ct" data-top={depth === 0 || undefined} data-lit={official ? true : undefined} data-closed={closed || undefined} data-here={hash === item.id || undefined} data-flat={depth > DEEPEST || undefined}>
        <div className="ct-row">
          <button type="button" className="ct-face" aria-expanded={!closed} aria-label={closed ? 'Open this answer' : 'Fold this answer and everything below it'} onClick={() => fold(item.id)}>
            {closed ? <i><Plus size={15} strokeWidth={2.4} /></i> : official ? <PlaceIcon place={post.place!} /> : <Avatar name={readable ? item.author || '?' : '?'} />}
          </button>
          <div className="ct-say">
            <header onClick={event => phone && !(event.target as HTMLElement).closest('a') && fold(item.id)}>
              {readable ? <Who post={{...item, place: post.place}} /> : <span>Deleted</span>}
              {readable && !item.official && item.author !== '' && item.author === post.author && !post.official && <span className="ct-op">{post.kind === 'question' ? 'Asked this' : 'Wrote this'}</span>}
              <Since at={item.created} now={now} />
              {item.edited > 0 && <span>changed</span>}
              {item.status === 'held' && <span className="pc-held">Waits for a check</span>}
              {closed && under(item) > 0 && <span>{plural(under(item), 'more answer')}</span>}
              {closed && item.folded && <span>Many did not find this helpful</span>}
            </header>
            {!closed && (readable ? (
              <>
                {here?.edit ? <Writer label="Your answer" button="Save" start={item.text} onSend={onEdit} onCancel={onCancel} /> : <Body text={item.text} />}
                <footer>
                  <Vote id={item.id} score={item.score} vote={item.vote} mine={item.mine} />
                  {post.status === 'ok' && <button type="button" className="act" aria-label="Reply" onClick={() => (me ? onWrite({to: item.id, edit: false}) : askToSignIn('Sign in to reply', () => onWrite({to: item.id, edit: false})))}><Reply size={17} /><span>Reply</span></button>}
                  <AnswerMenu answer={item} onEdit={() => onWrite({to: item.id, edit: true})} onDelete={() => onDelete(item.id)} />
                </footer>
                {here && !here.edit && <Writer label="Your reply" button="Reply" lit={lit} onSend={onSend} onCancel={onCancel} />}
              </>
            ) : <p className="ct-gone">This answer was deleted.</p>)}
          </div>
        </div>
        {!closed && below.length > 0 && <ol>{below.map(child => show(child, depth + 1))}</ol>}
      </li>
    );
  };

  const top = children('').filter(alive);
  return (
    <>
      <div className="ct-head">
        <h2>{post.answers ? plural(post.answers, 'answer') : post.kind === 'question' ? 'No answer yet' : 'Nobody has said anything yet'}</h2>
        {top.length > 1 && (
          <Menu label={`Order: ${ORDERS[order]}`} title="Which answers first" className="od-menu" groups={[{choices: (Object.entries(ORDERS) as [Order, string][]).map(([key, label]) => ({key, label, on: key === order, onChoose: () => setOrder(key)}))}]}>{ORDERS[order]} <ChevronDown size={16} /></Menu>
        )}
      </div>
      {top.length ? <ol className="ct-list">{top.map(item => show(item, 0))}</ol> : post.kind === 'question' && post.status === 'ok' && !post.mine && <p className="ct-none">Do you know it, or a part of it? Half an answer helps too.</p>}
    </>
  );
}

function Thread({href, hash, given, answers, rail: first, error}: {href: string; hash: string; given: Post; answers?: Answer[]; rail?: Rail; error: string}) {
  const {now, go} = useWay();
  const {me} = useMe();
  const phone = usePhone();
  const post = usePost(given);
  const place = post.place ?? ABROAD;
  const rail = useRail(place.key, first);
  const listed = useRooms().find(room => room.key === place.key);
  const [mark, passed] = usePassed<HTMLHeadingElement>();
  const [writing, setWriting] = useState<Writing | null>(null);
  const [title, setTitle] = useState('');
  const [deleting, setDeleting] = useState('');
  const [fresh, setFresh] = useState(''); // the answer that was just written
  const scrolled = useRef('');
  useTitle(`${post.title || 'Community'} · ${BRAND.name}`);

  // The address can name an answer: #a123.
  const target = fresh || hash;
  useEffect(() => {
    if (!target || !answers || scrolled.current === target) return;
    const node = document.getElementById(target);
    if (!node) return;
    scrolled.current = target;
    node.scrollIntoView({block: target === 'answers' ? 'start' : 'center'});
  }, [target, answers]);

  const office = post.place && me?.offices.find(item => item.place === post.place!.key);
  const lit = post.official && Boolean(post.place);
  const readable = Boolean(post.title);
  const about = answers?.find(item => item.id === writing?.to);
  const send = async (text: string, official: boolean) => {
    const {id} = await act<{id: string}>('answer', {post: post.id, parent: writing?.to === post.id ? undefined : writing?.to, text, official});
    change(post.id, {answers: post.answers + 1, ...(official && {answered: true})});
    setWriting(null);
    await look(href, true);
    setFresh(id);
  };
  const edit = async (text: string) => {
    await act('edit', {id: writing!.to, text, title});
    await look(href, true);
    setWriting(null);
  };
  const remove = async () => {
    await act('remove', {id: deleting});
    if (deleting !== post.id) return look(href, true);
    change(post.id, {status: 'gone'});
    forgetLists();
    go(communityHref(place.key), {replace: true, motion: 'back'});
  };
  const pin = () => void act('pin', {id: post.id, on: !post.pinned}).then(() => look(href, true)).catch(() => {});
  const canPin = Boolean(post.place) && post.status === 'ok' && (Boolean(office) || Boolean(me?.admin));
  const own: Choice[] = [
    ...(canPin ? [{key: 'pin', label: post.pinned ? 'Take down from the top' : 'Pin to the top', icon: post.pinned ? <PinOff size={19} /> : <Pin size={19} />, onChoose: pin}] : []),
    ...(post.mine ? [{key: 'edit', label: 'Change', icon: <Pencil size={19} />, onChoose: () => { setTitle(post.title); setWriting({to: post.id, edit: true}); }}] : []),
    ...(post.mine || me?.admin ? [{key: 'delete', label: 'Delete', icon: <Trash2 size={19} />, danger: true, onChoose: () => setDeleting(post.id)}] : []),
  ];
  const start = () => (me ? setWriting({to: post.id, edit: false}) : askToSignIn('Sign in to answer', () => setWriting({to: post.id, edit: false})));
  const invite = post.kind === 'question' ? 'Write an answer' : 'Say what you think';
  const next = () => {
    const tops = [...document.querySelectorAll<HTMLElement>('main > :not([style*="none"]) .ct[data-top], .ct[data-top]')].filter(node => node.offsetParent);
    const below = tops.find(node => node.getBoundingClientRect().top > 74) ?? tops[0];
    if (below) window.scrollTo({top: window.scrollY + below.getBoundingClientRect().top - 64, behavior: 'smooth'});
  };

  return (
    <div className="sc sc-post">
      <Bar left={<BackButton to={communityHref(place.key)} />} right={readable && <PostMenu post={post} more={own} />}>
        {passed
          ? <button type="button" className="bar-title" onClick={() => window.scrollTo({top: 0, behavior: 'smooth'})}>{post.title}</button>
          : <SoftLink className="bar-room" href={communityHref(place.key)}><PlaceIcon place={place} /><strong>{shortOf(place)}</strong></SoftLink>}
      </Bar>
      <div className="sc-main">
        <article className="pg" data-lit={lit || undefined}>
          <header className="pc-top pg-top">
            <span className="only-wide"><BackButton to={communityHref(place.key)} /></span>
            <SoftLink className="pc-from only-wide" href={communityHref(place.key)}><PlaceIcon place={place} /><strong>{shortOf(place)}</strong></SoftLink>
            {readable && <span className="pg-who">{!lit && post.author !== '' && <Avatar name={post.author} />}<Who post={post} /></span>}
            <Since at={post.created} now={now} />
            {post.edited > 0 && <span>changed</span>}
            {post.pinned && <span className="pc-pin"><Pin size={14} /> Pinned</span>}
            {readable && post.status === 'held' && <span className="pc-held">Waits for a check</span>}
            <span className="pc-end only-wide">{post.place && listed && !listed.joined && <JoinButton community={listed} />}{readable && <PostMenu post={post} more={own} />}</span>
          </header>
          {!readable ? <h1 ref={mark} className="ct-gone">{post.status === 'held' ? 'This post was reported. We are looking at it.' : 'This post was deleted'}</h1> : writing?.edit && writing.to === post.id && !phone ? (
            <div className="pg-edit">
              <input value={title} onChange={event => setTitle(event.target.value)} aria-label="Title" maxLength={LIMITS.title} />
              <Writer label="More about it" button="Save" start={post.text} most={LIMITS.post} onSend={edit} onCancel={() => setWriting(null)} />
            </div>
          ) : (
            <>
              <h1 ref={mark}>{post.title}</h1>
              <PostTags post={post} />
              {post.day && <p className="pc-day"><CalendarDays size={19} /> {showDay(post.day)}</p>}
              {post.text && <Body text={post.text} />}
              {post.poll && <PollBox post={post} now={now} />}
              {post.link && hostOf(post.link) && <LinkBox href={post.link} />}
            </>
          )}
          {readable && <PostActions post={post} open />}
        </article>
        <section id="answers" className="cts">
          {post.status === 'ok' && !phone && (writing && !writing.edit && writing.to === post.id
            ? <Writer label={invite} button="Answer" lit={office?.name} onSend={send} onCancel={() => setWriting(null)} />
            : <button type="button" className="ask-pill only-wide" onClick={start}>{me ? <Avatar name={me.name} /> : <span className="av av-none" />}{invite}</button>)}
          {answers ? <Answers key={answers.length ? 'some' : 'none'} post={post} answers={answers} hash={target} lit={office?.name} writing={writing} onWrite={setWriting} onSend={send} onEdit={edit} onDelete={setDeleting} onCancel={() => setWriting(null)} />
            : error ? <Trouble error={error} href={href} /> : <CardsWait count={2} />}
        </section>
      </div>
      <aside className="sc-side">
        {rail && <About rail={rail} home />}
        {rail && rail.best.some(item => item.id !== post.id) && (
          <section className="sd">
            <h2>More in {rail.room.short}</h2>
            <ul className="sd-near">{rail.best.filter(item => item.id !== post.id).slice(0, 4).map(item => <li key={item.id}><SoftLink href={postHref(item.id)}>{item.title}</SoftLink><small>{item.answers ? plural(item.answers, 'answer') : 'No answer yet'}</small></li>)}</ul>
          </section>
        )}
      </aside>
      {post.status === 'ok' && (
        <div className="say only-phone">
          <button type="button" className="ask-pill" onClick={start}>{invite}</button>
          {Boolean(answers?.length) && <button type="button" className="ic say-next" aria-label="Next answer" onClick={next}><ArrowDown size={21} /></button>}
        </div>
      )}
      {phone && writing && (
        <Window open title={writing.edit ? 'Change' : writing.to === post.id ? 'Your answer' : 'Your reply'} onClose={() => setWriting(null)} className="win-write">
          {writing.edit && writing.to === post.id && <input className="wt-title" value={title} onChange={event => setTitle(event.target.value)} aria-label="Title" maxLength={LIMITS.title} />}
          {!writing.edit && <blockquote>{about ? about.text : post.title}</blockquote>}
          <Writer
            label={writing.edit ? 'Your text' : 'Write here'}
            button={writing.edit ? 'Save' : 'Send'}
            start={writing.edit ? (about?.text ?? post.text) : ''}
            most={writing.edit && !about ? LIMITS.post : LIMITS.answer}
            lit={writing.edit ? undefined : office?.name}
            onSend={writing.edit ? edit : send}
            onCancel={() => setWriting(null)}
          />
        </Window>
      )}
      {deleting && <Sure what={deleting === post.id ? 'post' : 'answer'} onYes={remove} onClose={() => setDeleting('')} />}
    </div>
  );
}

export function PostScreen({href, id, hash}: {href: string; id: string; hash: string}) {
  const {kept, error} = useScreen(href);
  const screen = kept?.screen.at === 'post' ? kept.screen : undefined;
  const given = screen ? screen.thread?.post : knownPost(id); // what the list knew, until the rest is here
  if (given) return <Thread href={href} hash={hash} given={given} answers={screen?.thread?.answers} rail={screen?.rail} error={error} />;
  return (
    <div className="sc sc-post">
      <Bar left={<BackButton to="/community" />} title="Post" />
      <div className="sc-main">
        {screen ? <Empty title="This post is not here any more" more={['All questions', '/community']}><p>Its author deleted it, or it broke the rules.</p></Empty>
          : error ? <Trouble error={error} href={href} /> : <CardsWait count={3} />}
      </div>
    </div>
  );
}
