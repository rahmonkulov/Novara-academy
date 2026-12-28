'use client';
import {useRouter} from 'next/navigation';
import {communityHref} from './first';
import {PlacePicker} from './place-picker';

// Opens the community of any university.
export function FindCommunity() {
  const router = useRouter();
  return <PlacePicker value={null} onChange={place => place && router.push(communityHref(place.key))} label="Find the community of a university" />;
}
