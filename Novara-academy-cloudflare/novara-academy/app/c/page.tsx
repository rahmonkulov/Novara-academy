import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {FindCommunity} from '../community/find';
import {FIRST, FIRST_GROUPS, communityHref} from '../community/first';
import {JoinButton, Members} from '../community/join';
import {readCommunities, type Community} from '../community/places';
import {plural} from '../community/rules';
import {ALONE} from '../community/shell';
import {visit} from '../community/visit';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: `Communities of universities · ${BRAND.name}`,
  description: 'Every university has a community where students ask and answer. Hong Kong and China open first. A light shows which universities answer themselves.',
};

function Row({community}: {community: Community}) {
  const {key, short, name, city, country, website, sign, open} = community;
  return (
    <li data-on={open || undefined}>
      <SoftLink href={communityHref(key)}>
        <i aria-hidden="true" />
        <SiteIcon website={website} text={sign} />
        <span><strong>{short}</strong>{open && <span className="sr-only">, the light is on</span>}<span>{short === name ? city || country : `${name}${city && !name.includes(city) ? `, ${city}` : ''}`}</span></span>
      </SoftLink>
      {community.members > 0 && <span className="li-many"><Members community={community} /></span>}
      <JoinButton community={community} />
    </li>
  );
}

export default async function AllCommunitiesPage() {
  const all = (await visit((db, reader) => readCommunities(db, reader, true))) ?? ALONE;
  const byKey = new Map(all.map(community => [community.key, community]));
  const first = new Set(FIRST.map(place => place.key));
  const others = all.filter(community => !first.has(community.key));
  const on = all.filter(community => community.open && first.has(community.key)).length;
  return (
    <div className="home">
      <SiteHeader active="community" night />
      <main>
        <section className="li" data-night>
          <div className="wrap">
            <div className="li-top">
              <h1>{on ? 'The lights are going on.' : 'Which light goes on first?'}</h1>
              <p>Every university has a community here, and a light. The light goes on when the university joins and answers itself. Hong Kong and China open first.</p>
              <p className="li-count">{on ? `${on} of ${plural(FIRST.length, 'light')} ${on === 1 ? 'is' : 'are'} on` : `None of the ${FIRST.length} lights is on yet`}</p>
              <SoftLink className="more" href="/for-universities">Do you work at one of them? Turn its light on</SoftLink>
            </div>
            {FIRST_GROUPS.map(([label, places]) => (
              <section key={label} className="li-group" aria-label={label}>
                <h2>{label}</h2>
                <ul>{places.map(place => byKey.get(place.key)).map(community => community && <Row key={community.key} community={community} />)}</ul>
              </section>
            ))}
          </div>
        </section>
        <section className="li-more wrap" aria-labelledby="more-title">
          <div>
            <h2 id="more-title">Any other university</h2>
            <p>More than 30,000 universities have a community. Open yours and write the first post.</p>
          </div>
          <div>
            <FindCommunity />
            {others.length > 0 && <ul className="li-others">{others.map(community => <Row key={community.key} community={community} />)}</ul>}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
