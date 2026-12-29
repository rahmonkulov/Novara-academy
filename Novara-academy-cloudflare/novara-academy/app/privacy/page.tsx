import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {SoftLink} from '../soft-link';

export const metadata: Metadata = {title: `Privacy · ${BRAND.name}`, description: 'What we keep about you with and without an account, where it is, and how you delete it.'};

export default function PrivacyPage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="cx-layout page">
        <h1>What we keep about you</h1>
        <p className="lead">As little as possible. No advertising, no tracking, and we do not sell or give away anything. Last changed on December 29, 2026.</p>

        <h2>Without an account</h2>
        <p>Nothing on our side. Your scores, your answers to “Find my fit” and My list stay in your browser. You can <SoftLink href="/fit?delete=1">delete them</SoftLink> there. So do the last words you searched for in the community, a post that you have not finished, and how you like the page to look. When you ask for the AI report, your answers go to Google Gemini or Cloudflare’s AI once, without your name, school and email. To stop misuse we count requests for a day under a code made from your internet address. The address itself is not kept.</p>

        <h2>With an account</h2>
        <ul>
          <li><strong>The name you choose.</strong> Everyone sees it. It does not have to be your real one.</li>
          <li><strong>A code made from the number of your Google account,</strong> so that we know you when you come back. Google tells us your name and email while you sign in. We do not keep them. While you are signed in we keep a code made from the email, not the email itself.</li>
          <li><strong>What you post and answer.</strong> Everyone can read it, also without an account, and search engines can find it. All of it stands together on a page with the name you chose. Search engines are asked to leave that page out.</li>
          <li><strong>Your votes, what you chose in polls, the posts you saved, your reports, My list and the communities you joined.</strong> Nobody else sees them. Everyone sees how many people chose each answer of a poll and how many members a community has, not who they are.</li>
          <li><strong>One cookie</strong> that keeps you signed in, for half a year. It is the only one we set.</li>
        </ul>
        <p>Google’s button is loaded only when you open the window for signing in. What Google does with it is in <a href="https://policies.google.com/privacy" target="_blank" rel="noreferrer">Google’s privacy policy</a>.</p>

        <h2>If you work at a university</h2>
        <p>When you ask for the page of your university, we keep your name, what you do there and your work email, to check the request. Only we see them. Students see the name of the university and what you do there.</p>
        <p>If we invited you, we keep the address of the office that we wrote to and the day. With a personal link you need no Google account. You get a key, and we keep a code made from it, not the key itself.</p>

        <h2>If you write to us</h2>
        <p>We keep your message, and your email if you give one, until we have answered it.</p>

        <h2>Where it is</h2>
        <p>In a database of Cloudflare, the company that runs our servers. These servers are not in Uzbekistan. Only the person who runs {BRAND.name} can open the database.</p>

        <h2>How you delete it</h2>
        <p>Open <SoftLink href="/account#name">your account</SoftLink> and press “Delete my account”. Your name, posts, answers, votes, saved posts and list are gone at once. You can also delete single posts. If you cannot sign in any more, or want to know what we have about you, <SoftLink href="/contact">write to us</SoftLink>.</p>
        <p>You have to be 13 or older to have an account. If you know of a younger child who has one, please tell us.</p>
      </main>
      <SiteFooter />
    </div>
  );
}
