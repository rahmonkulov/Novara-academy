import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {BRAND} from '../../brand';
import {routeOf} from '../address';
import {plainOf} from '../format';
import {FirstPage, readFirst} from '../hub/first-page';
import type {Thread} from '../posts';

export const dynamic = 'force-dynamic';
type Props = {params: Promise<{id: string}>};

const threadOf = async (id: string): Promise<Thread | null> => {
  if (!routeOf(`/community/${id}`)) return null;
  const {screen} = await readFirst(`/community/${id}`);
  return screen?.at === 'post' ? screen.thread : null;
};

export async function generateMetadata({params}: Props): Promise<Metadata> {
  const {id} = await params;
  const thread = await threadOf(id);
  if (!thread?.post.title) return {title: `Community · ${BRAND.name}`, robots: {index: false}};
  const {title, text, place} = thread.post;
  return {
    title: `${title} · ${BRAND.name}`,
    description: (plainOf(text) || (place ? `A question about ${place.name}, answered by students and the university.` : 'Answered by students and universities.')).replace(/\s+/g, ' ').slice(0, 160),
    alternates: {canonical: `/community/${id}`},
  };
}

// Tells search engines what is the question and what the answers are (schema.org/QAPage).
function QuestionData({thread: {post, answers}}: {thread: Thread}) {
  const good = answers.filter(answer => answer.status === 'ok' && !answer.parent);
  if (post.kind !== 'question' || post.status !== 'ok' || !good.length) return null;
  const day = (at: number) => new Date(at * 1000).toISOString();
  const by = (item: {official: boolean; author: string}) => ({'@type': item.official ? 'Organization' : 'Person', name: (item.official && post.place?.name) || item.author || 'Someone'});
  const [best, ...others] = good.map(answer => ({'@type': 'Answer', text: plainOf(answer.text), datePublished: day(answer.created), upvoteCount: answer.score, author: by(answer), url: `${BRAND.url}/community/${post.id}#${answer.id}`}));
  const data = {
    '@context': 'https://schema.org',
    '@type': 'QAPage',
    mainEntity: {
      '@type': 'Question', name: post.title, text: plainOf(post.text) || post.title, answerCount: post.answers, upvoteCount: post.score, datePublished: day(post.created), author: by(post),
      ...(post.answered ? {acceptedAnswer: best, suggestedAnswer: others} : {suggestedAnswer: [best, ...others]}),
    },
  };
  // "<" is written as a code, so no text can end the script.
  return <script type="application/ld+json" dangerouslySetInnerHTML={{__html: JSON.stringify(data).replace(/</g, '\\u003c')}} />;
}

export default async function PostPage({params}: Props) {
  const {id} = await params;
  if (!routeOf(`/community/${id}`)) redirect('/community');
  const thread = await threadOf(id);
  return (
    <>
      {thread && <QuestionData thread={thread} />}
      <FirstPage href={`/community/${id}`} />
    </>
  );
}
