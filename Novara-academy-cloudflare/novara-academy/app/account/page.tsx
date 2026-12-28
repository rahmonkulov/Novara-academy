import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {Account} from './account';

export const metadata: Metadata = {title: `Your account · ${BRAND.name}`, robots: {index: false}};

export default function AccountPage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="cx-layout co"><Account /></main>
      <SiteFooter />
    </div>
  );
}
