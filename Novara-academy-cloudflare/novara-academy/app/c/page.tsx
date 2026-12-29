import type {Metadata} from 'next';
import {BRAND} from '../brand';
import {FirstPage} from '../community/hub/first-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: `Communities of universities · ${BRAND.name}`,
  description: 'Every university has a community where students ask and answer. Hong Kong and China open first. A light shows which universities answer themselves.',
};

export default function AllCommunitiesPage() {
  return <FirstPage href="/c" />;
}
