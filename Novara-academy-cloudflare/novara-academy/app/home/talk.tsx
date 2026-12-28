import {ArrowRight, MessageCircleQuestion} from 'lucide-react';
import {FIRST, communityHref, shortOf} from '../community/first';
import {IDEAS, askHref} from '../community/ideas';
import type {Post} from '../community/posts';
import {plural, postHref} from '../community/rules';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';

// The community on the home page: what people ask right now, or what they could ask first.
export function Talk({posts}: {posts: Post[]}) {
  return (
    <section className="talk wrap" aria-labelledby="talk-title">
      <div>
        <h2 id="talk-title">Ask anyone.<br />Even the university.</h2>
        <p>Every university has a community here. Someone who was in your place a year ago knows the answer, and a university with its light on answers itself.</p>
        <SoftLink className="co-ask" href="/community/ask">
          <MessageCircleQuestion size={22} strokeWidth={1.7} />
          <span>What do you want to know?</span>
          <b>Post</b>
        </SoftLink>
        <SoftLink className="more" href="/for-universities">Do you work at a university? <ArrowRight size={18} /></SoftLink>
      </div>
      <div>
        <h3>{posts.length ? 'What people ask now' : 'Questions to start with'}</h3>
        <ul className="co-ideas">
          {posts.length
            ? posts.map(post => (
                <li key={post.id}>
                  <SoftLink href={postHref(post.id)}>{post.title}</SoftLink>
                  <p>
                    {post.place && <span>{shortOf(post.place)}</span>}
                    {post.answers > 0 && <span>{plural(post.answers, 'answer')}</span>}
                    {(post.answered || post.official) && <span className="po-answered"><i aria-hidden="true" />{post.official ? 'From the university' : 'The university answered'}</span>}
                  </p>
                </li>
              ))
            : IDEAS.map(([title, topic]) => <li key={title}><SoftLink href={askHref(title, topic)}>{title}</SoftLink></li>)}
        </ul>
        {posts.length > 0 && <SoftLink className="more" href="/community">All questions <ArrowRight size={18} /></SoftLink>}
      </div>
      <div className="talk-first">
        <h3>Hong Kong and China open first</h3>
        <ul>
          {FIRST.map(place => (
            <li key={place.key}><SoftLink href={communityHref(place.key)} title={place.name}><SiteIcon website={place.website} text={place.sign} /><span>{place.short}</span></SoftLink></li>
          ))}
        </ul>
      </div>
    </section>
  );
}
