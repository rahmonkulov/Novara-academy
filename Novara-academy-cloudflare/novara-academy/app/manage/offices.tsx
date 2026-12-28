'use client';
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
import {ArrowRight} from 'lucide-react';
import {askToSignIn, useMe} from '../community/me';
import {Light} from '../community/parts';
import {SoftLink} from '../soft-link';

// The way in for people who work at a university. With one university it opens at once.
export function Offices() {
  const router = useRouter();
  const {me, loaded} = useMe();
  const only = me?.offices.length === 1 ? me.offices[0].place : null;
  useEffect(() => {
    if (only) router.replace(`/manage/${only}`);
  }, [only, router]);
  if (!loaded || only) return <div className="cx-skeleton ac-wait" aria-busy="true" />;
  if (me?.offices.length) {
    return (
      <>
        <section className="cx-heading"><h1>Your universities</h1></section>
        <div className="ac">{me.offices.map(office => <SoftLink key={office.place} className="ac-office" href={`/manage/${office.place}`}><Light name={office.name} job={office.job} /><ArrowRight size={18} /></SoftLink>)}</div>
      </>
    );
  }
  return (
    <div className="co-none co-lost">
      <h1>This page is for universities</h1>
      <p>Here a university posts its news, answers questions and writes what stands on its page. If you work at one, ask for its page. It is free.</p>
      <p><SoftLink className="primary" href="/for-universities">Claim your page</SoftLink>{!me && <> <button type="button" className="secondary" onClick={() => askToSignIn()}>Sign in</button></>}</p>
    </div>
  );
}
