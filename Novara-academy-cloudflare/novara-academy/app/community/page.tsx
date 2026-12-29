import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {BRAND} from '../brand';
import {communityHref, keyOf} from './first';
import {FirstPage, hrefFrom, type Search} from './hub/first-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {
  title: `Ask anyone, even the university · ${BRAND.name}`,
  description: 'Every university has a community here: questions and answers about studying abroad, from students, and news from the universities themselves.',
};

export default async function CommunityPage({searchParams}: {searchParams: Search}) {
  const place = keyOf((await searchParams).place);
  if (place) redirect(communityHref(place)); // the address that communities had first
  const href = (await hrefFrom('/community', searchParams))!;
  if (href.startsWith('/community/')) redirect(href);
  return <FirstPage href={href} />;
}
