'use client';
import {MessagesSquare, HelpCircle, LayoutList, Users} from 'lucide-react';
import {usePathname, useSearchParams} from 'next/navigation';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';
import {parseFeed, tabHref} from './feed-query';
import {FIRST_GROUPS, communityHref} from './first';
import {useJoined} from './join';
import type {Community} from './places';
import {TABS, type Tab} from './rules';

// The list on the left of every page of the community. On a phone it is one row that moves sideways.

const SIGNS: Record<Tab, React.ReactNode> = {
  all: <LayoutList size={18} />,
  mine: <Users size={18} />,
  news: <i className="lamp" aria-hidden="true" />,
  open: <HelpCircle size={18} />,
};

function Row({community, current}: {community: Community; current?: string}) {
  return (
    <li>
      <SoftLink href={communityHref(community.key)} aria-current={current === community.key ? 'page' : undefined} title={community.name}>
        <SiteIcon website={community.website} text={community.sign} />
        <span>{community.short}</span>
        {community.open && <><i className="lamp" aria-hidden="true" /><span className="sr-only">, answers here itself</span></>}
      </SoftLink>
    </li>
  );
}

export function Side({communities, current}: {communities: Community[]; current?: string}) {
  const path = usePathname();
  const params = useSearchParams();
  const tab = path === '/community' ? parseFeed(new URLSearchParams(params.toString())).tab : null;
  const isJoined = useJoined();
  const yours = communities.filter(isJoined);
  const byKey = new Map(communities.map(community => [community.key, community]));
  const groups = FIRST_GROUPS.map(([label, places]) => [label, places.map(place => byKey.get(place.key)).filter(community => community && !isJoined(community)) as Community[]] as const);
  return (
    <nav className="cs" aria-label="Communities">
      <ul className="cs-tabs">
        {(Object.entries(TABS) as [Tab, string][]).map(([key, label]) => (
          <li key={key}>
            <SoftLink
              href={tabHref(key)}
              aria-current={tab === key ? 'page' : undefined}
              onChoose={() => {
                if (path !== '/community') return false;
                window.history.pushState(null, '', tabHref(key)); // the list in the middle follows the address
                window.scrollTo({top: 0});
                return true;
              }}
            >
              {SIGNS[key]}<span>{label}</span>
            </SoftLink>
          </li>
        ))}
      </ul>
      {yours.length > 0 && <><h2>Yours</h2><ul>{yours.map(community => <Row key={community.key} community={community} current={current} />)}</ul></>}
      {groups.map(([label, list]) => list.length > 0 && (
        <div key={label}><h2>{label}</h2><ul>{list.map(community => <Row key={community.key} community={community} current={current} />)}</ul></div>
      ))}
      <SoftLink className="cs-all" href="/c" aria-current={path === '/c' ? 'page' : undefined}><MessagesSquare size={18} /><span>All communities</span></SoftLink>
    </nav>
  );
}
