'use client';
import {useEffect, useRef, useState} from 'react';
import {SoftLink} from '../soft-link';
import {askToSignIn, knownName, signOut, useMe} from './me';

const letterOf = (name: string) => [...name][0]?.toUpperCase() ?? '?';

// At the end of the header: "Sign in", or the first letter of the name with everything that belongs to the person.
export function AccountMenu({onOpen}: {onOpen?: () => void}) {
  const {me, loaded} = useMe();
  const [open, setOpen] = useState(false);
  const [known, setKnown] = useState<string | null>(null); // before the server has answered
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => setKnown(knownName()), []);
  useEffect(() => {
    if (!open) return;
    const away = (event: Event) => {
      if (event instanceof KeyboardEvent ? event.key === 'Escape' : !box.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
    };
  }, [open]);

  const name = me?.name ?? (loaded ? null : known);
  if (!name) return <button type="button" className="sh-link sh-enter" onClick={() => askToSignIn()}>Sign in</button>;
  const news = (me?.unread ?? 0) + (me?.waiting ?? 0);
  const close = () => setOpen(false);
  return (
    <div className="am" ref={box}>
      <button
        type="button"
        className="am-me"
        data-lit={me?.offices.length ? true : undefined}
        aria-expanded={open}
        aria-label={`${name}, your account${news ? `, ${news} new` : ''}`}
        disabled={!me}
        onClick={() => {
          setOpen(!open);
          onOpen?.();
        }}
      >
        {letterOf(name)}
        {news > 0 && <b>{news > 99 ? '99+' : news}</b>}
      </button>
      {open && me && (
        <div className="am-menu">
          <strong>{name}</strong>
          <SoftLink href="/account" onClick={close}>Answers for you{me.unread > 0 && <b className="sh-count">{me.unread}</b>}</SoftLink>
          <SoftLink href="/account#posts" onClick={close}>My posts</SoftLink>
          {me.offices.map(office => <SoftLink key={office.place} className="am-office" href={`/manage/${office.place}`} onClick={close}><i aria-hidden="true" />{office.name}</SoftLink>)}
          {me.admin && <SoftLink href="/admin" onClick={close}>Requests and reports{me.waiting > 0 && <b className="sh-count">{me.waiting}</b>}</SoftLink>}
          <SoftLink href="/account#name" onClick={close}>Name and account</SoftLink>
          <button type="button" onClick={() => { close(); void signOut(); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}
