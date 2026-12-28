import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {SiteFooter} from '../../site-footer';
import {SiteHeader} from '../../site-header';
import {findPlace} from '../places';
import {LIMITS, cleanLine, isTopic, placeKey} from '../rules';
import {visit} from '../visit';
import {AskForm} from './ask-form';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: `Ask a question · ${BRAND.name}`, robots: {index: false}};

export default async function AskPage({searchParams}: {searchParams: Promise<Record<string, string | string[] | undefined>>}) {
  const params = await searchParams;
  const key = placeKey(params.place);
  const place = key ? await visit(db => findPlace(db, key)) : null;
  return (
    <div className="app-shell">
      <SiteHeader active="community" />
      <main className="cx-layout co">
        <AskForm place={place} title={cleanLine(params.title).slice(0, LIMITS.title)} topic={isTopic(params.topic) ? params.topic : ''} />
      </main>
      <SiteFooter />
    </div>
  );
}
