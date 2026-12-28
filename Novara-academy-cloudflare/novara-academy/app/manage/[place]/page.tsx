import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {placeKey} from '../../community/rules';
import {SiteFooter} from '../../site-footer';
import {SiteHeader} from '../../site-header';
import {Office} from './office';

export const metadata: Metadata = {title: `Your university · ${BRAND.name}`, robots: {index: false}};

export default async function OfficePage({params}: {params: Promise<{place: string}>}) {
  const place = placeKey((await params).place);
  return (
    <div className="app-shell">
      <SiteHeader />
      <main className="cx-layout co"><Office key={place} place={place ?? ''} /></main>
      <SiteFooter />
    </div>
  );
}
