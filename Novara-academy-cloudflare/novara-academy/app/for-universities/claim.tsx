'use client';
import {useState, type FormEvent} from 'react';
import {ArrowBigDown, ArrowBigUp, ArrowRight, Check} from 'lucide-react';
import {communityHref} from '../community/first';
import {act, askToSignIn, refresh, useMe} from '../community/me';
import {Light} from '../community/parts';
import {PlacePicker} from '../community/place-picker';
import type {Claimed, Place} from '../community/places';
import {LIMITS} from '../community/rules';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';

// The first screen for universities. Choosing a university turns on the light in the picture on the right, and the
// request for its page is written in the same place.

export function Preview({place, on = Boolean(place)}: {place: Place | null; on?: boolean}) {
  return (
    <figure className="fu-view" data-on={on || undefined}>
      <div className="fu-ask">
        <span className="vote" aria-hidden="true"><span><ArrowBigUp size={21} strokeWidth={1.8} /></span><span>24</span><span><ArrowBigDown size={21} strokeWidth={1.8} /></span></span>
        <div><strong>What do you look for in a personal statement?</strong><span>A student asks</span></div>
      </div>
      <div className="fu-answer">
        {place ? <SiteIcon key={place.key} website={place.website} text={place.sign} /> : <span className="school-icon" aria-hidden="true" />}
        <div>
          <Light name={place?.name ?? 'Your university'} job="Your office" />
          <p>Your answer stands here, above all others. A student who reads it knows that it comes from you.</p>
        </div>
      </div>
      <figcaption>How your answers look on Novara. An example.</figcaption>
    </figure>
  );
}

function Request({place}: {place: Place}) {
  const {me} = useMe();
  const [form, setForm] = useState({name: '', job: '', email: ''});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const waiting = me?.claims.find(claim => claim.place === place.key && claim.status === 'waiting');
  const refused = me?.claims.some(claim => claim.place === place.key && claim.status === 'no');

  if (me?.offices.some(office => office.place === place.key)) return <p className="fu-done"><Light name="Your light is on" /> <SoftLink className="sh-cta" href={`/manage/${place.key}`}>Open your admin page <ArrowRight size={17} /></SoftLink></p>;
  if (waiting) {
    return (
      <div className="fu-done" role="status">
        <strong><Check size={20} /> We have your request</strong>
        {waiting.byGoogle
          ? <p>Google confirmed that {waiting.email} is yours. We read your request and turn on your light. You see it here, next time you open this page.</p>
          : <><p>We write to {waiting.email}. Reply to that email with this code, and your light goes on:</p><p className="fu-code">{waiting.code}</p></>}
      </div>
    );
  }
  if (!me) {
    return (
      <div className="fu-next">
        <button type="button" className="sh-cta" onClick={() => askToSignIn('Sign in to claim the page')}>Claim this page <ArrowRight size={17} /></button>
        <SoftLink href={communityHref(place.key)}>See your community as it is now</SoftLink>
        <p>You sign in with Google. No Google account? <SoftLink href="/contact">Write to us</SoftLink> from your office, and we send you a personal link.</p>
      </div>
    );
  }
  const send = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError('');
    try {
      await act<Claimed>('claim', {place: place.key, ...form});
      await refresh();
    } catch (problem) {
      setError((problem as Error).message);
    }
    setBusy(false);
  };
  const field = (key: keyof typeof form, label: string, most: number, type: string, complete: string, placeholder: string) => (
    <label><span>{label}</span><input type={type} value={form[key]} onChange={event => setForm({...form, [key]: event.target.value})} maxLength={most} autoComplete={complete} placeholder={placeholder} required /></label>
  );
  return (
    <form className="fu-form" onSubmit={send}>
      {refused && <p>Last time we could not confirm that you work there. Please use an office address of the university.</p>}
      {field('name', 'Your full name', LIMITS.person, 'text', 'name', 'Mei Lin')}
      {field('job', 'What you do there', LIMITS.job, 'text', 'organization-title', 'International admissions')}
      {field('email', 'Your work email', LIMITS.email, 'email', 'email', 'name@university.edu')}
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="sh-cta" disabled={busy}>{busy ? 'Sending…' : 'Ask for the page'}</button>
      <small>Only we see your name and email. Students see the university and what you do there.</small>
    </form>
  );
}

export function ClaimPage({start}: {start: Place | null}) {
  const [place, setPlace] = useState(start);
  return (
    <section className="fu">
      <div className="wrap">
        <div className="fu-text">
          <h1>Turn your light on.</h1>
          <p>Students from everywhere look up universities here and ask questions about them. Yours already has a page and a community. Claim them, and answer students yourself.</p>
          <div className="fu-pick">
            <span>Where do you work?</span>
            <PlacePicker value={place} onChange={setPlace} label="Where do you work?" placeholder="Type your university" />
          </div>
          {place && <Request key={place.key} place={place} />}
        </div>
        <Preview place={place} />
      </div>
    </section>
  );
}
