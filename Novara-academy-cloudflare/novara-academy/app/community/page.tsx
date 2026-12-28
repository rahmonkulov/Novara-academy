import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {now} from './db';
import {CommunityFeed} from './feed';
import {parseFeed} from './feed-query';
import {readFeed} from './posts';
import {visit} from './visit';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: `Ask anyone, even the university · ${BRAND.name}`,
  description: 'Questions and answers about studying abroad, from students, and news from the universities themselves.',
};

export default async function CommunityPage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const params = new URLSearchParams(Object.entries(await searchParams).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : [])));
  const query = parseFeed(params);
  const read = await visit(async (db, reader) => {
    // My list of a visitor without an account is only in their browser, so the browser asks for it.
    const [feed, news] = await Promise.all([
      query.tab === 'mine' && !reader ? null : readFeed(db, query, reader),
      readFeed(db, {tab: 'news', most: 4}, reader),
    ]);
    return {feed, news: news.posts};
  });
  return (
    <div className="app-shell">
      <SiteHeader active="community" />
      <main className="cx-layout co">
        <CommunityFeed first={read?.feed ?? null} news={read?.news ?? []} now={now()} />
      </main>
      <SiteFooter />
    </div>
  );
}
