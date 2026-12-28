'use client';
import {useCallback, useEffect, useRef, useState, type FormEvent} from 'react';
import {BRAND} from '../brand';
import {firstPlace} from '../community/first';
import {act} from '../community/me';
import {TextBox, Time} from '../community/parts';
import {PlacePicker} from '../community/place-picker';
import type {Desk, Place} from '../community/places';
import {INVITE_DAYS, LIMITS, isEmail, placeHref, sameUniversity} from '../community/rules';
import {hostOf} from '../site-icons';
import {SoftLink} from '../soft-link';
import {LINK, gmailWith, readLetter, usualLetter, type Letter} from './letter';

// Inviting a university: the owner chooses it, reads the email, and Gmail opens with the personal link in it.

const FROM = 'novara-from'; // which Gmail account sends, remembered on this device
const EMPTY: Letter = {email: '', subject: '', text: ''};

export function InviteForm({name, onMade}: {name: string; onMade: () => void}) {
  const [place, setPlace] = useState<Place | null>(null);
  const [letter, setLetter] = useState(EMPTY);
  const [from, setFrom] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [opened, setOpened] = useState('');
  const form = useRef<HTMLFormElement>(null);

  const open = useCallback(() => {
    const ready = readLetter(window.location.hash);
    if (!ready) return;
    setPlace(firstPlace(ready.place));
    setLetter({email: ready.email, subject: ready.subject, text: ready.text});
    if (ready.from) setFrom(ready.from);
    setOpened('');
    setError('');
    setTimeout(() => form.current?.closest('section')?.scrollIntoView({block: 'start'}), 60);
  }, []);
  useEffect(() => {
    try {
      setFrom(localStorage.getItem(FROM) ?? '');
    } catch {
      // private mode: the field stays empty
    }
    open();
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [open]);

  const choose = (next: Place | null) => {
    setPlace(next);
    setOpened('');
    setLetter(next ? {email: '', ...usualLetter(next, name)} : EMPTY);
  };
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!place) return;
    if (!letter.text.includes(LINK)) return setError(`Keep ${LINK} in the text. It becomes the link of the university.`);
    if (/\[(?!personal link\])[^\]]+\]/.test(letter.text)) return setError('Something in [brackets] still waits for your own words.');
    setBusy(true);
    setError('');
    const tab = window.open('', '_blank'); // now, because browsers allow it only right after a click
    try {
      const {path} = await act<{path: string}>('invite', {place: place.key, email: letter.email});
      const url = gmailWith(letter, BRAND.url + path, from.trim());
      if (tab) {
        tab.opener = null;
        tab.location.href = url;
      }
      setOpened(url);
      try {
        localStorage.setItem(FROM, from.trim());
      } catch {
        // private mode: asked again next time
      }
      onMade();
    } catch (problem) {
      tab?.close();
      setError((problem as Error).message);
    }
    setBusy(false);
  };

  const host = place && hostOf(place.website);
  return (
    <form className="co-form" ref={form} onSubmit={send}>
      <div className="co-field"><span>University</span><PlacePicker value={place} onChange={choose} label="University" /></div>
      {place && (
        <>
          <label className="co-field">
            <span>Address of the office <em>From the website of the university{host && <>, <a href={place.website} target="_blank" rel="noreferrer">{host}</a></>}</em></span>
            <input type="email" value={letter.email} onChange={event => setLetter({...letter, email: event.target.value})} maxLength={LIMITS.email} required />
          </label>
          {isEmail(letter.email.trim()) && !sameUniversity(letter.email.trim(), place.website) && <p className="co-warn">This address does not belong to {host || 'the website of the university'}. Whoever gets the link can speak for the university, so check it again.</p>}
          <label className="co-field"><span>Subject</span><input value={letter.subject} onChange={event => setLetter({...letter, subject: event.target.value})} maxLength={LIMITS.title} required /></label>
          <div className="co-field"><span>Email <em>{LINK} becomes their link</em></span><TextBox value={letter.text} onChange={text => setLetter({...letter, text})} label="Email" most={LIMITS.post} rows={12} /></div>
          <label className="co-field"><span>Your Gmail address <em>The account that sends it</em></span><input type="email" value={from} onChange={event => setFrom(event.target.value)} maxLength={LIMITS.email} autoComplete="email" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          {opened && <p className="of-done" role="status">The email is in Gmail. Read it once more and press Send there. <a href={opened} target="_blank" rel="noreferrer">Nothing opened?</a></p>}
          <button type="submit" className="primary" disabled={busy}>{busy ? 'One moment…' : 'Open it in Gmail'}</button>
        </>
      )}
    </form>
  );
}

export function Invitations({list, now, onTakeBack}: {list: Desk['invites']; now: number; onTakeBack: (row: Desk['invites'][number]) => void}) {
  if (!list.length) return null;
  return (
    <ul className="of-people ad-sent">
      {list.map(row => (
        <li key={row.place + row.email} data-lit={row.used >= row.created || undefined}>
          <strong><SoftLink href={placeHref(row.place)}>{row.university}</SoftLink></strong>
          <span>{row.email}, <Time at={row.created} now={now} /></span>
          {row.used >= row.created ? <span className="ad-state">Turned the light on <Time at={row.used} now={now} /></span>
            : row.created < now - INVITE_DAYS * 86400 ? <span className="ad-state">The link is too old</span>
            : <span className="ad-state">No answer yet <button type="button" className="inline-link" onClick={() => onTakeBack(row)}>Stop the link</button></span>}
        </li>
      ))}
    </ul>
  );
}
