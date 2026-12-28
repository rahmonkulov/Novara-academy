import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {BRAND} from '../brand';
import {SoftLink} from '../soft-link';
import {now} from './db';
import {Ask, Lights, PostFeed} from './feed';
import {parseFeed} from './feed-query';
import {FIRST, communityHref, keyOf} from './first';
import {readCommunities} from './places';
import {readFeed} from './posts';
import {Shell} from './shell';
import {visit} from './visit';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: `Ask anyone, even the university · ${BRAND.name}`,
  description: 'Every university has a community here: questions and answers about studying abroad, from students, and news from the universities themselves.',
};

export default async function CommunityPage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const given = await searchParams;
  const place = keyOf(given.place);
  if (place) redirect(communityHref(place));
  const query = parseFeed(new URLSearchParams(Object.entries(given).flatMap(([key, value]) => (typeof value === 'string' ? [[key, value]] : []))));
  const read = await visit(async (db, reader) => {
    const [feed, news, communities] = await Promise.all([
      // My list of a visitor without an account is only in their browser, so the browser asks for it.
      query.tab === 'mine' && !reader ? null : readFeed(db, query, reader),
      readFeed(db, {tab: 'news', most: 4}, reader),
      readCommunities(db, reader),
    ]);
    return {feed, news: news.posts, communities};
  });
  const first = new Set(FIRST.map(item => item.key));
  const on = read?.communities.filter(item => item.open && first.has(item.key)).length ?? 0;
  return (
    <Shell
      communities={read?.communities}
      aside={
        <>
          <Lights news={read?.news ?? []} on={on} of={FIRST.length} now={now()} />
          <section className="co-rules">
            <h2>How we talk here</h2>
            <p>Say where you know it from. Leave out phone numbers and emails, because everyone can read this. Be as kind as you want others to be. <SoftLink href="/rules">All rules</SoftLink></p>
          </section>
        </>
      }
    >
      <h1 className="cm-title">Ask anyone. Even the university.</h1>
      <Ask />
      <PostFeed path="/community" first={read?.feed ?? null} now={now()} />
    </Shell>
  );
}
