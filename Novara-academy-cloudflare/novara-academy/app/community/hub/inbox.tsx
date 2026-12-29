'use client';
import {BRAND} from '../../brand';
import {askToSignIn, useMe} from '../me';
import {Notes} from '../notes';
import {Empty} from './feed';
import {Bar, SideButton} from './frame';
import {useTitle} from './way';

export function InboxScreen() {
  const {me, loaded} = useMe();
  useTitle(`Inbox · ${BRAND.name}`);
  return (
    <div className="sc sc-inbox">
      <Bar left={<SideButton />} title="Inbox" />
      <div className="sc-main">
        <h1 className="only-wide se-title">Inbox</h1>
        {me ? <Notes /> : loaded ? (
          <Empty title="Sign in to see what is new for you"><p>Answers to you and news from the universities that you follow come here.</p><button type="button" className="go" onClick={() => askToSignIn()}>Sign in</button></Empty>
        ) : <div className="cx-skeleton ac-wait" aria-busy="true" />}
      </div>
    </div>
  );
}
