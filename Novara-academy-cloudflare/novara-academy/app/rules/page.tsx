import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {REPORTS_TO_HIDE} from '../community/rules';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {SoftLink} from '../soft-link';

export const metadata: Metadata = {title: `Community rules · ${BRAND.name}`, description: 'What makes a good question and a good answer, and what we take away.'};

export default function RulesPage() {
  return (
    <div className="app-shell">
      <SiteHeader active="community" />
      <main className="cx-layout page">
        <h1>Seven rules</h1>
        <p className="lead">They are short because there is only one idea behind them: write what would have helped you.</p>
        <ol className="page-rules">
          <li><strong>Be kind.</strong> No insults, no hate, no jokes about someone’s scores, country or money.</li>
          <li><strong>Say where you know it from.</strong> “I got in with 6.5” and “I read that 6.5 is enough” are two different answers.</li>
          <li><strong>Keep private things private.</strong> No phone numbers, addresses, emails, passport or application numbers, neither yours nor someone else’s. Everyone can read this.</li>
          <li><strong>Do not sell anything.</strong> No advertising, no paid essays, no agents looking for customers, no referral links.</li>
          <li><strong>Do not help anyone cheat.</strong> No forged papers, no exam answers, no essays written for others.</li>
          <li><strong>Be who you say you are.</strong> Only a university speaks for a university. We check them, and their names have a light.</li>
          <li><strong>Be 13 or older.</strong> If someone here asks you to meet, to send photos or to write to them somewhere else, do not do it. Report it and tell an adult you trust.</li>
        </ol>
        <h2>What the arrows mean</h2>
        <p>Up: this helps. Down: this does not help here. Down does not mean that you disagree, and it is not for people you do not like. Many arrows up make a post stand higher, and its author gets a point for each.</p>
        <h2>What happens when someone breaks them</h2>
        <p>Every post and answer has a “Report” button. A post that {REPORTS_TO_HIDE} people report is hidden until we have looked at it. We delete what breaks the rules, and we close accounts that do it again or do it badly.</p>
        <p>What a university writes stays up until we have looked at the report. Criticism of a university is allowed. Lies about it are not.</p>
        <h2>One more thing</h2>
        <p>Answers here are the experience of other people, not official information. Before you pay or send anything, check the page of the university. <SoftLink href="/privacy">What we keep about you</SoftLink></p>
      </main>
      <SiteFooter />
    </div>
  );
}
