'use client';
import {useCallback, useEffect, useState} from 'react';
import {Check, Mail, X} from 'lucide-react';
import {BRAND} from '../brand';
import {act, askToSignIn, refresh, useMe} from '../community/me';
import {Body, Light, Time, nowSeconds} from '../community/parts';
import type {Desk as DeskData} from '../community/places';
import {placeHref, plural, postHref} from '../community/rules';
import {loadJson} from '../load-json';
import {SoftLink} from '../soft-link';
import {Invitations, InviteForm} from './invite';

// For the owner of the site only: the server gives this data to nobody else.

// The email that shows whose address it is: only the person who asked sees the code on the site, and only the owner of
// the address gets the question for it.
function letterTo({name, email, university, place}: DeskData['claims'][number]): string {
  const page = `${BRAND.url}/for-universities?place=${place}`;
  const text = [
    `Hello ${name},`, '',
    `Someone asked for the page of ${university} on ${BRAND.name} and gave this address. ${BRAND.name} is a free site where students compare universities and ask questions about them.`, '',
    `If this was you, please reply with the code that you see here: ${page}`,
    'Then you can post news and answer students in the name of the university.', '',
    'If it was not you, please tell me, and I will refuse the request.', '',
    'Best regards,',
  ].join('\n');
  return `mailto:${email}?subject=${encodeURIComponent(`The page of ${university} on ${BRAND.name}`)}&body=${encodeURIComponent(text)}`;
}

const SIGNS = {yes: Check, todo: Mail, no: X};
function Sign({is, children}: {is: keyof typeof SIGNS; children: React.ReactNode}) {
  const Icon = SIGNS[is];
  return <li data-sign={is}><Icon size={17} /><span>{children}</span></li>;
}

export function Desk() {
  const {me, loaded} = useMe();
  const [desk, setDesk] = useState<DeskData | null>(null);
  const [error, setError] = useState('');
  const admin = Boolean(me?.admin);
  const load = useCallback(() => loadJson<DeskData>('/api/community?desk=1', new AbortController().signal, 'This page did not load.').then(setDesk).catch((problem: Error) => setError(problem.message)), []);
  useEffect(() => {
    if (admin) void load();
  }, [admin, load]);
  const go = (what: string, input: object) => {
    setError('');
    act(what, input).then(() => Promise.all([load(), refresh()])).catch((problem: Error) => setError(problem.message));
  };

  if (!loaded || (admin && !desk && !error)) return <div className="cx-skeleton ac-wait" aria-busy="true" />;
  if (!admin) {
    return (
      <div className="co-none co-lost">
        <h1>This page is for the owner of the site</h1>
        {!me && <button type="button" className="primary" onClick={() => askToSignIn()}>Sign in</button>}
      </div>
    );
  }
  const now = nowSeconds();
  return (
    <div className="of">
      <section className="of-head">
        <h1>Manage Novara</h1>
        {desk && (
          <dl>
            <div><dt>people</dt><dd>{desk.people.toLocaleString('en-US')}</dd></div>
            <div><dt>of them new this week</dt><dd>{desk.week.toLocaleString('en-US')}</dd></div>
            <div><dt>posts</dt><dd>{desk.posts.toLocaleString('en-US')}</dd></div>
            <div><dt>answers</dt><dd>{desk.answers.toLocaleString('en-US')}</dd></div>
          </dl>
        )}
      </section>
      {error && <p className="form-error" role="alert">{error}</p>}
      {desk && (
        <>
          <section aria-labelledby="claims-title">
            <div><h2 id="claims-title">{desk.claims.length ? `${plural(desk.claims.length, 'university', 'universities')} ${desk.claims.length === 1 ? 'asks' : 'ask'} for a page` : 'No university is waiting'}</h2><p>After your yes they post in the name of the university. So say yes only when the right code comes back from an office address of the university. The address of a student (often @link… or @student…) is not enough.</p></div>
            <ul className="ad">
              {desk.claims.map(claim => (
                <li key={claim.id}>
                  <h3><SoftLink href={placeHref(claim.place)}>{claim.university}</SoftLink></h3>
                  <p><strong>{claim.name}</strong>, {claim.job}. Here as “{claim.person}”. <Time at={claim.created} now={now} /></p>
                  <ul className="ad-signs">
                    <Sign is={claim.byGoogle ? 'yes' : 'todo'}>{claim.byGoogle ? <>Google confirmed that {claim.email} is theirs.</> : <><a href={letterTo(claim)}>Write to {claim.email}</a> and ask for the code. The right one is <strong>{claim.code}</strong>. Without it say no.</>}</Sign>
                    <Sign is={claim.same ? 'yes' : 'no'}>{claim.same ? 'The address belongs to the website of the university.' : <>The address does not belong to {claim.website || 'the website of the university, which we do not know'}. Be careful.</>}</Sign>
                  </ul>
                  <p className="ad-go"><button type="button" className="primary" onClick={() => go('decide', {id: claim.id, yes: true})}>Yes, turn on the light</button><button type="button" className="secondary" onClick={() => go('decide', {id: claim.id, yes: false})}>No</button></p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="invite-title">
            <div><h2 id="invite-title">Invite a university</h2><p>Gmail opens with the email and a link that works once. Whoever opens the link speaks for the university at once, without a Google account and without waiting for you. So send it only to an address that stands on the university’s own website.</p></div>
            <div>
              <InviteForm name={me?.name ?? ''} onMade={() => void load()} />
              <Invitations list={desk.invites} now={now} onTakeBack={row => window.confirm(`Stop the link of ${row.university}? They cannot use it any more.`) && go('take-back', {place: row.place, email: row.email})} />
            </div>
          </section>
          <section aria-labelledby="reports-title">
            <div><h2 id="reports-title">{desk.reports.length ? `${plural(desk.reports.length, 'post')} reported` : 'Nothing is reported'}</h2><p>After three reports a post is hidden until you decide. Closing an account deletes everything this person wrote.</p></div>
            <ul className="ad">
              {desk.reports.map(report => (
                <li key={report.item}>
                  <h3><SoftLink href={`${postHref(report.post)}#${report.item}`}>{report.title || 'A deleted post'}</SoftLink></h3>
                  <p>{report.official ? 'By the university' : <>By <strong>{report.author || 'someone who left'}</strong></>}. {plural(report.count, 'report')}: {[...new Set(report.reasons.split('\n'))].join(', ')}.{report.status === 'held' && ' It is hidden now.'}</p>
                  {report.text && <blockquote><Body text={report.text} /></blockquote>}
                  <p className="ad-go"><button type="button" className="secondary" onClick={() => go('judge', {id: report.item, verdict: 'keep'})}>It stays</button><button type="button" className="secondary" onClick={() => go('judge', {id: report.item, verdict: 'remove'})}>Delete it</button><button type="button" className="secondary" onClick={() => window.confirm(`Close the account of ${report.author} and delete everything they wrote?`) && go('judge', {id: report.item, verdict: 'ban'})}>Close the account</button></p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="letters-title">
            <div><h2 id="letters-title">{desk.messages.length ? plural(desk.messages.length, 'letter') : 'No letters'}</h2><p>From the page “Write to us”.</p></div>
            <ul className="ad">
              {desk.messages.map(letter => (
                <li key={letter.id}>
                  <p>{letter.email ? <a href={`mailto:${letter.email}`}>{letter.email}</a> : 'Without an address'} <Time at={letter.created} now={now} /></p>
                  <blockquote><Body text={letter.text} /></blockquote>
                  <p className="ad-go"><button type="button" className="secondary" onClick={() => go('close-message', {id: letter.id})}>Done, delete it</button></p>
                </li>
              ))}
            </ul>
          </section>
          <section aria-labelledby="officials-title">
            <div><h2 id="officials-title">Lights that are on</h2><p>Turn a light off when someone does not work there any more.</p></div>
            <ul className="ad">
              {desk.officials.length ? desk.officials.map(row => (
                <li key={`${row.place}${row.name}`}>
                  <p><Light name={row.university} job={row.job} /> {row.name} <button type="button" className="inline-link" onClick={() => window.confirm(`Take ${row.university} away from ${row.name}?`) && go('dismiss', {place: row.place, name: row.name})}>Turn it off</button></p>
                </li>
              )) : <li><p>None yet.</p></li>}
            </ul>
          </section>
        </>
      )}
    </div>
  );
}
