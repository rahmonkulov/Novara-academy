import type {Metadata} from 'next';
import {redirect} from 'next/navigation';
import {BRAND} from '../../brand';
import {ABROAD, communityHref, keyOf} from '../../community/first';
import {FirstPage, hrefFrom, readFirst, type Search} from '../../community/hub/first-page';

// The community of one university.
export const dynamic = 'force-dynamic';
type Props = {params: Promise<{place: string}>; searchParams: Search};

const hrefOfPage = async ({params, searchParams}: Props) => hrefFrom(`/c/${(await params).place}`, searchParams);

export async function generateMetadata(props: Props): Promise<Metadata> {
  const href = await hrefOfPage(props);
  const screen = href ? (await readFirst(href)).screen : null;
  if (screen?.at !== 'room') return {title: `Community · ${BRAND.name}`, robots: {index: false}};
  const {key, short, name} = screen.rail.room;
  return {
    title: `${short}: questions, answers and news · ${BRAND.name}`,
    description: key === ABROAD.key ? 'Questions about studying abroad that are not about one university: tests, money, visas, moving, and how to choose.' : `Ask about ${name}: admission, money, visas and life there. Students answer, and so does the university when its light is on.`,
    alternates: {canonical: communityHref(key)},
  };
}

export default async function OneCommunityPage(props: Props) {
  const [href, {place}] = [await hrefOfPage(props), await props.params];
  if (!href) redirect('/c');
  const own = communityHref(keyOf(decodeURIComponent(place))!);
  if (`/c/${decodeURIComponent(place)}` !== own) redirect(href); // each community has one address
  return <FirstPage href={href} />;
}
