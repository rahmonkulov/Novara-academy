'use client';
import {useEffect, useState} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowLeft} from 'lucide-react';
import {SiteIcon} from '../../site-icon';
import {SoftLink} from '../../soft-link';
import {communityHref, shortOf} from '../first';
import {act, askToSignIn, useMe} from '../me';
import {TextBox} from '../parts';
import {PlacePicker} from '../place-picker';
import type {Community, Place} from '../places';
import {LIMITS, TOPICS, hasContact, postHref, type Topic} from '../rules';

// What someone typed stays in this browser until it is posted, also when they leave the page to sign in.
const DRAFT = 'novara-draft';
type Draft = {title: string; text: string};

export function AskForm({place: given, joined, title: givenTitle, topic: givenTopic}: {place: Place | null; joined: Community[]; title: string; topic: Topic | ''}) {
  const router = useRouter();
  const {me, loaded} = useMe();
  const [kind, setKind] = useState<'question' | 'talk'>('question');
  const [place, setPlace] = useState(given);
  const [title, setTitle] = useState(givenTitle);
  const [text, setText] = useState('');
  const [topic, setTopic] = useState<Topic | ''>(givenTopic);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    try {
      const draft = JSON.parse(sessionStorage.getItem(DRAFT) ?? 'null') as Draft | null;
      if (draft && !givenTitle) {
        setTitle(draft.title);
        setText(draft.text);
      }
    } catch {
      // No draft.
    }
  }, [givenTitle]);
  useEffect(() => {
    try {
      if (title || text) sessionStorage.setItem(DRAFT, JSON.stringify({title, text} satisfies Draft));
    } catch {
      // The form works without keeping a draft.
    }
  }, [title, text]);

  const send = async () => {
    if (!me) return askToSignIn(kind === 'question' ? 'Sign in to ask' : 'Sign in to post');
    setBusy(true);
    setError('');
    try {
      const {id} = await act<{id: string}>('post', {kind, place: place?.key, title, text, topic});
      try {
        sessionStorage.removeItem(DRAFT);
      } catch {
        // It goes when the tab closes.
      }
      router.push(postHref(id));
    } catch (problem) {
      setError((problem as Error).message);
      setBusy(false);
    }
  };
  const letters = [...title.trim()].length;

  return (
    <>
      <SoftLink className="quiet cx-back" href={given ? communityHref(given.key) : '/community'}><ArrowLeft size={16} /> {given ? shortOf(given) : 'Community'}</SoftLink>
      <h1 className="co-title">{kind === 'question' ? 'What do you want to know?' : 'What do you want to tell others?'}</h1>
      <div className="co-grid">
        <form
          className="co-form"
          onSubmit={event => {
            event.preventDefault();
            void send();
          }}
        >
          <div className="dl-only" role="group" aria-label="What is it?">
            <button type="button" aria-pressed={kind === 'question'} onClick={() => setKind('question')}>A question</button>
            <button type="button" aria-pressed={kind === 'talk'} onClick={() => setKind('talk')}>Something to discuss</button>
          </div>
          <div className="co-field">
            <span>Which community? <em>Leave this empty if it is not about one university</em></span>
            {!place && joined.length > 0 && (
              <div className="ask-yours">
                {joined.slice(0, 8).map(community => <button key={community.key} type="button" className="cx-chip" onClick={() => setPlace(community)}><SiteIcon website={community.website} text={community.sign} />{community.short}</button>)}
              </div>
            )}
            <PlacePicker value={place} onChange={setPlace} label="Which community?" placeholder={joined.length ? 'Or type a university' : 'Type a university'} />
          </div>
          <label className="co-field">
            <span>{kind === 'question' ? 'Your question' : 'Title'}</span>
            <input value={title} onChange={event => setTitle(event.target.value)} maxLength={LIMITS.title} placeholder={kind === 'question' ? 'Is IELTS 6.5 enough for Computer Science?' : 'How I chose between two offers'} />
          </label>
          <div className="co-field">
            <span>{kind === 'question' ? 'What others should know to answer' : 'Your text'} {kind === 'question' && <em>Your grades, the programme, what you already found</em>}</span>
            <TextBox value={text} onChange={setText} label="More about it" most={LIMITS.post} rows={5} />
          </div>
          {hasContact(`${title} ${text}`) && <p className="co-warn">This looks like a phone number, an email or a personal account. Everyone can read your post, so please leave it out.</p>}
          <fieldset className="co-field co-topics">
            <legend>What is it about?</legend>
            {(Object.entries(TOPICS) as [Topic, string][]).map(([key, label]) => (
              <button key={key} type="button" className={`cx-chip${topic === key ? ' cx-chip-active' : ''}`} aria-pressed={topic === key} onClick={() => setTopic(topic === key ? '' : key)}>{label}</button>
            ))}
          </fieldset>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button type="submit" className="primary" disabled={busy || !loaded || letters < LIMITS.titleMin}>{busy ? 'Posting…' : me || !loaded ? 'Post it' : 'Sign in and post it'}</button>
        </form>
        <aside>
          <section className="co-rules">
            <h2>Questions that get answers</h2>
            <p>Name the programme and the year. “Is 6.5 enough?” is hard to answer. “Is IELTS 6.5 enough for Economics at HKU in 2027?” is easy.</p>
            <p>Say what you already read. Then nobody repeats it to you.</p>
            <p>If you choose a university that has its light on, it sees your question itself.</p>
            <p><SoftLink href="/rules">The rules, on one page</SoftLink></p>
          </section>
        </aside>
      </div>
    </>
  );
}
