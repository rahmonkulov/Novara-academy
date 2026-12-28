import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {readInvite} from '../../community/invites';
import {visit} from '../../community/visit';
import {SiteFooter} from '../../site-footer';
import {SiteHeader} from '../../site-header';
import {Join} from './join';

// The personal link of a university. Opening it changes nothing, because mail programs open links too, to check them.

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: `Turn your light on · ${BRAND.name}`, robots: {index: false}};

export default async function JoinPage({params}: {params: Promise<{code: string}>}) {
  const {code} = await params;
  const found = await visit(async db => ({place: await readInvite(db, code)}));
  return (
    <div className="home">
      <SiteHeader night />
      <main data-night><Join code={code} place={found?.place ?? null} silent={!found} /></main>
      <SiteFooter />
    </div>
  );
}
