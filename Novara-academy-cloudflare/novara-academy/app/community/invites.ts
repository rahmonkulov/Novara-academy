// Personal links for universities. The owner of the site sends one to the address that a university gives on its own
// website, so whoever opens it works there. Someone who already speaks for a university can make one for a colleague.
// It needs no Google account, which matters in China, where Google is blocked. Server only.
import {Refusal, digest, now, randomCode, within} from './db';
import {freeName, makeKey, sessionFor, type Person} from './people';
import {countAgain, findPlace, placeOf, speaksFor, type Place} from './places';
import {INVITE_DAYS, LIMITS, PER_DAY, cleanLine, isEmail, nameKey, placeKey} from './rules';

type Input = Record<string, unknown>;
const codeOf = (secret: unknown) => digest(`invite:${typeof secret === 'string' ? secret : ''}`);
const oldest = () => now() - INVITE_DAYS * 86400;

// Makes a link. The link itself is not kept, only a code made from it. The owner says to which office it goes; a link
// for a colleague has no address.
export async function invite(db: D1Database, person: Person, input: Input): Promise<{path: string}> {
  const key = placeKey(input.place);
  if (!key) throw new Refusal('Choose the university first.');
  const email = person.admin ? cleanLine(input.email).toLowerCase() : '';
  if (person.admin && !isEmail(email)) throw new Refusal('This email address does not look right.');
  if (!person.admin && !(await speaksFor(db, person, key))) throw new Refusal('Not allowed.', 403);
  await within(db, 'invite', person.id, person.admin ? PER_DAY.inviteAll : PER_DAY.invite);
  await placeOf(db, key);
  const secret = randomCode(24);
  await db.prepare('INSERT INTO invites (code, place, email, created) VALUES (?, ?, ?, ?)').bind(await codeOf(secret), key, email, now()).run();
  return {path: `/join/${secret}`};
}

export async function takeBack(db: D1Database, person: Person, input: Input): Promise<void> {
  if (!person.admin) throw new Refusal('Not allowed.', 403);
  await db.prepare('DELETE FROM invites WHERE place = ? AND email = ? AND used = 0').bind(String(input.place), String(input.email)).run();
}

// The university of a link that still works.
export async function readInvite(db: D1Database, secret: string): Promise<Place | null> {
  const row = await db.prepare('SELECT place FROM invites WHERE code = ? AND used = 0 AND created > ?').bind(await codeOf(secret), oldest()).first<{place: string}>();
  return row && findPlace(db, row.place);
}

// Someone opens the link and says what they do there: their light goes on. Without an account they get one, and a key
// to come back with.
export async function accept(db: D1Database, reader: Person | null, input: Input): Promise<{place: string; key?: string; cookie?: string}> {
  if (reader?.admin) throw new Refusal('This link is for the university, not for you. Send it to them.');
  const job = cleanLine(input.job);
  if (job.length < 3 || job.length > LIMITS.job) throw new Refusal('Write what you do there, for example “International admissions”.');
  const [code, at, id] = [await codeOf(input.invite), now(), reader?.id ?? randomCode(12)];
  const name = reader ? '' : await freeName(db, input.name);
  const {key, credential} = await makeKey();
  const session = reader ? null : await sessionFor(db, id, '');
  // All or nothing, and only one person can take a link: what follows the first line looks whether it was this one.
  const mine = 'FROM invites WHERE code = ?1 AND person = ?2';
  await db.batch([
    db.prepare('UPDATE invites SET used = ?3, person = ?2 WHERE code = ?1 AND used = 0 AND created > ?4').bind(code, id, at, oldest()),
    ...(session
      ? [db.prepare(`INSERT INTO people (id, google, name, name_key, seen, created) SELECT ?2, ?3, ?4, ?5, ?6, ?6 ${mine}`).bind(code, id, credential, name, nameKey(name), at), session.start]
      : []),
    db.prepare(`INSERT INTO officials (person, place, job, since) SELECT person, place, ?3, used ${mine} ON CONFLICT DO NOTHING`).bind(code, id, job),
    // Other links to the same office, and a request that waited for the owner, are not needed any more.
    db.prepare(`DELETE FROM invites WHERE used = 0 AND email <> '' AND (place, email) IN (SELECT place, email ${mine})`).bind(code, id),
    db.prepare(`DELETE FROM claims WHERE person = ?2 AND place IN (SELECT place ${mine})`).bind(code, id),
  ]);
  const taken = await db.prepare(`SELECT place ${mine}`).bind(code, id).first<{place: string}>();
  if (!taken) {
    if (session) await db.prepare('DELETE FROM sessions WHERE person = ?').bind(id).run();
    throw new Refusal('This link does not work any more. It works once, and for three months. Write to us, and we send you a new one.', 410);
  }
  countAgain();
  return {place: taken.place, ...(session && {key, cookie: session.cookie})};
}

// For the page of the owner: one line for each office that got a link.
export type Invited = {place: string; university: string; email: string; created: number; used: number};
export const INVITED = "SELECT i.place, l.name AS university, i.email, max(i.created) AS created, max(i.used) AS used FROM invites i JOIN places l ON l.id = i.place WHERE i.email <> '' GROUP BY i.place, i.email ORDER BY max(i.created) DESC LIMIT 300";
