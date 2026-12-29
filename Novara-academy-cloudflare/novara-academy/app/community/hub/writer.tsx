'use client';
import {useRef, useState, type FormEvent, type ReactNode} from 'react';
import {Bold, Italic, List, ListOrdered, TextQuote} from 'lucide-react';
import {askToSignIn, useMe} from '../me';
import {Light, TextBox} from '../parts';
import {LIMITS, hasContact} from '../rules';

// Writing: a text box with the few things that make a long text easy to read.

// Typed in the way of a keyboard, so that undo takes it back.
function type(area: HTMLTextAreaElement, from: number, to: number, text: string, chosen: [number, number]) {
  area.focus();
  area.setSelectionRange(from, to);
  if (!document.execCommand('insertText', false, text)) area.setRangeText(text, from, to, 'end');
  area.setSelectionRange(...chosen);
}
function wrap(area: HTMLTextAreaElement, mark: string) {
  const {selectionStart: from, selectionEnd: to, value} = area;
  type(area, from, to, `${mark}${value.slice(from, to)}${mark}`, [from + mark.length, to + mark.length]);
}
function lead(area: HTMLTextAreaElement, sign: (line: number) => string) {
  const {value, selectionStart, selectionEnd} = area;
  const from = value.lastIndexOf('\n', selectionStart - 1) + 1;
  const next = value.indexOf('\n', selectionEnd);
  const to = next < 0 ? value.length : next;
  const text = value.slice(from, to).split('\n').map((line, i) => sign(i) + line).join('\n');
  type(area, from, to, text, [from + text.length, from + text.length]);
}

const TOOLS: [label: string, icon: ReactNode, work: (area: HTMLTextAreaElement) => void][] = [
  ['Bold', <Bold key="b" size={18} />, area => wrap(area, '**')],
  ['Italic', <Italic key="i" size={18} />, area => wrap(area, '*')],
  ['List', <List key="l" size={19} />, area => lead(area, () => '- ')],
  ['Numbered list', <ListOrdered key="o" size={19} />, area => lead(area, i => `${i + 1}. `)],
  ['Quote', <TextQuote key="q" size={18} />, area => lead(area, () => '> ')],
];

export function Editor({value, onChange, label, placeholder, most, rows = 4, autoFocus = false}: {value: string; onChange: (text: string) => void; label: string; placeholder?: string; most: number; rows?: number; autoFocus?: boolean}) {
  const box = useRef<HTMLTextAreaElement>(null);
  return (
    <div className="ed">
      <TextBox box={box} value={value} onChange={onChange} label={label} placeholder={placeholder} most={most} rows={rows} autoFocus={autoFocus} />
      <div className="ed-tools" role="toolbar" aria-label="How the text looks">
        {TOOLS.map(([name, icon, work]) => <button key={name} type="button" aria-label={name} title={name} onPointerDown={event => event.preventDefault()} onClick={() => box.current && work(box.current)}>{icon}</button>)}
      </div>
    </div>
  );
}

export const ContactWarning = () => <p className="co-warn">This looks like a phone number, an email or a personal account. Everyone can read it, so please leave it out.</p>;

// The box for an answer, for a reply and for changing a text.
export function Writer({label, button, start = '', lit, most = LIMITS.answer, onSend, onCancel}: {
  label: string; button: string; start?: string; lit?: string; most?: number; onSend: (text: string, official: boolean) => Promise<void>; onCancel: () => void;
}) {
  const {me} = useMe();
  const [text, setText] = useState(start);
  const [official, setOfficial] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!me) return askToSignIn('Sign in to answer');
    setBusy(true);
    setError('');
    try {
      await onSend(text, Boolean(lit) && official);
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };
  return (
    <form className="wt" onSubmit={send}>
      <Editor value={text} onChange={setText} label={label} placeholder={label} most={most} rows={3} autoFocus />
      {hasContact(text) && !start && <ContactWarning />}
      {error && <p className="form-error" role="alert">{error}</p>}
      <div className="wt-do">
        {lit && <label><input type="checkbox" checked={official} onChange={event => setOfficial(event.target.checked)} /> Answer as <Light name={lit} /></label>}
        <button type="button" className="act" onClick={onCancel}>Cancel</button>
        <button type="submit" className="go" disabled={busy || (text.trim().length < LIMITS.answerMin && !start)}>{busy ? 'Sending…' : button}</button>
      </div>
    </form>
  );
}
