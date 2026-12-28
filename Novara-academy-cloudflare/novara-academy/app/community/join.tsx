'use client';
import {Check} from 'lucide-react';
import {savedPages, toggleCollege, toggleUniversity, useSaved, type Saved} from '../site-chrome';
import {askToSignIn, useMe} from './me';
import {placeKey, plural} from './rules';

// Joining a community and having a university on My list are one thing: the star on its page and this button show
// the same.

const pagesOf = (saved: Saved, key: string) => [...saved.colleges, ...saved.universities].filter(page => placeKey(page) === key);
const turn = (page: string | number) => (typeof page === 'number' ? toggleCollege(page) : toggleUniversity(page));

// `atRequest`: what the server knew, until the list of this browser is read.
export function useJoined(): (community: {key: string; joined: boolean}) => boolean {
  const {saved, loaded} = useSaved();
  return ({key, joined}) => (loaded ? pagesOf(saved, key).length > 0 : joined);
}

export function JoinButton({community}: {community: {key: string; short: string; joined: boolean}}) {
  const {me} = useMe();
  const {saved} = useSaved();
  const joined = useJoined()(community);
  const {key, short} = community;
  const join = () => turn(key.startsWith('us-') ? Number(key.slice(3)) : key);
  return (
    <button
      type="button"
      className="join"
      aria-pressed={joined}
      aria-label={joined ? `Leave ${short}` : `Join ${short}`}
      title={joined ? 'It is on My list. Press to leave' : undefined}
      onClick={() => {
        if (joined) return pagesOf(saved, key).forEach(turn);
        if (me) return join();
        // After signing in the list of the account is here, and the university may already be on it.
        askToSignIn(`Sign in to join ${short}`, () => savedPages().some(page => placeKey(page) === key) || join());
      }}
    >
      {joined ? <><Check size={16} strokeWidth={2.4} /><span>Joined</span></> : 'Join'}
    </button>
  );
}

// The number of members, with the reader as soon as they press the button. A list without an account does not count.
export function Members({community}: {community: {key: string; joined: boolean; members: number}}) {
  const {me} = useMe();
  const joined = useJoined()(community);
  const members = Math.max(0, community.members + (me ? Number(joined) - Number(community.joined) : 0));
  return <>{members ? plural(members, 'member') : 'No members yet'}</>;
}
