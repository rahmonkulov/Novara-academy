import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {Offices} from './offices';

export const metadata: Metadata = {title: `Your university · ${BRAND.name}`, robots: {index: false}};

export default function ManagePage() {
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="cx-layout co"><Offices /></main>
      <SiteFooter />
    </div>
  );
}
