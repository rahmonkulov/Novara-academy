'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, ExternalLink, Mail, MessageCircleQuestion} from 'lucide-react';
import {loadJson} from '../load-json';
import {SoftLink} from '../soft-link';
import {communityHref} from './first';
import {PostCard} from './hub/card';
import {useMe} from './me';
import {Body, Light, nowSeconds} from './parts';
import type {Corner} from './places';
import {placeKey, plural} from './rules';

// What the community adds to the page of a university: its own words at the top, and questions about it further down.

const SHOWN = 3;

export function useCorner(page: string | number | null): Corner | null {
  const [corner, setCorner] = useState<Corner | null>(null);
  const {me} = useMe();
  const key = placeKey(page);
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    loadJson<Corner>(`/api/community?corner=${key}&most=${SHOWN}`, controller.signal, '').then(setCorner).catch(() => {}); // the page is complete without it
    return () => controller.abort();
  }, [key, me?.name]);
  return corner;
}

export function OwnWords({corner, name}: {corner: Corner | null; name: string}) {
  if (!corner?.about && !corner?.apply && !corner?.contact) return null;
  return (
    <section className="own" aria-label={`What ${name} says`}>
      <Light name={name} />
      {corner.about && <Body text={corner.about} />}
      <p className="own-links">
        {corner.apply && <a className="sh-cta" href={corner.apply} target="_blank" rel="noopener noreferrer">Apply on its site <ExternalLink size={16} /></a>}
        {corner.contact && <a href={`mailto:${corner.contact}`}><Mail size={17} /> {corner.contact}</a>}
      </p>
    </section>
  );
}

export function AskAbout({corner, page, name, reddit}: {corner: Corner | null; page: string | number; name: string; reddit?: boolean}) {
  const key = placeKey(page);
  const {me} = useMe();
  if (!key) return null;
  const office = me?.offices.some(item => item.place === key);
  return (
    <section className="corner" aria-labelledby="corner-title">
      <header>
        <div>
          <h2 id="corner-title">Ask about {name}</h2>
          {corner?.open
            ? <p><Light name={name} /> reads the questions here and answers itself.</p>
            : <p>Students who study there or applied last year know what no brochure says.</p>}
        </div>
        <SoftLink className="primary" href={`/community/ask?place=${key}`}><MessageCircleQuestion size={18} /> Ask a question</SoftLink>
      </header>
      {corner && corner.posts.length > 0 && (
        <>
          {corner.posts.map(post => <PostCard key={post.id} post={post} now={nowSeconds()} withPlace={false} />)}
        </>
      )}
      <SoftLink className="more" href={communityHref(key)}>{corner && corner.count > corner.posts.length ? `All ${plural(corner.count, 'post')} in its community` : `Open the community of ${name}`} <ArrowRight size={18} /></SoftLink>
      <p className="corner-end">
        {office ? <SoftLink href={`/manage/${key}`}>Open your admin page</SoftLink> : !corner?.open && <SoftLink href={`/for-universities?place=${key}`}>Do you work at {name}? Turn on its light</SoftLink>}
        {reddit && <a href={`https://www.reddit.com/search/?q=${encodeURIComponent(`"${name}"`)}`} target="_blank" rel="noopener noreferrer">What students say on Reddit <ExternalLink size={14} /></a>}
      </p>
    </section>
  );
}
