import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {Desk} from './desk';

export const metadata: Metadata = {title: `Requests and reports · ${BRAND.name}`, robots: {index: false}};

export default function AdminPage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="cx-layout co"><Desk /></main>
      <SiteFooter />
    </div>
  );
}
