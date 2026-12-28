import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {SiteFooter} from '../../site-footer';
import {SiteHeader} from '../../site-header';
import {SoftLink} from '../../soft-link';
import {now} from '../db';
import {readFeed, readPost} from '../posts';
import {visit} from '../visit';
import {ThreadView} from './thread';

export const dynamic = 'force-dynamic';
type Props = {params: Promise<{id: string}>};

// `undefined`: the database did not answer. `null`: there is no such post.
const threadOf = async (params: Props['params']) => {
  const {id} = await params;
  const found = await visit(async (db, reader) => {
    const thread = await readPost(db, id, reader);
    if (!thread) return {thread, near: []};
    const {place, topic} = thread.post;
    const near = await readFeed(db, place ? {tab: 'popular', place: place.key, most: 5} : {tab: 'popular', topic, most: 5}, reader);
    return {thread, near: near.posts.filter(post => post.id !== id).slice(0, 4)};
  });
  return found ?? undefined;
};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {id} = await params;
  const thread = await visit((db, reader) => readPost(db, id, reader));
  if (!thread || !thread.post.title) return {title: `Community · ${BRAND.name}`, robots: {index: false}};
  const {title, text, place} = thread.post;
  return {
    title: `${title} · ${BRAND.name}`,
    description: (text || (place ? `A question about ${place.name}, answered by students and the university.` : 'Answered by students and universities.')).replace(/\s+/g, ' ').slice(0, 160),
    alternates: {canonical: `/community/${id}`},
  };
}

export default async function PostPage({params}: Props) {
  const found = await threadOf(params);
  return (
    <div className="app-shell">
      <SiteHeader active="community" />
      <main className="cx-layout co">
        {found?.thread ? <ThreadView key={found.thread.post.id} first={found.thread} near={found.near} now={now()} /> : (
          <div className="co-none co-lost">
            <h1>{found ? 'This post is not here any more' : 'This post did not load'}</h1>
            <p>{found ? 'Its author deleted it, or it broke the rules.' : 'Something went wrong on our side. Please open the page again in a minute.'}</p>
            <SoftLink className="more" href="/community">All questions</SoftLink>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
