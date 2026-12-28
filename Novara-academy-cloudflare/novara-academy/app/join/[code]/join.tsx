'use client';
import {useState, type FormEvent} from 'react';
import {ArrowRight, Check, Copy} from 'lucide-react';
import {askToSignIn, takeInvite, useMe} from '../../community/me';
import type {Place} from '../../community/places';
import {INVITE_DAYS, LIMITS} from '../../community/rules';
import {Preview} from '../../for-universities/claim';
import {SoftLink} from '../../soft-link';

// Someone from a university comes with a personal link, says who they are, and the light in the picture goes on.

export function CopyKey({text}: {text: string}) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className="secondary" onClick={() => void navigator.clipboard.writeText(text).then(() => setCopied(true), () => {})}>
      {copied ? <Check size={17} /> : <Copy size={17} />} {copied ? 'Copied' : 'Copy'}
    </button>
  );
}

function Late({silent}: {silent: boolean}) {
  const {me} = useMe();
  if (silent) return <p>The page did not load. Please try again in a minute. Your link still works.</p>;
  if (me?.offices.length) return <p className="fu-done">Your light is on already. <SoftLink className="sh-cta" href="/manage">Open your admin page <ArrowRight size={17} /></SoftLink></p>;
  return (
    <>
      <p>A link works once, and for {INVITE_DAYS} days. If you turned your light on with it, sign in with the key you got. If not, write to us from your office, and we send you a new one.</p>
      <div className="fu-next">
        <button type="button" className="sh-cta" onClick={() => askToSignIn('Sign in with your key', () => window.location.assign('/manage'), true)}>Sign in with your key</button>
        <SoftLink href="/contact">Write to us</SoftLink>
      </div>
    </>
  );
}

function Form({code, place, onDone}: {code: string; place: Place; onDone: (key: string) => void}) {
  const {me} = useMe();
  const [form, setForm] = useState({name: '', job: ''});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  if (me?.admin) return <p className="fu-done">This link is for {place.name}, not for you. It works once, so send it to them and do not use it up.</p>;
  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      onDone((await takeInvite({invite: code, ...form})).key ?? '');
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };
  return (
    <form className="fu-form" onSubmit={send}>
      {!me && <label><span>Your name</span><input value={form.name} onChange={event => setForm({...form, name: event.target.value})} maxLength={24} autoComplete="name" placeholder="Mei Lin" required /></label>}
      <label><span>What you do there</span><input value={form.job} onChange={event => setForm({...form, job: event.target.value})} maxLength={LIMITS.job} autoComplete="organization-title" placeholder="International admissions" required /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="sh-cta" disabled={busy}>{busy ? 'One moment…' : 'Turn the light on'}</button>
      <small>
        {me ? `You are signed in as ${me.name}. ` : 'You need no password and no Google account. '}
        When you write for the university, students see its name and what you do there, not your own name. By going on you accept the <SoftLink href="/rules">rules</SoftLink>. <SoftLink href="/privacy">What we keep about you</SoftLink>
      </small>
    </form>
  );
}

export function Join({code, place, silent}: {code: string; place: Place | null; silent: boolean}) {
  const [done, setDone] = useState<{key: string} | null>(null);
  return (
    <section className="fu">
      <div className="wrap">
        <div className="fu-text">
          <h1>{done ? 'Your light is on.' : place ? 'Turn your light on.' : 'This link no longer works.'}</h1>
          {!place ? <Late silent={silent} /> : !done ? (
            <>
              <p>This link is for {place.name}. Tell students who you are, and they see that your answers come from the university itself.</p>
              <Form code={code} place={place} onDone={key => setDone({key})} />
            </>
          ) : (
            <>
              <p>From now on you speak for {place.name} here. Your answers stand above all others.</p>
              {done.key && (
                <div className="fu-done" role="status">
                  <strong>Keep this key</strong>
                  <p className="fu-code">{done.key}</p>
                  <p>You stay signed in on this device. On another one you sign in with the key. We cannot show it to you again.</p>
                  <CopyKey text={done.key} />
                </div>
              )}
              <div className="fu-next"><SoftLink className="sh-cta" href={`/manage/${place.key}`}>Open your admin page <ArrowRight size={17} /></SoftLink></div>
            </>
          )}
        </div>
        {place && <Preview place={place} on={Boolean(done)} />}
      </div>
    </section>
  );
}
