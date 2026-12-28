import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {SiteFooter} from '../../site-footer';
import {SiteHeader} from '../../site-header';
import {keyOf} from '../first';
import {findPlace, readCommunities} from '../places';
import {LIMITS, cleanLine, isTopic} from '../rules';
import {visit} from '../visit';
import {AskForm} from './ask-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: `Write a post · ${BRAND.name}`, robots: {index: false}};

export default async function AskPage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const params = await searchParams;
  const key = keyOf(params.place);
  const read = await visit(async (db, reader) => {
    const [place, communities] = await Promise.all([key ? findPlace(db, key).catch(() => null) : null, readCommunities(db, reader)]);
    return {place, joined: communities.filter(community => community.joined)};
  });
  return (
    <div className="app-shell">
      <SiteHeader active="community" />
      <main className="cx-layout co">
        <AskForm place={read?.place ?? null} joined={read?.joined ?? []} title={cleanLine(params.title).slice(0, LIMITS.title)} topic={isTopic(params.topic) ? params.topic : ''} />
      </main>
      <SiteFooter />
    </div>
  );
}
