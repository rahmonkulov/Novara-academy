import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {Letter} from './letter';

export const metadata: Metadata = {title: `Write to us · ${BRAND.name}`, description: 'A wrong number, an idea, a question about your data: write to us.'};

export default function ContactPage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="cx-layout page">
        <h1>Write to us</h1>
        <p className="lead">A number is wrong, something does not work, you have an idea, or you want to know what we have about you. A person reads everything.</p>
        <Letter />
      </main>
      <SiteFooter />
    </div>
  );
}
