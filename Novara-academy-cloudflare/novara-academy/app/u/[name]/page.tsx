import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {now} from '../../community/db';
import {PostRow, Time} from '../../community/parts';
import {readProfile} from '../../community/people';
import {readCommunities} from '../../community/places';
import {readAnswersBy, readFeed} from '../../community/posts';
import {nameKey, plural, postHref} from '../../community/rules';
import {Shell} from '../../community/shell';
import {visit} from '../../community/visit';
import {SoftLink} from '../../soft-link';

// What someone wrote here, under the name they chose. Not for search engines: a name here belongs to this site only.
export const dynamic = 'force-dynamic';
type Props = {params: Promise<{name: string}>};
const nameOf = async (params: Props['params']) => decodeURIComponent((await params).name);

export async function generateMetadata({params}: Props): Promise<Metadata> {
  return {title: `${await nameOf(params)} · ${BRAND.name}`, robots: {index: false}};
}

export default async function PersonPage({params}: Props) {
  const name = await nameOf(params);
  const read = await visit(async (db, reader) => {
    const [person, communities] = await Promise.all([nameKey(name) ? readProfile(db, name) : null, readCommunities(db, reader)]);
    if (!person) return {person, communities, feed: null, said: []};
    const [feed, said] = await Promise.all([readFeed(db, {tab: 'by', author: person.id, sort: 'new'}, reader), readAnswersBy(db, person.id)]);
    return {person, communities, feed, said};
  });
  const at = now();
  if (!read?.person) {
    return (
      <Shell communities={read?.communities}>
        <div className="co-none co-lost">
          <h1>{read ? 'Nobody here has this name' : 'This page did not load'}</h1>
          <p>{read ? 'Maybe they chose another name, or they left.' : 'Something went wrong on our side. Please open the page again in a minute.'}</p>
          <SoftLink className="more" href="/community">All questions</SoftLink>
        </div>
      </Shell>
    );
  }
  const {person, communities, feed, said} = read;
  return (
    <Shell communities={communities}>
      <header className="ch ch-person">
        <span className="ch-letter" aria-hidden="true">{[...person.name][0].toUpperCase()}</span>
        <div>
          <h1>{person.name}</h1>
          <p>
            <span>{plural(person.points, 'point')}</span>
            <span>{plural(person.posts, 'post')}</span>
            <span>{plural(person.answers, 'answer')}</span>
            <span>Here since {new Date(person.created * 1000).toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'})}</span>
          </p>
        </div>
      </header>
      {feed && feed.posts.length > 0 && (
        <section className="up" aria-labelledby="posts-title">
          <h2 id="posts-title">Posts</h2>
          {feed.posts.map(post => <PostRow key={post.id} post={post} now={at} />)}
        </section>
      )}
      {said.length > 0 && (
        <section className="up" aria-labelledby="answers-title">
          <h2 id="answers-title">Best answers</h2>
          <ul className="nt">
            {said.map(item => (
              <li key={item.id}>
                <SoftLink href={`${postHref(item.post)}#${item.id}`}>
                  <span>In “{item.title}”{item.place && <>, {item.place}</>}</span>
                  <span>{item.text}</span>
                  <span>{item.score > 0 && <>{plural(item.score, 'point')}, </>}<Time at={item.created} now={at} /></span>
                </SoftLink>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!feed?.posts.length && !said.length && <p className="up-none">{person.name} has not written anything yet.</p>}
    </Shell>
  );
}
