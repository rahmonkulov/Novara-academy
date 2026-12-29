'use client';
import {useEffect, useState} from 'react';
import {Bell} from 'lucide-react';
import {SoftLink} from '../soft-link';
import {askToSignIn, knownName, signOut, useMe} from './me';
import {Notes} from './notes';
import {usePopup} from './popup';
import {personHref, plural} from './rules';

const letterOf = (name: string) => [...name][0]?.toUpperCase() ?? '?';

// The bell, for people with an account: who answered them, and what their universities say.
export function NoteBell({onOpen}: {onOpen?: () => void}) {
  const {me} = useMe();
  const {open, setOpen, box} = usePopup();
  if (!me) return null;
  const close = () => setOpen(false);
  return (
    <div className="am" ref={box}>
      <button
        type="button"
        className="sh-icon am-bell"
        aria-expanded={open}
        aria-label={me.unread ? `${me.unread} new for you` : 'What is new for you'}
        onClick={() => {
          setOpen(!open);
          onOpen?.();
        }}
      >
        <Bell size={19} />
        {me.unread > 0 && !open && <b>{me.unread > 99 ? '99+' : me.unread}</b>}
      </button>
      {open && (
        <div className="am-menu am-notes">
          <strong>For you</strong>
          <Notes most={8} onGo={close} />
          <SoftLink href="/inbox" onClick={close}>See all</SoftLink>
        </div>
      )}
    </div>
  );
}

// At the end of the header: "Sign in", or the first letter of the name with everything that belongs to the person.
export function AccountMenu({onOpen}: {onOpen?: () => void}) {
  const {me, loaded} = useMe();
  const {open, setOpen, box} = usePopup();
  const [known, setKnown] = useState<string | null>(null); // before the server has answered
  useEffect(() => setKnown(knownName()), []);

  const name = me?.name ?? (loaded ? null : known);
  if (!name) return <button type="button" className="sh-link sh-enter" onClick={() => askToSignIn()}>Sign in</button>;
  const news = me?.waiting ?? 0;
  const close = () => setOpen(false);
  return (
    <div className="am" ref={box}>
      <button
        type="button"
        className="am-me"
        data-lit={me?.offices.length ? true : undefined}
        aria-expanded={open}
        aria-label={`${name}, your account${news ? `, ${news} waiting` : ''}`}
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
          <strong>{name}<span>{plural(me.points, 'point')}</span></strong>
          <SoftLink href={personHref(name)} onClick={close}>My page</SoftLink>
          <SoftLink href={`${personHref(name)}?show=saved`} onClick={close}>Saved posts</SoftLink>
          {me.offices.map(office => <SoftLink key={office.place} className="am-office" href={`/manage/${office.place}`} onClick={close}><i aria-hidden="true" />{office.name}</SoftLink>)}
          {me.admin && <SoftLink href="/admin" onClick={close}>Manage Novara{me.waiting > 0 && <b className="sh-count">{me.waiting}</b>}</SoftLink>}
          <SoftLink href="/account#name" onClick={close}>Name and account</SoftLink>
          <button type="button" onClick={() => { close(); void signOut(); }}>Sign out</button>
        </div>
      )}
    </div>
  );
}
