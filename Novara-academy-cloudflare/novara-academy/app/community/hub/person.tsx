'use client';
import {Settings} from 'lucide-react';
import {BRAND} from '../../brand';
import {SoftLink} from '../../soft-link';
import {hrefOf, type Route, type Show} from '../address';
import {useMe} from '../me';
import {Avatar} from '../parts';
import {nameKey, plural, postHref} from '../rules';
import {CardsWait, Since} from './card';
import {Empty, Feed, Trouble} from './feed';
import {BackButton, Bar, SideButton, usePassed} from './frame';
import {useScreen} from './store';
import {useTitle, useWay} from './way';

const TITLES: Record<Show, string> = {posts: 'Posts', answers: 'Best answers', saved: 'Saved'};

// What someone wrote here, under the name they chose.
export function PersonScreen({href, route}: {href: string; route: Extract<Route, {at: 'person'}>}) {
  const {now, go} = useWay();
  const {me} = useMe();
  const {kept, error} = useScreen(href);
  const [mark, passed] = usePassed<HTMLHeadingElement>();
  const screen = kept?.screen.at === 'person' ? kept.screen : undefined;
  const person = screen?.person;
  const own = Boolean(me) && nameKey(me!.name) === route.name;
  const name = person?.name ?? (own ? me!.name : '');
  useTitle(`${name || 'Someone'} · ${BRAND.name}`);
  const settings = own && <SoftLink className="ic" href="/account" aria-label="Name and account"><Settings size={21} /></SoftLink>;
  return (
    <div className="sc sc-person">
      <Bar left={own ? <SideButton /> : <BackButton to="/community" />} title={name} shown={passed} right={settings} />
      <div className="sc-main">
        {screen && !person ? <Empty title="Nobody here has this name" more={['All questions', '/community']}><p>Maybe they chose another name, or they left.</p></Empty> : (
          <>
            <header className="ps">
              <Avatar name={name || '?'} />
              <div>
                <h1 ref={mark}>{name || <span className="cx-skeleton" />}</h1>
                {person && <p><span>{plural(person.points, 'point')}</span><span>{plural(person.posts, 'post')}</span><span>{plural(person.answers, 'answer')}</span><span>Here since {new Date(person.created * 1000).toLocaleDateString('en-US', {month: 'long', year: 'numeric', timeZone: 'UTC'})}</span></p>}
              </div>
              <span className="only-wide">{settings}</span>
            </header>
            <nav className="ft-tabs3 ps-tabs" aria-label="What to show">
              {(Object.entries(TITLES) as [Show, string][]).filter(([show]) => show !== 'saved' || own).map(([show, title]) => (
                <SoftLink key={show} href={hrefOf({...route, show})} aria-current={route.show === show ? 'page' : undefined} onChoose={() => go(hrefOf({...route, show}), {replace: true})}>{title}</SoftLink>
              ))}
            </nav>
            {route.show !== 'answers' ? (
              <Feed href={href} pull={false} empty={route.show === 'saved'
                ? <Empty title="Nothing saved yet"><p>Press ••• on a post and then Save. Only you see this list.</p></Empty>
                : <Empty title={own ? 'You have not posted yet' : `${name} has not posted yet`} more={own ? ['Ask your first question', '/community/ask'] : undefined} />}
              />
            ) : !screen ? (error ? <Trouble error={error} href={href} /> : <CardsWait />) : screen.said.length ? (
              <ul className="nt">
                {screen.said.map(item => (
                  <li key={item.id}><SoftLink href={`${postHref(item.post)}#${item.id}`}><span>In “{item.title}”{item.place && <>, {item.place}</>}</span><span>{item.text}</span><span>{item.score > 0 && <>{plural(item.score, 'point')}, </>}<Since at={item.created} now={now} /></span></SoftLink></li>
                ))}
              </ul>
            ) : <Empty title={own ? 'You have not answered anyone yet' : 'No answers yet'} more={own ? ['Questions without an answer', '/community?sort=open'] : undefined} />}
          </>
        )}
      </div>
    </div>
  );
}
