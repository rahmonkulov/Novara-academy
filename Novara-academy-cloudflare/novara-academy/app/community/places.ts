// Universities in the community: who speaks for them, how they ask for that, and what they say about themselves. Server only.
import {env} from 'cloudflare:workers';
import {buildDetailUrl, toDetail} from '../colleges-lib';
import {initials, signOf} from '../initials';
import {UpstreamError, fetchJson} from '../server-cache';
import {buildWorldDetailUrl, toWorldDetail} from '../world-lib';
import {Refusal, digest, now, randomCode, within} from './db';
import {ABROAD, FIRST, firstOf, firstPlace} from './first';
import {INVITED, type Invited} from './invites';
import {readAs, type Person, type Reader} from './people';
import {readFeed, type Post} from './posts';
import {LIMITS, PER_DAY, cleanLine, cleanLink, cleanText, isEmail, placeKey, sameUniversity} from './rules';

export type Place = {key: string; name: string; sign: string; country: string; website: string};

const config = () => env as unknown as Record<string, string | undefined>;

// Name, country and website as the lists of the site have them.
async function lookUp(key: string): Promise<Place> {
  if (key.startsWith('us-')) {
    const {results} = await fetchJson<{results?: Record<string, unknown>[]}>(buildDetailUrl(Number(key.slice(3)), config().SCORECARD_API_KEY || 'DEMO_KEY'));
    if (!results?.[0]) throw new UpstreamError(404);
    const college = toDetail(results[0]);
    return {key, name: college.name, sign: initials(college.name), country: 'United States', website: college.website ?? ''};
  }
  const headers: Record<string, string> = config().OPENALEX_API_KEY ? {Authorization: `Bearer ${config().OPENALEX_API_KEY}`} : {};
  const university = toWorldDetail(await fetchJson<Record<string, unknown>>(buildWorldDetailUrl(key), headers));
  return {key, name: university.name, sign: signOf(university), country: university.country, website: university.website ?? ''};
}

const readPlace = (db: D1Database, key: string) =>
  db.prepare('SELECT id AS key, name, sign, country, website FROM places WHERE id = ?').bind(key).first<Place>();

export const findPlace = async (db: D1Database, key: string): Promise<Place> =>
  firstPlace(key) ??
  (await readPlace(db, key)) ??
  lookUp(key).catch(error => {
    if (error instanceof UpstreamError && error.status === 404) throw new Refusal('We could not find that university.', 404);
    throw new Refusal('We could not look up this university right now. Please try again in a minute.', 503);
  });

// A university that someone writes about, joins or asks for. The first time it is kept, for the lists.
export async function placeOf(db: D1Database, key: string): Promise<Place> {
  const place = await findPlace(db, key);
  await db.prepare('INSERT INTO places (id, name, sign, country, website) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(key, place.name, place.sign, place.country, place.website).run();
  return place;
}

// Keeps the names of universities that someone put on their list. A long list from before the account comes at once, so
// only a few are looked up now; the others get their name when someone writes in their community.
export async function nameThem(db: D1Database, pages: unknown, most = 4): Promise<void> {
  const keys = [...new Set((Array.isArray(pages) ? pages : []).map(placeKey).filter(key => key !== null))];
  const {results} = await db.prepare('SELECT id FROM places WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(keys)).all<{id: string}>();
  const known = new Set(results.map(row => row.id));
  await Promise.all(keys.filter(key => !known.has(key)).slice(0, most).map(key => placeOf(db, key).catch(() => null)));
}

export const speaksFor = async (db: D1Database, person: Person, place: string): Promise<boolean> =>
  Boolean(await db.prepare('SELECT 1 AS x FROM officials WHERE person = ? AND place = ?').bind(person.id, place).first());

// --- Communities ----------------------------------------------------------------------------------------------

// Every university has one. `members` are the people who have it on their list, `open`: the university itself is here.
export type Community = Place & {short: string; city: string; members: number; posts: number; open: boolean; joined: boolean};
type CommunityRow = {key: string; name: string | null; sign: string; country: string; website: string; members: number; posts: number; open: number; joined: number};

function toCommunity(row: CommunityRow): Community | null {
  const first = firstOf(row.key);
  const place = firstPlace(row.key) ?? (row.name === null ? null : {key: row.key, name: row.name, sign: row.sign, country: row.country, website: row.website});
  return place && {...place, short: first?.short ?? place.name, city: first?.city ?? '', members: row.members, posts: row.posts, open: row.open === 1, joined: row.joined === 1};
}

// The numbers of the universities that `keys` gives, an SQL query with the column "key". ?1 is the reader.
const COMMUNITIES = (keys: string) => `
  SELECT k.key, l.name, l.sign, l.country, l.website,
    (SELECT count(DISTINCT person) FROM stars WHERE place = k.key) AS members,
    (SELECT count(*) FROM posts WHERE place = k.key AND status = 'ok') AS posts,
    EXISTS (SELECT 1 FROM officials WHERE place = k.key) AS open,
    EXISTS (SELECT 1 FROM stars WHERE place = k.key AND person = ?1) AS joined
  FROM (${keys}) k LEFT JOIN places l ON l.id = k.key`;
// The communities that open first, and those where something happens.
const LISTED = `
  SELECT value AS key FROM json_each(?2)
  UNION SELECT place FROM (SELECT place FROM stars GROUP BY place ORDER BY count(DISTINCT person) DESC LIMIT 40)
  UNION SELECT place FROM (SELECT place FROM posts WHERE place <> '' AND status = 'ok' GROUP BY place ORDER BY count(*) DESC LIMIT 40)`;
const FIRST_KEYS = JSON.stringify(FIRST.map(place => place.key));

// Counting all members takes the database much more work than anything else here, and the numbers are the same for
// everyone. So they are kept for a few minutes. Only finished numbers are kept, never the promise of them: when the
// visitor who asked first leaves, Cloudflare stops that work, and everyone who waits for it would wait forever.
const COUNTED = 5 * 60;
let counted: {db: D1Database; at: number; rows: CommunityRow[]} | null = null;
// A light went on or off: the list should not wait to say so.
export function countAgain(): void {
  counted = null;
}
async function countedRows(db: D1Database): Promise<CommunityRow[]> {
  if (counted?.db === db && counted.at > now() - COUNTED) return counted.rows;
  const {results} = await readAs(db, COMMUNITIES(LISTED), null, FIRST_KEYS).all<CommunityRow>();
  counted = {db, at: now(), rows: results};
  return results;
}

// The first communities in their order, then the others, and all that the reader joined.
export async function readCommunities(db: D1Database, reader: Reader): Promise<Community[]> {
  const [all, joined] = await Promise.all([
    countedRows(db),
    reader ? readAs(db, COMMUNITIES("SELECT DISTINCT place AS key FROM stars WHERE person = ?1 AND ?1 <> ''"), reader).all<CommunityRow>().then(answer => answer.results) : [],
  ]);
  const rows = new Map([...all, ...joined].map(row => [row.key, row]));
  const order = new Map(FIRST.map((place, i) => [place.key, i]));
  const at = (community: Community) => order.get(community.key) ?? FIRST.length;
  return [...rows.values()].map(toCommunity).filter(community => community !== null)
    .sort((a, b) => at(a) - at(b) || b.members + b.posts - a.members - a.posts || a.name.localeCompare(b.name));
}

// One community, with what the university says about itself.
export type CommunityPage = Community & {about: string; apply: string; contact: string; jobs: string[]};
export async function readCommunity(db: D1Database, key: string, reader: Reader): Promise<CommunityPage> {
  if (key === ABROAD.key) {
    const row = await db.prepare("SELECT count(*) AS n FROM posts WHERE place = '' AND status = 'ok'").first<{n: number}>();
    return {...ABROAD, short: ABROAD.name, city: '', members: 0, posts: row?.n ?? 0, open: false, joined: false, about: '', apply: '', contact: '', jobs: []};
  }
  const [place, [numbers, own, jobs]] = await Promise.all([
    findPlace(db, key),
    db.batch([
      readAs(db, COMMUNITIES('SELECT ?2 AS key'), reader, key),
      db.prepare('SELECT about, apply, contact FROM places WHERE id = ?').bind(key),
      db.prepare('SELECT job FROM officials WHERE place = ? GROUP BY job ORDER BY min(since) LIMIT 6').bind(key),
    ]),
  ]);
  const community = toCommunity({...(numbers.results[0] as CommunityRow), ...place})!;
  return {
    ...community,
    ...((own.results[0] ?? {about: '', apply: '', contact: ''}) as Pick<CommunityPage, 'about' | 'apply' | 'contact'>),
    jobs: (jobs.results as {job: string}[]).map(row => row.job),
  };
}

// --- On the page of a university ------------------------------------------------------------------------------

// `open`: someone from the university answers here.
export type Corner = {place: string; open: boolean; saved: number; count: number; about: string; apply: string; contact: string; edited: number; posts: Post[]; more: boolean};

export async function readCorner(db: D1Database, key: string, reader: Reader, most: number): Promise<Corner> {
  const [feed, [own, counts]] = await Promise.all([
    readFeed(db, {tab: 'all', place: key, most}, reader),
    db.batch([
      db.prepare('SELECT about, apply, contact, edited FROM places WHERE id = ?').bind(key),
      db.prepare(`SELECT EXISTS (SELECT 1 FROM officials WHERE place = ?1) AS open, (SELECT count(DISTINCT person) FROM stars WHERE place = ?1) AS saved,
        (SELECT count(*) FROM posts WHERE place = ?1 AND status = 'ok') AS count`).bind(key),
    ]),
  ]);
  const {open, saved, count} = counts.results[0] as {open: number; saved: number; count: number};
  const page = (own.results[0] ?? {about: '', apply: '', contact: '', edited: 0}) as Pick<Corner, 'about' | 'apply' | 'contact' | 'edited'>;
  return {place: key, open: open === 1, saved, count, ...page, ...feed};
}

// --- "I work at this university" -------------------------------------------------------------------------------

export type Claimed = {code: string; byGoogle: boolean; same: boolean};

export async function claim(db: D1Database, person: Person, input: Record<string, unknown>): Promise<Claimed> {
  const key = placeKey(input.place);
  if (!key) throw new Refusal('Choose your university first.');
  const [name, job, email] = [cleanLine(input.name), cleanLine(input.job), cleanLine(input.email).toLowerCase()];
  if (name.length < 3 || name.length > LIMITS.person) throw new Refusal('Write your full name.');
  if (job.length < 3 || job.length > LIMITS.job) throw new Refusal('Write what you do there, for example “International admissions”.');
  if (!isEmail(email)) throw new Refusal('This email address does not look right.');
  const place = await placeOf(db, key);
  if (await speaksFor(db, person, key)) throw new Refusal('You already speak for this university.');
  await within(db, 'claim', person.id, PER_DAY.claim);
  const byGoogle = person.mail !== '' && (await digest(email)) === person.mail;
  const code = `NOVARA-${randomCode(6).toUpperCase()}`;
  // One request for a university at a time. A new one takes the place of the old one.
  await db.batch([
    db.prepare("DELETE FROM claims WHERE person = ? AND place = ? AND status <> 'yes'").bind(person.id, key),
    db.prepare("INSERT INTO claims (id, person, place, name, job, email, by_google, code, status, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'waiting', ?)")
      .bind(`c${randomCode(9)}`, person.id, key, name, job, email, byGoogle ? 1 : 0, code, now()),
  ]);
  return {code, byGoogle, same: sameUniversity(email, place.website)};
}

export async function decide(db: D1Database, person: Person, input: Record<string, unknown>): Promise<void> {
  if (!person.admin) throw new Refusal('Not allowed.', 403);
  const row = await db.prepare("SELECT id, person, place, job FROM claims WHERE id = ? AND status = 'waiting'").bind(String(input.id)).first<{id: string; person: string; place: string; job: string}>();
  if (!row) throw new Refusal('This request is not here any more.', 404);
  const yes = input.yes === true;
  await db.batch([
    db.prepare('UPDATE claims SET status = ? WHERE id = ?').bind(yes ? 'yes' : 'no', row.id),
    ...(yes ? [db.prepare('INSERT INTO officials (person, place, job, since) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(row.person, row.place, row.job, now())] : []),
  ]);
  countAgain();
}

// Someone does not work there any more.
export async function dismiss(db: D1Database, person: Person, input: Record<string, unknown>): Promise<void> {
  if (!person.admin) throw new Refusal('Not allowed.', 403);
  await db.prepare('DELETE FROM officials WHERE place = ? AND person = (SELECT id FROM people WHERE name = ?)').bind(String(input.place), String(input.name)).run();
  countAgain();
}

// --- The page where a university works -------------------------------------------------------------------------

export type OfficeView = {
  place: Place; about: string; apply: string; contact: string; pinned: string;
  saved: number; questions: number; answered: number; news: number;
  waiting: Post[]; own: Post[]; people: {name: string; job: string; since: number}[];
};

export async function readOffice(db: D1Database, person: Person, id: unknown): Promise<OfficeView> {
  const key = placeKey(id);
  if (!key || !(person.admin || (await speaksFor(db, person, key)))) throw new Refusal('This page is for people who work at the university.', 403);
  const place = await placeOf(db, key);
  const [[page, counts, people], waiting, own] = await Promise.all([
    db.batch([
      db.prepare('SELECT about, apply, contact, pinned FROM places WHERE id = ?').bind(key),
      db.prepare(`SELECT (SELECT count(DISTINCT person) FROM stars WHERE place = ?1) AS saved,
        (SELECT count(*) FROM posts WHERE place = ?1 AND status = 'ok' AND kind = 'question') AS questions,
        (SELECT count(*) FROM posts WHERE place = ?1 AND status = 'ok' AND kind = 'question' AND answered = 1) AS answered,
        (SELECT count(*) FROM posts WHERE place = ?1 AND status = 'ok' AND official = 1) AS news`).bind(key),
      db.prepare('SELECT w.name, o.job, o.since FROM officials o JOIN people w ON w.id = o.person WHERE o.place = ? ORDER BY o.since').bind(key),
    ]),
    waitingFor(db, key, person),
    ownPosts(db, key, person),
  ]);
  return {
    place,
    ...(page.results[0] as Pick<OfficeView, 'about' | 'apply' | 'contact' | 'pinned'>),
    ...(counts.results[0] as Pick<OfficeView, 'saved' | 'questions' | 'answered' | 'news'>),
    waiting,
    own,
    people: people.results as OfficeView['people'],
  };
}

// Questions that the university has not answered yet, and what it posted itself.
const waitingFor = async (db: D1Database, key: string, person: Person) => (await readFeed(db, {tab: 'waiting', place: key}, person)).posts;
const ownPosts = async (db: D1Database, key: string, person: Person) => (await readFeed(db, {tab: 'official', place: key}, person)).posts;

// What a university says on its own page.
export async function savePage(db: D1Database, person: Person, input: Record<string, unknown>): Promise<void> {
  const key = placeKey(input.place);
  if (!key || !(await speaksFor(db, person, key))) throw new Refusal('This page is for people who work at the university.', 403);
  const [about, apply, contact] = [cleanText(input.about), cleanLink(input.apply), cleanLine(input.contact).toLowerCase()];
  if ([...about].length > LIMITS.about) throw new Refusal(`The text is too long: ${LIMITS.about} letters at most.`);
  if (cleanLine(input.apply) && !apply) throw new Refusal('This link does not work. It has to start with https://');
  if (contact && !isEmail(contact)) throw new Refusal('This email address does not look right.');
  await db.prepare('UPDATE places SET about = ?, apply = ?, contact = ?, edited = ? WHERE id = ?').bind(about, apply, contact, now(), key).run();
}

// --- The page of the owner of the site -------------------------------------------------------------------------

export type Desk = {
  claims: {id: string; place: string; university: string; website: string; name: string; job: string; email: string; byGoogle: number; code: string; created: number; person: string; same: boolean}[];
  reports: {item: string; count: number; reasons: string; post: string; title: string; text: string; status: string; author: string; official: number}[];
  messages: {id: string; email: string; text: string; created: number}[];
  officials: {place: string; university: string; name: string; job: string; since: number}[];
  invites: Invited[];
  people: number; posts: number; answers: number; week: number;
};

export async function readDesk(db: D1Database, person: Person): Promise<Desk> {
  if (!person.admin) throw new Refusal('Not allowed.', 403);
  const [claims, reports, messages, officials, counts, invites] = await db.batch([
    db.prepare(`SELECT c.id, c.place, l.name AS university, l.website, c.name, c.job, c.email, c.by_google AS byGoogle, c.code, c.created, coalesce(w.name, '') AS person
      FROM claims c JOIN places l ON l.id = c.place LEFT JOIN people w ON w.id = c.person WHERE c.status = 'waiting' ORDER BY c.created LIMIT 100`),
    db.prepare(`SELECT r.item, count(*) AS count, group_concat(r.reason, char(10)) AS reasons, coalesce(p.id, q.id) AS post, coalesce(p.title, q.title) AS title,
        coalesce(p.body, a.body) AS text, coalesce(p.status, a.status) AS status, coalesce(w.name, '') AS author, coalesce(p.official, a.official) AS official
      FROM reports r LEFT JOIN posts p ON p.id = r.item LEFT JOIN answers a ON a.id = r.item LEFT JOIN posts q ON q.id = a.post LEFT JOIN people w ON w.id = coalesce(p.author, a.author)
      GROUP BY r.item ORDER BY count(*) DESC LIMIT 100`),
    db.prepare('SELECT id, email, body AS text, created FROM messages ORDER BY created LIMIT 100'),
    db.prepare('SELECT o.place, l.name AS university, w.name, o.job, o.since FROM officials o JOIN places l ON l.id = o.place JOIN people w ON w.id = o.person ORDER BY o.since DESC LIMIT 200'),
    db.prepare(`SELECT (SELECT count(*) FROM people) AS people, (SELECT count(*) FROM posts WHERE status = 'ok') AS posts, (SELECT count(*) FROM answers WHERE status = 'ok') AS answers,
      (SELECT count(*) FROM people WHERE created > ?) AS week`).bind(now() - 7 * 86400),
    db.prepare(INVITED),
  ]);
  return {
    claims: (claims.results as Omit<Desk['claims'][number], 'same'>[]).map(row => ({...row, same: sameUniversity(row.email, row.website)})),
    reports: reports.results as Desk['reports'],
    messages: messages.results as Desk['messages'],
    officials: officials.results as Desk['officials'],
    invites: invites.results as Invited[],
    ...(counts.results[0] as Pick<Desk, 'people' | 'posts' | 'answers' | 'week'>),
  };
}

export async function writeMessage(db: D1Database, who: string, input: Record<string, unknown>): Promise<void> {
  const [email, text] = [cleanLine(input.email), cleanText(input.text)];
  if (email && !isEmail(email)) throw new Refusal('This email address does not look right.');
  if (text.length < 5) throw new Refusal('Write your message first.');
  if ([...text].length > LIMITS.message) throw new Refusal(`The message is too long: ${LIMITS.message.toLocaleString('en-US')} letters at most.`);
  await within(db, 'message', who, PER_DAY.message);
  await db.prepare('INSERT INTO messages (id, email, body, created) VALUES (?, ?, ?, ?)').bind(`m${randomCode(9)}`, email, text, now()).run();
}

export async function closeMessage(db: D1Database, person: Person, id: unknown): Promise<void> {
  if (!person.admin) throw new Refusal('Not allowed.', 403);
  await db.prepare('DELETE FROM messages WHERE id = ?').bind(String(id)).run();
}
