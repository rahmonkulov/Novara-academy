'use client';
import {useState} from 'react';
import {act} from '../community/me';
import {TextBox} from '../community/parts';
import {LIMITS} from '../community/rules';

export function Letter() {
  const [text, setText] = useState('');
  const [email, setEmail] = useState('');
  const [state, setState] = useState<'' | 'sending' | 'sent'>('');
  const [error, setError] = useState('');
  if (state === 'sent') return <p className="of-done" role="status">Thank you, we have your message.{email && ` We answer to ${email}.`}</p>;
  return (
    <form
      className="co-form"
      onSubmit={event => {
        event.preventDefault();
        setState('sending');
        setError('');
        act('message', {text, email}).then(() => setState('sent')).catch((problem: Error) => {
          setError(problem.message);
          setState('');
        });
      }}
    >
      <div className="co-field"><span>Your message</span><TextBox value={text} onChange={setText} label="Your message" most={LIMITS.message} rows={6} /></div>
      <label className="co-field"><span>Your email <em>Only if you want an answer</em></span><input type="email" value={email} onChange={event => setEmail(event.target.value)} maxLength={LIMITS.email} autoComplete="email" /></label>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button type="submit" className="primary" disabled={state === 'sending' || text.trim().length < 5}>{state === 'sending' ? 'Sending…' : 'Send'}</button>
    </form>
  );
}
