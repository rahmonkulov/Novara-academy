import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {BRAND} from '../../brand';
import {FirstPage, hrefFrom, readFirst, type Search} from '../../community/hub/first-page';

// What someone wrote here, under the name they chose. Not for search engines: a name here belongs to this site only.
export const dynamic = 'force-dynamic';
type Props = {params: Promise<{name: string}>; searchParams: Search};
const hrefOfPage = async ({params, searchParams}: Props) => hrefFrom(`/u/${(await params).name}`, searchParams);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const href = await hrefOfPage(props);
  const screen = href ? (await readFirst(href)).screen : null;
  return {title: `${(screen?.at === 'person' && screen.person?.name) || 'Someone'} · ${BRAND.name}`, robots: {index: false}};
}

export default async function PersonPage(props: Props) {
  const href = await hrefOfPage(props);
  if (!href) redirect('/community');
  return <FirstPage href={href} />;
}
