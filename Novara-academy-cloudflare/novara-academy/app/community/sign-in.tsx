'use client';
import {useEffect, useRef, useState} from 'react';
import {SoftLink} from '../soft-link';
import {GOOGLE_CLIENT_ID} from './google-id';
import {closeSignIn, enter, useMe} from './me';
import {Window} from './parts';

// The window for signing in. The script of Google is loaded only when this window opens, so nobody who just reads
// the site is seen by Google.

type Google = {
  accounts: {id: {
    initialize: (options: {client_id: string; callback: (answer: {credential: string}) => void; ux_mode: 'popup'; auto_select: false}) => void;
    renderButton: (place: HTMLElement, options: Record<string, string | number>) => void;
  }};
};
const google = () => (window as unknown as {google?: Google}).google;

let script: Promise<void> | null = null;
function loadGoogle(): Promise<void> {
  script ??= new Promise<void>((resolve, reject) => {
    const tag = document.createElement('script');
    tag.src = 'https://accounts.google.com/gsi/client';
    tag.async = true;
    tag.onload = () => (google() ? resolve() : reject());
    tag.onerror = reject;
    document.head.appendChild(tag);
  }).catch(error => {
    script = null;
    throw error;
  });
  return script;
}

function Button({onCredential}: {onCredential: (credential: string) => void}) {
  const box = useRef<HTMLDivElement>(null);
  const send = useRef(onCredential);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  useEffect(() => {
    send.current = onCredential;
  });
  useEffect(() => {
    let open = true;
    loadGoogle()
      .then(() => {
        if (!open || !box.current) return;
        google()!.accounts.id.initialize({client_id: GOOGLE_CLIENT_ID, callback: ({credential}) => send.current(credential), ux_mode: 'popup', auto_select: false});
        google()!.accounts.id.renderButton(box.current, {
          type: 'standard', size: 'large', text: 'continue_with', shape: 'rectangular', logo_alignment: 'center',
          theme: document.documentElement.classList.contains('dark') ? 'filled_black' : 'outline', width: Math.min(360, box.current.clientWidth), locale: 'en',
        });
        setState('ready');
      })
      .catch(() => open && setState('failed'));
    return () => {
      open = false;
    };
  }, []);
  return (
    <>
      <div className="si-google" ref={box} aria-busy={state === 'loading'} />
      {state === 'failed' && <p className="form-error" role="alert">Google did not answer. Check your connection, turn off your ad blocker for this page and try again.</p>}
    </>
  );
}

export function SignIn() {
  const {asking} = useMe();
  const [credential, setCredential] = useState('');
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => {
    if (asking) return;
    setCredential('');
    setError('');
  }, [asking]);

  const go = async (note: string, chosen?: string) => {
    setBusy(true);
    setError('');
    try {
      const {suggestion} = await enter(note, chosen);
      if (suggestion !== undefined) {
        setCredential(note);
        setName(suggestion);
      }
    } catch (problem) {
      setError((problem as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Window open={Boolean(asking)} title={credential ? 'What should we call you?' : asking?.title ?? ''} onClose={closeSignIn}>
      {!GOOGLE_CLIENT_ID ? (
        <p>Accounts open in a few days. Until then you can read everything here, and your list stays on this device.</p>
      ) : credential ? (
        <form
          className="si"
          onSubmit={event => {
            event.preventDefault();
            void go(credential, name);
          }}
        >
          <p>Everyone sees this name next to what you write. It does not have to be your real one.</p>
          <input value={name} onChange={event => setName(event.target.value)} aria-label="Your name here" maxLength={24} autoFocus autoComplete="nickname" />
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy || name.trim().length < 2}>{busy ? 'One moment…' : 'Join'}</button>
          <small>By joining you accept the <SoftLink href="/rules" onClick={closeSignIn}>rules</SoftLink>. You have to be 13 or older.</small>
        </form>
      ) : (
        <div className="si">
          <p>Ask, answer and vote, and have My list on every device. We do not keep your email, and others only see the name you choose.</p>
          <Button onCredential={note => void go(note)} />
          {error && <p className="form-error" role="alert">{error}</p>}
          <small>Nothing happens when you press it? Some apps block Google’s window. Open this page in Chrome or Safari. <SoftLink href="/privacy" onClick={closeSignIn}>What we keep about you</SoftLink></small>
        </div>
      )}
    </Window>
  );
}
