import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {BRAND} from '../../brand';
import {now} from '../../community/db';
import {factsOf} from '../../community/facts';
import {Ask, PostFeed} from '../../community/feed';
import {parseFeed} from '../../community/feed-query';
import {communityHref, keyOf} from '../../community/first';
import {JoinButton, Members} from '../../community/join';
import {FactsPanel, LightPanel} from '../../community/panel';
import {readCommunities, readCommunity} from '../../community/places';
import {readFeed} from '../../community/posts';
import {placeHref, plural} from '../../community/rules';
import {Shell} from '../../community/shell';
import {visit} from '../../community/visit';
import {SiteIcon} from '../../site-icon';
import {SoftLink} from '../../soft-link';

// The community of one university.
export const dynamic = 'force-dynamic';
type Props = {params: Promise<{place: string}>; searchParams: Promise<Record<string, string | string[] | undefined>>};

const addressOf = async (params: Props['params']): Promise<string> => decodeURIComponent((await params).place);

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const key = keyOf(await addressOf(params));
  const community = key && (await visit((db, reader) => readCommunity(db, key, reader)));
  if (!community) return {title: `Community · ${BRAND.name}`, robots: {index: false}};
  return {
    title: `${community.short}: questions, answers and news · ${BRAND.name}`,
    description: `Ask about ${community.name}: admission, money, visas and life there. Students answer, and so does the university when its light is on.`,
    alternates: {canonical: communityHref(community.key)},
  };
}

export default async function OneCommunityPage({params, searchParams}: Props) {
  const [address, given] = [await addressOf(params), await searchParams];
  const key = keyOf(address);
  if (key && communityHref(key) !== `/c/${address}`) redirect(communityHref(key)); // each community has one address
  const search = parseFeed(new URLSearchParams(Object.entries(given).flatMap(([name, value]) => (typeof value === 'string' ? [[name, value]] : []))));
  const query = {...search, tab: search.tab === 'mine' ? ('all' as const) : search.tab};
  const read = key && (await visit(async (db, reader) => {
    const [community, communities, feed] = await Promise.all([readCommunity(db, key, reader), readCommunities(db, reader), readFeed(db, {...query, place: key}, reader)]);
    return {community, communities, feed};
  }));
  if (!read) {
    return (
      <Shell>
        <div className="co-none co-lost">
          <h1>{key ? 'This community did not load' : 'There is no such community'}</h1>
          <p>{key ? 'Something went wrong on our side, or the university is not in our list any more. Please open the page again in a minute.' : 'Every university has one. Look for yours in the list.'}</p>
          <SoftLink className="more" href="/c">All communities</SoftLink>
        </div>
      </Shell>
    );
  }
  const {community, communities, feed} = read;
  const room = {key: community.key, short: community.short, open: community.open};
  return (
    <Shell
      communities={communities}
      current={community.key}
      aside={<><LightPanel community={community} /><FactsPanel community={community} facts={factsOf(community.key, new Date().toISOString().slice(0, 10))} /></>}
    >
      <header className="ch">
        <SiteIcon website={community.website} text={community.sign} />
        <div>
          <h1>{community.short}</h1>
          <p>
            {community.short !== community.name && <SoftLink href={placeHref(community.key)}>{community.name}</SoftLink>}
            <span>{community.city && community.city !== community.country ? `${community.city}, ${community.country}` : community.country}</span>
            <span><Members community={community} /></span>
            {community.posts > 0 && <span>{plural(community.posts, 'post')}</span>}
          </p>
        </div>
        <JoinButton community={community} />
      </header>
      <Ask room={room} />
      <PostFeed key={community.key} path={communityHref(community.key)} room={room} first={feed} now={now()} />
    </Shell>
  );
}
