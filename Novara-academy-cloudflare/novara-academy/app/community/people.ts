// Accounts: signing in, the name, My list and leaving. Server only.
//
// What is kept of a person: the name they chose, a code made from the number of their Google account, what they wrote
// and voted, and My list. The email is only looked at while they sign in.
import {Refusal, digest, now, randomCode} from './db';
import type {GoogleUser} from './google';
import {cleanLine, nameKey, nameProblem, placeKey, shown} from './rules';

export const COOKIE = '__Host-novara';
const DAYS = 180;
const MOST_STARS = 60;

// The email of the owner of the site, as a code. Their account checks requests and reports (/admin).
const OWNER = 'a581a81b7cbc0883bf4b8d4484619e3f10d624606f9d20b2beac809a44d29173';

export type Person = {id: string; name: string; admin: boolean; created: number; seen: number; mail: string};

export const tokenOf = (req: Request): string | undefined => new RegExp(`(?:^|;\\s*)${COOKIE}=([a-z0-9]+)`).exec(req.headers.get('cookie') ?? '')?.[1];
const cookie = (value: string, seconds: number) => `${COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Lax`;
export const NO_COOKIE = cookie('', 0);

// Who reads, for a query in which ?1 is the reader: a person who was looked up before, or only the code of their
// session. Then the database finds the person while it reads, which saves a trip to it.
export type Reader = Person | {session: string} | null;
export const readerOf = async (token: string | undefined): Promise<Reader> => (token ? {session: await digest(token)} : null);
const OF_SESSION = "coalesce((SELECT s.person FROM sessions s JOIN people w ON w.id = s.person WHERE s.token = ?1 AND s.expires > unixepoch() AND w.banned = 0), '')";
export const readAs = (db: D1Database, sql: string, reader: Reader, ...values: unknown[]): D1PreparedStatement =>
  reader && 'session' in reader
    ? db.prepare(sql.replace(/\?1(?!\d)/g, OF_SESSION)).bind(reader.session, ...values)
    : db.prepare(sql).bind(reader?.id ?? '', ...values);

export async function personOf(db: D1Database, token: string | undefined): Promise<Person | null> {
  if (!token) return null;
  const row = await db
    .prepare('SELECT p.id, p.name, p.admin, p.created, p.seen, s.mail FROM sessions s JOIN people p ON p.id = s.person WHERE s.token = ? AND s.expires > ? AND p.banned = 0')
    .bind(await digest(token), now())
    .first<Omit<Person, 'admin'> & {admin: number}>();
  return row && {...row, admin: row.admin === 1};
}

// Signs in. A person who is new has to choose a name first: then the answer has only a suggestion, and nothing is kept.
export async function enter(db: D1Database, user: GoogleUser, wanted: unknown): Promise<{cookie: string} | {suggestion: string}> {
  const [google, mail] = await Promise.all([digest(`google:${user.id}`), user.email ? digest(user.email) : '']);
  const at = now();
  const find = () => db.prepare('SELECT id, banned FROM people WHERE google = ?').bind(google).first<{id: string; banned: number}>();
  let person = await find();
  if (!person) {
    const name = cleanLine(wanted);
    if (!name) return {suggestion: nameProblem(user.firstName) ? '' : user.firstName};
    await takeName(db, name, async key => {
      await db
        .prepare('INSERT INTO people (id, google, name, name_key, seen, created) VALUES (?1, ?2, ?3, ?4, ?5, ?5) ON CONFLICT DO NOTHING')
        .bind(randomCode(12), google, name, key, at)
        .run();
    });
    person = await find();
    if (!person) throw new Refusal('Someone else has this name. Add a letter or a number.', 409);
  }
  if (person.banned) throw new Refusal('This account is closed because it broke the rules.', 403);
  const session = await sessionFor(db, person.id, mail);
  await db.batch([
    session.start,
    db.prepare('UPDATE people SET admin = ? WHERE id = ?').bind(mail === OWNER ? 1 : 0, person.id),
    ...['sessions', 'uses'].map(table => db.prepare(`DELETE FROM ${table} WHERE expires < ?`).bind(at)),
  ]);
  return {cookie: session.cookie};
}

// A new session: the statement that starts it, and the cookie for the browser.
export async function sessionFor(db: D1Database, person: string, mail: string): Promise<{start: D1PreparedStatement; cookie: string}> {
  const token = randomCode(40);
  return {
    start: db.prepare('INSERT INTO sessions (token, person, mail, expires) VALUES (?, ?, ?, ?)').bind(await digest(token), person, mail, now() + DAYS * 86400),
    cookie: cookie(token, DAYS * 86400),
  };
}

// --- Without Google --------------------------------------------------------------------------------------------

// People who came with a personal link (invites.ts) sign in with a key. A code made from it stands in the place of the
// Google account.
const ofKey = async (key: string) => `key:${await digest(`key:${key.toLowerCase().replace(/[^a-z0-9]/g, '')}`)}`;
export async function makeKey(): Promise<{key: string; credential: string}> {
  const key = Array.from({length: 4}, () => randomCode(4)).join('-');
  return {key, credential: await ofKey(key)};
}

// A new key in the place of the old one, which stops working.
export async function changeKey(db: D1Database, person: Person): Promise<{key: string}> {
  const {key, credential} = await makeKey();
  const changed = await db.prepare("UPDATE people SET google = ? WHERE id = ? AND google LIKE 'key:%' RETURNING id").bind(credential, person.id).first();
  if (!changed) throw new Refusal('You sign in with Google, so you need no key.');
  return {key};
}

export async function enterWithKey(db: D1Database, key: unknown): Promise<{cookie: string}> {
  const row = typeof key === 'string' && key.length < 80 ? await db.prepare('SELECT id, banned FROM people WHERE google = ?').bind(await ofKey(key)).first<{id: string; banned: number}>() : null;
  if (!row) throw new Refusal('We do not know this key. Please check it letter by letter.', 401);
  if (row.banned) throw new Refusal('This account is closed because it broke the rules.', 403);
  const session = await sessionFor(db, row.id, '');
  await session.start.run();
  return {cookie: session.cookie};
}

// The name someone wants, with a number when another person has it.
export async function freeName(db: D1Database, wanted: unknown): Promise<string> {
  const name = cleanLine(wanted);
  const problem = nameProblem(name);
  if (problem) throw new Refusal(problem);
  for (const candidate of [name, ...Array.from({length: 5}, () => `${[...name].slice(0, 20).join('').trim()} ${10 + (crypto.getRandomValues(new Uint8Array(1))[0] % 90)}`)]) {
    if (!(await db.prepare('SELECT 1 AS x FROM people WHERE name_key = ?').bind(nameKey(candidate)).first())) return candidate;
  }
  throw new Refusal('Someone else has this name. Add a letter or a number.', 409);
}

async function takeName(db: D1Database, name: string, take: (key: string) => Promise<void>, own = '') {
  const problem = nameProblem(name);
  if (problem) throw new Refusal(problem);
  const key = nameKey(name);
  const taken = await db.prepare('SELECT 1 AS x FROM people WHERE name_key = ? AND id <> ?').bind(key, own).first();
  if (taken) throw new Refusal('Someone else has this name. Add a letter or a number.', 409);
  await take(key);
}

export const rename = (db: D1Database, person: Person, wanted: unknown): Promise<void> => {
  const name = cleanLine(wanted);
  return takeName(db, name, async key => {
    await db.prepare('UPDATE people SET name = ?, name_key = ? WHERE id = ?').bind(name, key, person.id).run();
  }, person.id);
};

export const exit = async (db: D1Database, token: string | undefined): Promise<void> => {
  if (token) await db.prepare('DELETE FROM sessions WHERE token = ?').bind(await digest(token)).run();
};

// --- My list, which is also the communities a person joined ----------------------------------------------------

const isPage = (page: unknown): page is string => typeof page === 'string' && placeKey(page) !== null;

export async function stars(db: D1Database, person: Person): Promise<string[]> {
  const {results} = await db.prepare('SELECT page FROM stars WHERE person = ? ORDER BY added DESC').bind(person.id).all<{page: string}>();
  return results.map(row => row.page);
}

// Puts pages on the list, the first one on top, or takes them off.
export async function star(db: D1Database, person: Person, pages: unknown, on: boolean): Promise<void> {
  const known = (Array.isArray(pages) ? pages : []).filter(isPage).slice(0, MOST_STARS);
  if (!known.length) return;
  if (!on) {
    await db.prepare('DELETE FROM stars WHERE person = ? AND page IN (SELECT value FROM json_each(?))').bind(person.id, JSON.stringify(known)).run();
    return;
  }
  // `added` is in milliseconds, so two stars in one second keep their order. json_each counts the rows from 0.
  await db.batch([
    db.prepare("INSERT INTO stars (person, page, place, added) SELECT ?1, value ->> 0, value ->> 1, ?2 - key FROM json_each(?3) WHERE true ON CONFLICT DO NOTHING")
      .bind(person.id, Date.now(), JSON.stringify(known.map(page => [page, placeKey(page)]))),
    db.prepare(`DELETE FROM stars WHERE person = ?1 AND page NOT IN (SELECT page FROM stars WHERE person = ?1 ORDER BY added DESC LIMIT ${MOST_STARS})`).bind(person.id),
  ]);
}

// --- The page with a name --------------------------------------------------------------------------------------

// The votes for what someone wrote as a person. What they write for a university does not count, and is not shown there.
const POINTS = (id: string) => `(SELECT coalesce(sum(score), 0) FROM posts WHERE author = ${id} AND status = 'ok' AND official = 0)
  + (SELECT coalesce(sum(score), 0) FROM answers WHERE author = ${id} AND status = 'ok' AND official = 0)`;

export type Profile = {id: string; name: string; created: number; points: number; posts: number; answers: number};
export async function readProfile(db: D1Database, name: string): Promise<Profile | null> {
  const row = await db.prepare(`SELECT w.id, w.name, w.created, ${POINTS('w.id')} AS points,
      (SELECT count(*) FROM posts WHERE author = w.id AND status = 'ok' AND official = 0) AS posts,
      (SELECT count(*) FROM answers WHERE author = w.id AND status = 'ok' AND official = 0) AS answers
    FROM people w WHERE w.name_key = ? AND w.banned = 0`).bind(nameKey(name)).first<Profile>();
  return row && {...row, points: shown(row.points)};
}

// --- What the header knows -------------------------------------------------------------------------------------

// Posts of universities that a person joined, but did not write themselves.
export const newsFor = (person: string): string => `p.official = 1 AND p.status = 'ok' AND p.author <> ${person} AND p.place IN (SELECT place FROM stars WHERE person = ${person})`;

// Universities that turned on their light, for the people who joined them and for the owner of the site.
export const lightsFor = (person: string, admin: string): string => `SELECT o.place, min(o.since) AS since FROM officials o
  WHERE o.person <> ${person} AND (${admin} = 1 OR o.place IN (SELECT place FROM stars WHERE person = ${person})) GROUP BY o.place`;

export type Office = {place: string; name: string; sign: string; website: string; job: string};
export type Claim = {id: string; place: string; name: string; status: string; code: string; email: string; byGoogle: number};
export type Me = {name: string; admin: boolean; keyed: boolean; created: number; points: number; offices: Office[]; pages: string[]; unread: number; claims: Claim[]; waiting: number};

export async function meOf(db: D1Database, person: Person): Promise<Me> {
  const [offices, pages, unread, claims, waiting, points, keyed] = await db.batch([
    db.prepare('SELECT o.place, l.name, l.sign, l.website, o.job FROM officials o JOIN places l ON l.id = o.place WHERE o.person = ? ORDER BY l.name').bind(person.id),
    db.prepare('SELECT page FROM stars WHERE person = ? ORDER BY added DESC').bind(person.id),
    db.prepare(`SELECT (SELECT count(*) FROM answers WHERE reader = ?1 AND created > ?2 AND status = 'ok') + (SELECT count(*) FROM posts p WHERE ${newsFor('?1')} AND p.created > ?2)
      + (SELECT count(*) FROM (${lightsFor('?1', '?3')}) WHERE since > ?2) AS n`).bind(person.id, person.seen, person.admin ? 1 : 0),
    db.prepare("SELECT c.id, c.place, l.name, c.status, c.code, c.email, c.by_google AS byGoogle FROM claims c JOIN places l ON l.id = c.place WHERE c.person = ? AND c.status <> 'yes' ORDER BY c.created DESC LIMIT 5").bind(person.id),
    // Work that waits for the owner: requests of universities, posts that were reported, letters
    db.prepare(`SELECT CASE WHEN ?1 THEN (SELECT count(*) FROM claims WHERE status = 'waiting') + (SELECT count(DISTINCT item) FROM reports) + (SELECT count(*) FROM messages) ELSE 0 END AS n`).bind(person.admin ? 1 : 0),
    db.prepare(`SELECT ${POINTS('?1')} AS n`).bind(person.id),
    db.prepare("SELECT google LIKE 'key:%' AS n FROM people WHERE id = ?").bind(person.id),
  ]);
  const count = (answer: D1Result) => (answer.results[0] as {n: number}).n;
  return {
    name: person.name,
    admin: person.admin,
    keyed: count(keyed) === 1,
    created: person.created,
    points: shown(count(points)),
    offices: offices.results as Office[],
    pages: (pages.results as {page: string}[]).map(row => row.page),
    unread: count(unread),
    claims: claims.results as Claim[],
    waiting: count(waiting),
  };
}

export async function markSeen(db: D1Database, person: Person): Promise<void> {
  await db.prepare('UPDATE people SET seen = ? WHERE id = ?').bind(now(), person.id).run();
}

// --- Leaving ---------------------------------------------------------------------------------------------------

// Takes away what a person wrote. Answers of others stay readable, and so does what was written for a university,
// unless `everything` goes.
export const forget = (db: D1Database, id: string, everything = false): D1PreparedStatement[] =>
  [
    `UPDATE answers SET status = 'gone', body = '' WHERE author = ?1${everything ? '' : ' AND official = 0'}`,
    `UPDATE posts SET answers = (SELECT count(*) FROM answers a WHERE a.post = posts.id AND a.status = 'ok') WHERE id IN (SELECT post FROM answers WHERE author = ?1)`,
    `UPDATE posts SET status = 'gone', title = '', body = '', link = '' WHERE author = ?1${everything ? '' : ' AND official = 0'}`,
    ...['polls', 'ballots', 'saves'].map(table => `DELETE FROM ${table} WHERE post IN (SELECT id FROM posts WHERE author = ?1 AND status = 'gone')`),
    "DELETE FROM reports WHERE item IN (SELECT id FROM posts WHERE author = ?1 AND status = 'gone' UNION SELECT id FROM answers WHERE author = ?1 AND status = 'gone')",
  ].map(statement => db.prepare(statement).bind(id));

export async function leave(db: D1Database, person: Person): Promise<void> {
  const voted = 'SELECT item FROM votes WHERE person = ?1';
  const without = (table: string) => `UPDATE ${table} SET score = score - (SELECT value FROM votes WHERE person = ?1 AND item = ${table}.id) WHERE id IN (${voted})`;
  await db.batch([
    ...forget(db, person.id),
    ...[
      without('posts'),
      without('answers'),
      "UPDATE posts SET author = '' WHERE author = ?1",
      "UPDATE answers SET author = '' WHERE author = ?1",
      "UPDATE answers SET reader = '' WHERE reader = ?1",
      ...['votes', 'stars', 'reports', 'claims', 'officials', 'invites', 'ballots', 'saves', 'sessions'].map(table => `DELETE FROM ${table} WHERE person = ?1`),
      'DELETE FROM people WHERE id = ?1',
    ].map(statement => db.prepare(statement).bind(person.id)),
    db.prepare("DELETE FROM posts WHERE status = 'gone' AND answers = 0 AND author = ''"),
  ]);
}
