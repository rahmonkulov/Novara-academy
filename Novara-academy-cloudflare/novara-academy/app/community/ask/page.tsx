import type {Metadata} from 'next';
import {BRAND} from '../../brand';
import {FirstPage, hrefFrom, type Search} from '../hub/first-page';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = {title: `Create a post · ${BRAND.name}`, robots: {index: false}};

export default async function WritePage({searchParams}: {searchParams: Search}) {
  return <FirstPage href={(await hrefFrom('/community/ask', searchParams))!} />;
}
