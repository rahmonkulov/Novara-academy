import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {findPlace} from '../community/places';
import {placeKey} from '../community/rules';
import {visit} from '../community/visit';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {SoftLink} from '../soft-link';
import {ClaimPage} from './claim';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: `For universities: answer students yourself · ${BRAND.name}`,
  description: 'Your university already has a page and a community here. Claim them for free, post your news and deadlines, and answer the questions students ask about you.',
};

const QUESTIONS: [string, string][] = [
  ['What does it cost?', 'Nothing. The page, the posts and the answers are free.'],
  ['Who is behind it?', `${BRAND.name} is made by a student in Tashkent who is applying to universities himself. It started because the facts about studying abroad are spread over hundreds of sites.`],
  ['We cannot use Google where we work.', 'You do not have to. Write to us from your office address, and we send you a personal link. It turns your light on without a Google account.'],
  ['Can several of us use it?', 'Yes. The first of you makes a link for each colleague on your admin page.'],
  ['Someone wrote something bad about us. What now?', 'Answer it: your answer stands first. If it breaks the rules, report it and we take it away. We do not take away honest criticism.'],
  ['A number on our page is wrong.', 'The numbers come from official sources, and each page names them. Write to us with a link to the right number.'],
];

export default async function ForUniversities({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const key = placeKey((await searchParams).place);
  const place = key ? await visit(db => findPlace(db, key)) : null;
  return (
    <div className="home">
      <SiteHeader night />
      <main>
        <div data-night><ClaimPage start={place} /></div>

        <section className="fu-what wrap" aria-labelledby="what-title">
          <h2 id="what-title">What you can do with it</h2>
          <div>
            <article>
              <h3>Say what is new</h3>
              <p>A new programme, a moved deadline, a changed fee. It reaches every member of your community and stands on your page the same minute. You can pin what matters most to the top.</p>
            </article>
            <article>
              <h3>Answer once, for everyone</h3>
              <p>The questions about you wait in one list. Your answer stands above all others, and the next hundred students read it instead of writing to you.</p>
            </article>
            <article>
              <h3>Put your own words on top</h3>
              <p>What every student should know about you, where they apply and whom they can ask. You change it whenever you want.</p>
            </article>
          </div>
        </section>

        <section className="fu-check" aria-labelledby="check-title">
          <div className="wrap">
            <h2 id="check-title">Nobody else can speak for you</h2>
            <ol>
              <li><strong>You sign in with Google.</strong> If your work email is a Google account, take that one.</li>
              <li><strong>You say who you are:</strong> your name, what you do and your work email.</li>
              <li><strong>We check that the address is yours.</strong> We write to it, and you reply with a code from this page.</li>
              <li><strong>Your light goes on.</strong> A person reads every request. No machine decides.</li>
            </ol>
            <p>You got a personal link from us by email? Then we know your office already. Open the link, and none of this is needed.</p>
          </div>
        </section>

        <section className="fu-asks wrap" aria-labelledby="asks-title">
          <h2 id="asks-title">What universities ask us</h2>
          <dl>
            {QUESTIONS.map(([question, answer]) => <div key={question}><dt>{question}</dt><dd>{answer}</dd></div>)}
          </dl>
          <p>Something else? <SoftLink href="/contact">Write to us</SoftLink></p>
        </section>
      </main>
      <SiteFooter />
    </div>
  );
}
