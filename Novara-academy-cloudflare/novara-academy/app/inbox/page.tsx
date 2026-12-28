import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {FirstPage} from '../community/hub/first-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: `Inbox · ${BRAND.name}`, robots: {index: false}};

export default function InboxPage() {
  return <FirstPage href="/inbox" />;
}
