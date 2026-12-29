'use client';
import {useEffect, useRef, useState, type CSSProperties, type PointerEvent, type ReactNode, type Ref} from 'react';
import {createPortal} from 'react-dom';
import {ArrowBigDown, ArrowBigUp, X} from 'lucide-react';
import {SoftLink} from '../soft-link';
import {shortOf} from './first';
import {blocksOf, inlineOf} from './format';
import {change} from './hub/store';
import {keep} from './hub/touch';
import {act, askToSignIn, useMe} from './me';
import type {Place} from './places';
import type {Post, Voted} from './posts';
import {TOPICS, ago, few, nameKey, personHref, plural, shown, type Topic} from './rules';

// What posts and answers are made of. A light means that the university itself wrote this.

export const nowSeconds = () => Math.floor(Date.now() / 1000);

function Line({text}: {text: string}) {
  return inlineOf(text).map((part, i) =>
    part.href ? <a key={i} href={part.href} target="_blank" rel="ugc nofollow noopener noreferrer">{part.text}</a>
      : part.bold ? <strong key={i}>{part.text}</strong>
      : part.italic ? <em key={i}>{part.text}</em>
      : part.text);
}
const Lines = ({lines}: {lines: string[]}) => lines.map((line, i) => <span key={i}>{i > 0 && <br />}<Line text={line} /></span>);

export function Body({text}: {text: string}) {
  return (
    <div className="po-body">
      {blocksOf(text).map((block, i) => {
        if (block.kind === 'list') {
          const items = block.items.map((item, j) => <li key={j}><Line text={item} /></li>);
          return block.ordered ? <ol key={i}>{items}</ol> : <ul key={i}>{items}</ul>;
        }
        return block.kind === 'quote' ? <blockquote key={i}><Lines lines={block.lines} /></blockquote> : <p key={i}><Lines lines={block.lines} /></p>;
      })}
    </div>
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
  if (post.official && post.place) return <Light name={shortOf(post.place)} job={post.job} />;
  return post.author ? <SoftLink className="po-who" href={personHref(post.author)}>{post.author}</SoftLink> : <span className="po-who">{fallback}</span>;
}

// The first letter of a name, in a color that this name always has.
export function Avatar({name, className = ''}: {name: string; className?: string}) {
  let sum = 7;
  for (const letter of nameKey(name)) sum = (sum * 31 + letter.codePointAt(0)!) % 360;
  return <span className={`av ${className}`} style={{'--hue': sum} as CSSProperties} aria-hidden="true">{[...name][0]?.toUpperCase() ?? '?'}</span>;
}

export const Flair = ({topic}: {topic: Topic}) => <span className="flair" data-topic={topic}>{TOPICS[topic]}</span>;

export function Time({at, now, edited}: {at: number; now: number; edited?: number}) {
  return (
    <time dateTime={new Date(at * 1000).toISOString()} title={new Date(at * 1000).toISOString().slice(0, 16).replace('T', ' ') + ' UTC'}>
      {ago(at, now)}{edited ? ', changed' : ''}
    </time>
  );
}

// Up means that it helps, down that it does not. Pressing the same arrow again takes the vote back. The number changes
// at once; when the server says no, it goes back.
export function Vote({id, score, vote, mine}: {id: string; score: number; vote: Voted; mine: boolean}) {
  const {me} = useMe();
  const [own, setOwn] = useState<{score: number; vote: Voted} | null>(null); // for answers, which are in no list
  const [problem, setProblem] = useState('');
  const [moved, setMoved] = useState(false);
  const post = id.startsWith('p');
  const now = own ?? {score, vote};
  useEffect(() => setOwn(null), [score, vote]);
  const set = (next: {score: number; vote: Voted}) => (post ? change(id, next) : setOwn(next));
  const cast = async (pressed: 1 | -1) => {
    const next: Voted = now.vote === pressed ? 0 : pressed;
    set({vote: next, score: shown(now.score + next - now.vote)});
    setProblem('');
    setMoved(true);
    navigator.vibrate?.(8);
    try {
      set({vote: next, ...(await act<{score: number}>('vote', {id, value: next}))});
    } catch (error) {
      set(now);
      setProblem((error as Error).message);
    }
  };
  const arrow = (value: 1 | -1, label: string, hint: string, icon: ReactNode) => (
    <button
      type="button"
      aria-pressed={now.vote === value}
      aria-label={label}
      title={problem || (mine ? 'Others can vote for this' : hint)}
      disabled={mine}
      onClick={() => (me ? void cast(value) : askToSignIn('Sign in to vote', () => void cast(value)))}
    >
      {icon}
    </button>
  );
  return (
    <span className="vt" data-vote={now.vote || undefined} data-moved={moved || undefined} role="group" aria-label={plural(now.score, 'point')}>
      {arrow(1, 'Vote up', 'This helps', <ArrowBigUp size={20} strokeWidth={1.8} />)}
      <span key={now.score} aria-hidden="true">{few(now.score)}</span>
      {arrow(-1, 'Vote down', 'This does not help', <ArrowBigDown size={20} strokeWidth={1.8} />)}
    </span>
  );
}

// A sheet that comes from below on a phone can be pulled down again.
const held = (head: HTMLElement | null) => head?.addEventListener('touchmove', keep, {passive: false});
function usePullDown(onClose: () => void) {
  const from = useRef<number | null>(null);
  const box = (event: PointerEvent) => (event.currentTarget as HTMLElement).closest('dialog')!;
  return {
    ref: held,
    onPointerDown: (event: PointerEvent) => {
      if (event.pointerType === 'mouse' || (event.target as HTMLElement).closest('button,a,input') || !matchMedia('(max-width: 760px)').matches) return;
      from.current = event.clientY;
      event.currentTarget.setPointerCapture(event.pointerId);
    },
    onPointerMove: (event: PointerEvent) => {
      if (from.current === null) return;
      Object.assign(box(event).style, {transition: 'none', translate: `0 ${Math.max(0, event.clientY - from.current)}px`});
    },
    onPointerUp: (event: PointerEvent) => {
      if (from.current === null) return;
      const far = event.clientY - from.current > 90;
      from.current = null;
      Object.assign(box(event).style, {transition: '', translate: far ? '0 100%' : ''});
      if (far) setTimeout(onClose, 160);
    },
    onPointerCancel: (event: PointerEvent) => {
      from.current = null;
      Object.assign(box(event).style, {transition: '', translate: ''});
    },
  };
}

// A window over the page; on a phone it comes from below. The browser keeps the focus inside, and Escape closes it. It
// stands at the end of the page, so the colours of the panel with its button do not reach it.
export function Window({open, title, onClose, children, className = ''}: {open: boolean; title: string; onClose: () => void; children: ReactNode; className?: string}) {
  const box = useRef<HTMLDialogElement>(null);
  const pull = usePullDown(onClose);
  useEffect(() => {
    if (!open || box.current?.open) return;
    box.current?.showModal();
    box.current?.focus(); // not the button for closing, which the browser would choose
  }, [open]);
  if (!open) return null;
  return createPortal(
    <dialog ref={box} className={`win ${className}`} tabIndex={-1} aria-label={title} onClose={onClose} onClick={event => event.target === box.current && onClose()}>
      <div>
        <header {...pull}>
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

export function Report({id, onClose}: {id: string; onClose: () => void}) {
  const [reason, setReason] = useState('');
  const [state, setState] = useState<'' | 'sending' | 'sent'>('');
  const [error, setError] = useState('');
  return (
    <Window open title={state === 'sent' ? 'Thank you' : 'What is wrong with it?'} onClose={onClose}>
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
  );
}

// true: the link was copied, and the button can say so.
export async function share(title: string, path: string): Promise<boolean> {
  const url = window.location.origin + path;
  if (navigator.share && matchMedia('(pointer: coarse)').matches) {
    await navigator.share({title, url}).catch(() => {});
    return false;
  }
  return navigator.clipboard.writeText(url).then(() => true, () => false);
}

// A text box that grows with its text.
export function TextBox({value, onChange, label, placeholder, most, rows = 3, autoFocus = false, box}: {
  value: string; onChange: (text: string) => void; label: string; placeholder?: string; most: number; rows?: number; autoFocus?: boolean; box?: Ref<HTMLTextAreaElement>;
}) {
  const left = most - [...value].length;
  return (
    <span className="tb" data-text={`${value}\n`}>
      <textarea ref={box} value={value} onChange={event => onChange(event.target.value)} aria-label={label} placeholder={placeholder} rows={rows} autoFocus={autoFocus} />
      {left < 200 && <small data-over={left < 0 || undefined}>{left < 0 ? `${-left} letters too many` : `${left} letters left`}</small>}
    </span>
  );
}
