import {ArrowRight, ExternalLink, Mail} from 'lucide-react';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';
import type {Facts} from './facts';
import {communityHref} from './first';
import {JoinButton, Members} from './join';
import {Body} from './parts';
import type {Community, CommunityPage} from './places';
import {placeHref} from './rules';

// What stands on the right of a community: whether the university itself is here, and the facts from its page.

export function LightPanel({community}: {community: CommunityPage}) {
  const {key, short, open, about, apply, contact, jobs} = community;
  return (
    <section className="rp" data-on={open || undefined}>
      <h2><i aria-hidden="true" />{open ? 'The light is on' : 'The light is off'}</h2>
      {open
        ? <p>{short} answers here itself{jobs.length > 0 && <>: {jobs.join(', ')}</>}. We checked who is behind it.</p>
        : <p>{short} has not joined yet. Until then students answer, and you see who says what.</p>}
      {about && <Body text={about} />}
      {(apply || contact) && (
        <p className="rp-links">
          {apply && <a href={apply} target="_blank" rel="noopener noreferrer">Apply on its site <ExternalLink size={15} /></a>}
          {contact && <a href={`mailto:${contact}`}><Mail size={16} /> {contact}</a>}
        </p>
      )}
      {!open && <SoftLink className="more" href={`/for-universities?place=${key}`}>Do you work at {short}? <ArrowRight size={17} /></SoftLink>}
    </section>
  );
}

export function FactsPanel({community, facts}: {community: Community; facts: Facts | null}) {
  return (
    <section className="co-rules rp-facts">
      <h2>{facts ? 'Before you apply' : 'Prices and chances'}</h2>
      {facts ? (
        <>
          <dl>{facts.rows.map(([label, value, note]) => <div key={label}><dt>{label}</dt><dd>{value}{note && <span>{note}</span>}</dd></div>)}</dl>
          <p>{facts.intake}. Checked on its own pages in {facts.checked}.</p>
        </>
      ) : <p>What we know about {community.name} from official data is on its page.</p>}
      <SoftLink className="more" href={placeHref(community.key)}>{facts ? 'Prices, scholarships, chances' : 'Open its page'} <ArrowRight size={17} /></SoftLink>
    </section>
  );
}

// The community of a post, next to the post.
export function HomePanel({community}: {community: Community}) {
  return (
    <section className="rp-home">
      <SoftLink href={communityHref(community.key)}>
        <SiteIcon website={community.website} text={community.sign} />
        <span><strong>{community.short}</strong><Members community={community} /></span>
      </SoftLink>
      <JoinButton community={community} />
    </section>
  );
}
