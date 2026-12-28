import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {SoftLink} from '../../soft-link';
import {now} from '../db';
import {factsOf} from '../facts';
import {FactsPanel, HomePanel} from '../panel';
import {readCommunities, readCommunity} from '../places';
import {readFeed, readPost, type Thread} from '../posts';
import {plural, postHref} from '../rules';
import {Shell} from '../shell';
import {visit} from '../visit';
import {ThreadView} from './thread';

export const dynamic = 'force-dynamic';
type Props = {params: Promise<{id: string}>};

// `undefined`: the database did not answer. `null`: there is no such post.
const threadOf = async (params: Props['params']) => {
  const {id} = await params;
  const found = await visit(async (db, reader) => {
    const [thread, communities] = await Promise.all([readPost(db, id, reader), readCommunities(db, reader)]);
    if (!thread) return {thread, communities, community: null, near: []};
    const {place, topic} = thread.post;
    const [near, community] = await Promise.all([
      readFeed(db, {tab: 'all', most: 5, ...(place ? {place: place.key} : {topic})}, reader),
      place && readCommunity(db, place.key, reader),
    ]);
    return {thread, communities, community, near: near.posts.filter(post => post.id !== id).slice(0, 4)};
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

// Tells search engines what is the question and what the answers are (schema.org/QAPage).
function QuestionData({thread: {post, answers}}: {thread: Thread}) {
  const good = answers.filter(answer => answer.status === 'ok' && !answer.parent);
  if (post.kind !== 'question' || post.status !== 'ok' || !good.length) return null;
  const day = (at: number) => new Date(at * 1000).toISOString();
  const by = (item: {official: boolean; author: string}) => ({'@type': item.official ? 'Organization' : 'Person', name: (item.official && post.place?.name) || item.author || 'Someone'});
  const [best, ...others] = good.map(answer => ({'@type': 'Answer', text: answer.text, datePublished: day(answer.created), upvoteCount: answer.score, author: by(answer), url: `${BRAND.url}/community/${post.id}#${answer.id}`}));
  const data = {
    '@context': 'https://schema.org',
    '@type': 'QAPage',
    mainEntity: {
      '@type': 'Question', name: post.title, text: post.text || post.title, answerCount: post.answers, upvoteCount: post.score, datePublished: day(post.created), author: by(post),
      ...(post.answered ? {acceptedAnswer: best, suggestedAnswer: others} : {suggestedAnswer: [best, ...others]}),
    },
  };
  // "<" is written as a code, so no text can end the script.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(data).replace(/</g, '\\u003c')}} />;
}

export default async function PostPage({params}: Props) {
  const found = await threadOf(params);
  if (!found?.thread) {
    return (
      <Shell communities={found?.communities}>
        <div className="co-none co-lost">
          <h1>{found ? 'This post is not here any more' : 'This post did not load'}</h1>
          <p>{found ? 'Its author deleted it, or it broke the rules.' : 'Something went wrong on our side. Please open the page again in a minute.'}</p>
          <SoftLink className="more" href="/community">All questions</SoftLink>
        </div>
      </Shell>
    );
  }
  const {thread, communities, community, near} = found;
  return (
    <Shell
      communities={communities}
      current={community?.key}
      aside={(community || near.length > 0) && (
        <>
          {community && <HomePanel community={community} />}
          {near.length > 0 && (
            <section className="co-rules">
              <h2>{community ? `More in ${community.short}` : 'More like this'}</h2>
              <ul className="co-near">{near.map(item => <li key={item.id}><SoftLink href={postHref(item.id)}>{item.title}</SoftLink>{item.answers > 0 && <span>{plural(item.answers, 'answer')}</span>}</li>)}</ul>
            </section>
          )}
          {community && <FactsPanel community={community} facts={factsOf(community.key, new Date().toISOString().slice(0, 10))} />}
        </>
      )}
    >
      <QuestionData thread={thread} />
      <ThreadView key={thread.post.id} first={thread} now={now()} />
    </Shell>
  );
}
