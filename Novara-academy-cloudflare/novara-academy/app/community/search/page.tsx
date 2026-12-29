import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {FirstPage, hrefFrom, type Search} from '../hub/first-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: `Search · ${BRAND.name}`, robots: {index: false}};

export default async function SearchPage({searchParams}: {searchParams: Search}) {
  return <FirstPage href={(await hrefFrom('/community/search', searchParams))!} />;
}
