import {parseWorldId} from '../../world-lib';
import {UniversityPage} from './university';

export default async function Page({params}: {params: Promise<{id: string}>}) {
  const id = parseWorldId((await params).id);
  return <UniversityPage key={id} id={id} today={new Date().toISOString().slice(0, 10)} />;
}
