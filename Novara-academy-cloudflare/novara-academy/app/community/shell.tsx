import type {ReactNode} from 'react';
import {SiteFooter} from '../site-footer';
import {SiteHeader} from '../site-header';
import {FIRST} from './first';
import type {Community} from './places';
import {Side} from './side';

// The frame of every page of the community: communities on the left, posts in the middle, what belongs to them on the
// right. Without an answer of the database the first communities are still in the list.
export const ALONE: Community[] = FIRST.map(place => ({...place, members: 0, posts: 0, open: false, joined: false}));

export function Shell({communities, current, aside, children}: {communities?: Community[]; current?: string; aside?: ReactNode; children: ReactNode}) {
  return (
    <div className="app-shell">
      <SiteHeader active="community" />
      <main className="cx-layout co cm">
        <Side communities={communities ?? ALONE} current={current} />
        <div className="cm-main">{children}</div>
        {aside && <aside className="cm-aside">{aside}</aside>}
      </main>
      <SiteFooter />
    </div>
  );
}
