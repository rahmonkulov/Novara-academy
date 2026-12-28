'use client';
import {useEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {ArrowBigUp, CalendarDays, Link2, Flag, X} from 'lucide-react';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';
import {act, askToSignIn, useMe} from './me';
import type {Place} from './places';
import type {Post} from './posts';
import {KINDS, TOPICS, ago, pieces, placeHref, plural, postHref, showDay} from './rules';

// What posts and answers are made of. A light means that the university itself wrote this.

export const nowSeconds = () => Math.floor(Date.now() / 1000);

export function Body({text}: {text: string}) {
  return (
    <div className="po-body">
      {text.split('\n\n').map((part, i) => (
        <p key={i}>
          {part.split('\n').map((line, j) => (
            <span key={j}>
              {j > 0 && <br />}
              {pieces(line).map((piece, k) => (piece.href ? <a key={k} href={piece.href} target="_blank" rel="ugc nofollow noopener noreferrer">{piece.text}</a> : piece.text))}
            </span>
          ))}
        </p>
      ))}
    </div>
  );
}

export function PlaceTag({place}: {place: Place}) {
  return (
    <SoftLink className="po-place" href={placeHref(place.key)}>
      <SiteIcon website={place.website} text={place.sign} />
      <span>{place.name}</span>
    </SoftLink>
  );
}

// The sign of a university that speaks for itself.
export function Light({name, job}: {name: string; job?: string}) {
  return (
    <span className="light">
      <i aria-hidden="true" />
      <span><strong>{name}</strong><span className="sr-only">, the university itself</span>{job && <em>{job}</em>}</span>
    </span>
  );
}

export function Who({post, fallback = 'Someone who left'}: {post: Pick<Post, 'official' | 'author' | 'job'> & {place?: Place | null}; fallback?: string}) {
  return post.official && post.place ? <Light name={post.place.name} job={post.job} /> : <span className="po-who">{post.author || fallback}</span>;
}

export function Time({at, now, edited}: {at: number; now: number; edited?: number}) {
  return (
    <time dateTime={new Date(at * 1000).toISOString()} title={new Date(at * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'}>
      {ago(at, now)}{edited ? ', changed' : ''}
    </time>
  );
}

export function Vote({id, score, voted, mine, wide = false}: {id: string; score: number; voted: boolean; mine: boolean; wide?: boolean}) {
  const {me} = useMe();
  const [state, setState] = useState({score, voted});
  const [problem, setProblem] = useState('');
  useEffect(() => setState({score, voted}), [score, voted]);
  const press = async () => {
    if (!me) return askToSignIn('Sign in to vote');
    const next = {voted: !state.voted, score: state.score + (state.voted ? -1 : 1)};
    setState(next);
    setProblem('');
    try {
      const answer = await act<{score: number}>('vote', {id, on: next.voted});
      setState({voted: next.voted, score: answer.score});
    } catch (error) {
      setState(state);
      setProblem((error as Error).message);
    }
  };
  return (
    <button
      type="button"
      className="vote"
      data-wide={wide || undefined}
      aria-pressed={state.voted}
      aria-label={`${plural(state.score, 'vote')}. ${state.voted ? 'Take my vote back' : 'This helps: vote for it'}`}
      title={problem || (mine ? 'Others can vote for this' : 'This helps')}
      disabled={mine}
      onClick={press}
    >
      <ArrowBigUp size={22} strokeWidth={1.8} />
      <span>{state.score}</span>
    </button>
  );
}

// A post in a list.
export function PostRow({post, now, withPlace = true}: {post: Post; now: number; withPlace?: boolean}) {
  const lit = post.official && Boolean(post.place);
  return (
    <article className="po" data-lit={lit || undefined}>
      <Vote id={post.id} score={post.score} voted={post.voted} mine={post.mine} />
      <div>
        <p className="po-top">
          {lit ? <Light name={post.place!.name} job={post.job} /> : withPlace && post.place ? <PlaceTag place={post.place} /> : null}
          {post.kind !== 'question' && <span className="po-kind">{KINDS[post.kind]}</span>}
          {post.topic && <span>{TOPICS[post.topic]}</span>}
          {post.status === 'held' && <span className="po-held">Reported, waits for a check</span>}
        </p>
        <h3><SoftLink href={postHref(post.id)}>{post.title}</SoftLink></h3>
        {post.day && <p className="po-day"><CalendarDays size={17} /> {showDay(post.day)}</p>}
        {post.text && <p className="po-text">{post.text}</p>}
        <p className="po-end">
          {!lit && <Who post={post} />}
          <Time at={post.created} now={now} />
          <SoftLink href={postHref(post.id)}>{post.answers ? plural(post.answers, 'answer') : post.kind === 'question' ? 'Answer first' : 'Say something'}</SoftLink>
          {post.answered && !lit && <span className="po-answered"><i aria-hidden="true" />The university answered</span>}
        </p>
      </div>
    </article>
  );
}

// A window over the page. The browser keeps the focus inside, and Escape closes it. It stands at the end of the page,
// so the colours of the panel with its button do not reach it.
export function Window({open, title, onClose, children}: {open: boolean; title: string; onClose: () => void; children: ReactNode}) {
  const box = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (!open || box.current?.open) return;
    box.current?.showModal();
    box.current?.focus(); // not the button for closing, which the browser would choose
  }, [open]);
  if (!open) return null;
  return createPortal(
    <dialog ref={box} className="win" tabIndex={-1} aria-label={title} onClose={onClose} onClick={event => event.target === box.current && onClose()}>
      <div>
        <header>
          <h2>{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close"><X size={20} /></button>
        </header>
        {children}
      </div>
    </dialog>,
    document.body,
  );
}

const REASONS = ['Spam or advertising', 'Rude or hurtful', 'Shows someone’s private details', 'Not true, and meant to mislead', 'Pretends to be a university or someone else'];

export function Report({id}: {id: string}) {
  const {me} = useMe();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState('');
  const [state, setState] = useState<'' | 'sending' | 'sent'>('');
  const [error, setError] = useState('');
  return (
    <>
      <button type="button" className="po-tool" onClick={() => (me ? setOpen(true) : askToSignIn('Sign in to report this'))}><Flag size={15} /> Report</button>
      <Window open={open} title={state === 'sent' ? 'Thank you' : 'What is wrong with it?'} onClose={() => setOpen(false)}>
        {state === 'sent' ? (
          <p>We look at every report. When several people report the same post, it disappears until then.</p>
        ) : (
          <form
            className="report"
            onSubmit={event => {
              event.preventDefault();
              setState('sending');
              setError('');
              act('report', {id, reason}).then(() => setState('sent')).catch((problem: Error) => {
                setState('');
                setError(problem.message);
              });
            }}
          >
            {REASONS.map(item => (
              <label key={item}><input type="radio" name="reason" value={item} checked={reason === item} onChange={() => setReason(item)} /> {item}</label>
            ))}
            {error && <p className="form-error" role="alert">{error}</p>}
            <button type="submit" className="primary" disabled={!reason || state === 'sending'}>Send the report</button>
          </form>
        )}
      </Window>
    </>
  );
}

export function Share({title}: {title: string}) {
  const [copied, setCopied] = useState(false);
  const share = async () => {
    const url = window.location.href.split('#')[0];
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({title, url}).catch(() => {});
      return;
    }
    await navigator.clipboard.writeText(url).then(() => setCopied(true), () => {});
    setTimeout(() => setCopied(false), 2500);
  };
  return <button type="button" className="po-tool" onClick={share} aria-live="polite"><Link2 size={16} /> {copied ? 'Link copied' : 'Share'}</button>;
}

// A text box that grows with its text.
export function TextBox({value, onChange, label, placeholder, most, rows = 3, autoFocus = false, onFocus}: {
  value: string; onChange: (text: string) => void; label: string; placeholder?: string; most: number; rows?: number; autoFocus?: boolean; onFocus?: () => void;
}) {
  const left = most - [...value].length;
  return (
    <span className="tb" data-text={`${value}\n`}>
      <textarea value={value} onChange={event => onChange(event.target.value)} aria-label={label} placeholder={placeholder} rows={rows} autoFocus={autoFocus} onFocus={onFocus} />
      {left < 200 && <small data-over={left < 0 || undefined}>{left < 0 ? `${-left} letters too many` : `${left} letters left`}</small>}
    </span>
  );
}
