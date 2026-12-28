import {parseId} from '../../colleges-lib';
import {collegeSeason} from '../../season';
import {CollegePage} from './college';

export default async function Page({params}: {params: Promise<{id: string}>}) {
  const id = parseId((await params).id);
  return <CollegePage key={id} id={id} season={id ? collegeSeason(id) : null} today={new Date().toISOString().slice(0, 10)} />;
}
