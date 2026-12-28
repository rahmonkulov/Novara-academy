// Posts, answers, votes and reports. Server only.
import {Refusal, now, randomCode, within} from './db';
import {forget, type Person} from './people';
import {placeOf, speaksFor, type Place} from './places';
import {
  LIMITS, NEW_FOR, OFFICIAL_KINDS, PER_DAY, PER_PAGE, REPORTS_TO_HIDE, cleanLine, cleanLink, cleanText, hasLink, hotOf, isKind, isTopic, parseDay, placeKey,
  type Kind, type Tab, type Topic,
} from './rules';

export type Post = {
  id: string; kind: Kind; topic: Topic | ''; title: string; text: string; link: string; day: string; status: 'ok' | 'held' | 'gone';
  official: boolean; score: number; answers: number; answered: boolean; created: number; edited: number;
  author: string; job: string; mine: boolean; voted: boolean; place: Place | null;
};
export type Answer = {
  id: string; parent: string; text: string; status: 'ok' | 'held' | 'gone'; official: boolean; score: number; created: number; edited: number;
  author: string; job: string; mine: boolean; voted: boolean;
};

type PostRow = Omit<Post, 'official' | 'answered' | 'mine' | 'voted' | 'place'> & {
  official: number; answered: number; mine: number; voted: number;
  placeId: string; placeName: string | null; sign: string; country: string; website: string;
};
type AnswerRow = Omit<Answer, 'official' | 'mine' | 'voted'> & {official: number; mine: number; voted: number};

// ?1 is the reader, or '' without an account.
const WHOSE = "w.name AS author, coalesce(o.job, '') AS job";
const VOTED = (item: string) => `EXISTS (SELECT 1 FROM votes v WHERE v.item = ${item} AND v.person = ?1) AS voted`;
const POSTS = (text: string) => `
  SELECT p.id, p.kind, p.topic, p.title, ${text} AS text, p.link, p.day, p.status, p.official, p.score, p.answers, p.answered, p.created, p.edited,
    ${WHOSE}, (p.author = ?1 AND ?1 <> '') AS mine, ${VOTED('p.id')},
    p.place AS placeId, l.name AS placeName, l.sign, l.country, l.website
  FROM posts p LEFT JOIN places l ON l.id = p.place LEFT JOIN people w ON w.id = p.author LEFT JOIN officials o ON o.person = p.author AND o.place = p.place`;

const toPost = ({placeId, placeName, sign, country, website, ...row}: PostRow): Post => ({
  ...row,
  author: row.author ?? '',
  official: row.official === 1,
  answered: row.answered === 1,
  mine: row.mine === 1,
  voted: row.voted === 1,
  place: placeId ? {key: placeId, name: placeName ?? '', sign, country, website} : null,
});

// 'own': what I wrote. For the page where a university works: 'waiting' questions and its 'official' posts.
export type FeedQuery = {tab: Tab | 'own' | 'waiting' | 'official'; topic?: string; place?: string | null; places?: string[]; page?: number; most?: number};
export type Feed = {posts: Post[]; more: boolean};

const NEWS = `p.kind IN (${OFFICIAL_KINDS.map(kind => `'${kind}'`).join(', ')})`;

// A page of posts. `places` is My list of a visitor without an account; others have it in the database.
export async function readFeed(db: D1Database, query: FeedQuery, reader: Person | null): Promise<Feed> {
  const most = Math.min(query.most ?? PER_PAGE, PER_PAGE);
  const values: unknown[] = [reader?.id ?? ''];
  const add = (value: unknown) => `?${values.push(value)}`;
  const where = [query.tab === 'own' ? "p.author = ?1 AND ?1 <> '' AND p.status <> 'gone'" : "p.status = 'ok'"];
  if (query.tab === 'news') where.push(NEWS);
  if (query.tab === 'open') where.push("p.kind = 'question' AND p.answers = 0");
  if (query.tab === 'waiting') where.push("p.kind = 'question' AND p.answered = 0");
  if (query.tab === 'official') where.push('p.official = 1');
  if (query.tab === 'mine') where.push(query.places ? `p.place IN (SELECT value FROM json_each(${add(JSON.stringify(query.places))}))` : 'p.place IN (SELECT place FROM stars WHERE person = ?1)');
  if (query.place) where.push(`p.place = ${add(query.place)}`);
  if (isTopic(query.topic)) where.push(`p.topic = ${add(query.topic)}`);
  const {results} = await db
    .prepare(`${POSTS('substr(p.body, 1, 300)')} WHERE ${where.join(' AND ')} ORDER BY ${query.tab === 'popular' ? 'p.hot' : 'p.created'} DESC, p.id LIMIT ${most + 1} OFFSET ${add(Math.max(0, query.page ?? 0) * most)}`)
    .bind(...values)
    .all<PostRow>();
  return {posts: results.slice(0, most).map(toPost), more: results.length > most};
}

export type Thread = {post: Post; answers: Answer[]};

export async function readPost(db: D1Database, id: string, reader: Person | null): Promise<Thread | null> {
  if (!/^p[a-z0-9]{9}$/.test(id)) return null;
  const me = reader?.id ?? '';
  const [found, answers] = await db.batch([
    db.prepare(`${POSTS('p.body')} WHERE p.id = ?2`).bind(me, id),
    db.prepare(`
      SELECT a.id, a.parent, a.body AS text, a.status, a.official, a.score, a.created, a.edited, ${WHOSE}, (a.author = ?1 AND ?1 <> '') AS mine, ${VOTED('a.id')}
      FROM answers a JOIN posts p ON p.id = a.post LEFT JOIN people w ON w.id = a.author LEFT JOIN officials o ON o.person = a.author AND o.place = p.place
      WHERE a.post = ?2 ORDER BY a.official DESC, a.score DESC, a.created LIMIT 500`).bind(me, id),
  ]);
  const row = found.results[0] as PostRow | undefined;
  if (!row) return null;
  // What waits for a check is shown only to its author and to us.
  const hidden = (item: {status: string; mine: number}) => item.status === 'gone' || (item.status === 'held' && !item.mine && !reader?.admin);
  const post = toPost(row);
  if (hidden(row)) Object.assign(post, {title: '', text: '', link: '', author: '', job: ''});
  const rows = answers.results as AnswerRow[];
  if (row.status === 'gone' && !rows.some(answer => answer.status === 'ok')) return null;
  return {
    post,
    answers: rows.map(answer => ({
      ...answer, author: answer.author ?? '', official: answer.official === 1, mine: answer.mine === 1, voted: answer.voted === 1,
      ...(hidden(answer) && {text: '', author: '', job: '', official: false}),
    })),
  };
}

// Answers to what I wrote, newest first.
export type Reply = {id: string; post: string; title: string; text: string; created: number; author: string; official: number; place: string; fresh: number};
export async function readReplies(db: D1Database, person: Person): Promise<Reply[]> {
  const {results} = await db.prepare(`
    SELECT a.id, a.post, p.title, substr(a.body, 1, 240) AS text, a.created, coalesce(w.name, '') AS author, a.official, coalesce(l.name, '') AS place, a.created > ?2 AS fresh
    FROM answers a JOIN posts p ON p.id = a.post LEFT JOIN people w ON w.id = a.author LEFT JOIN places l ON l.id = p.place
    WHERE a.reader = ?1 AND a.status = 'ok' ORDER BY a.created DESC LIMIT 40`).bind(person.id, person.seen).all<Reply>();
  return results;
}

// --- Writing ---------------------------------------------------------------------------------------------------

type Input = Record<string, unknown>;

function checkText(value: unknown, least: number, most: number, what: string): string {
  const text = cleanText(value);
  if ([...text].length < least) throw new Refusal(least < 5 ? `Write ${what} first.` : `${what[0].toUpperCase()}${what.slice(1)} is too short. Say a little more.`);
  if ([...text].length > most) throw new Refusal(`${what[0].toUpperCase()}${what.slice(1)} is too long: ${most.toLocaleString('en-US')} letters at most.`);
  return text;
}

function checkLinks(person: Person, official: boolean, ...texts: string[]) {
  if (!official && !person.admin && now() - person.created < NEW_FOR && texts.some(hasLink)) throw new Refusal('New accounts can add links after one day. Please take the link out for now.');
}

export async function writePost(db: D1Database, person: Person, input: Input): Promise<string> {
  const kind = isKind(input.kind) ? input.kind : 'question';
  const place = input.place ? placeKey(input.place) : '';
  if (place === null) throw new Refusal('We could not find that university.');
  const speaks = place !== '' && (await speaksFor(db, person, place));
  const news = OFFICIAL_KINDS.includes(kind);
  if (news && !speaks) throw new Refusal('Only the university itself can post its news.', 403);
  const official = speaks && (news || input.official === true);
  const title = checkText(cleanLine(input.title), LIMITS.titleMin, LIMITS.title, 'the title');
  const body = checkText(input.text, news ? LIMITS.answerMin : 0, LIMITS.post, 'the text');
  const link = official ? cleanLink(input.link) : '';
  if (official && cleanLine(input.link) && !link) throw new Refusal('This link does not work. It has to start with https://');
  const day = kind === 'deadline' ? parseDay(input.day) : '';
  if (kind === 'deadline' && !day) throw new Refusal('Choose the date of the deadline.');
  checkLinks(person, official, title, body);
  const at = now();
  const twice = await db.prepare("SELECT 1 AS x FROM posts WHERE author = ? AND title = ? AND status <> 'gone' AND created > ?").bind(person.id, title, at - 86400).first();
  if (twice) throw new Refusal('You already posted this today.');
  await within(db, 'post', person.id, PER_DAY.post * (speaks || person.admin ? 5 : 1));
  if (place) await placeOf(db, place);
  const id = `p${randomCode(9)}`;
  await db
    .prepare('INSERT INTO posts (id, kind, place, topic, title, body, link, day, author, official, hot, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, kind, place, isTopic(input.topic) ? input.topic : '', title, body, link, day, person.id, official ? 1 : 0, hotOf(0, 0, at), at)
    .run();
  return id;
}

type Item = {id: string; author: string; status: string; official: number; score: number; created: number; post: string; place: string; answers: number};

// A post or an answer, by its id.
async function itemOf(db: D1Database, id: unknown): Promise<Item & {table: 'posts' | 'answers'}> {
  const [kind] = typeof id === 'string' && /^[pa][a-z0-9]{9}$/.test(id) ? id : '';
  const row = kind === 'p'
    ? await db.prepare('SELECT id, author, status, official, score, created, id AS post, place, answers FROM posts WHERE id = ?').bind(id).first<Item>()
    : kind === 'a'
      ? await db.prepare('SELECT a.id, a.author, a.status, a.official, a.score, a.created, a.post, p.place, p.answers FROM answers a JOIN posts p ON p.id = a.post WHERE a.id = ?').bind(id).first<Item>()
      : null;
  if (!row || row.status === 'gone') throw new Refusal('This is not here any more.', 404);
  return {...row, table: kind === 'p' ? 'posts' : 'answers'};
}

// After something changed: how many answers a post has, whether the university answered, and its place among the popular ones.
async function count(db: D1Database, post: string) {
  const row = await db.prepare(`
    SELECT p.score, p.created, (SELECT count(*) FROM answers a WHERE a.post = p.id AND a.status = 'ok') AS answers,
      EXISTS (SELECT 1 FROM answers a WHERE a.post = p.id AND a.status = 'ok' AND a.official = 1) AS answered
    FROM posts p WHERE p.id = ?`).bind(post).first<{score: number; created: number; answers: number; answered: number}>();
  if (row) await db.prepare('UPDATE posts SET answers = ?, answered = ?, hot = ? WHERE id = ?').bind(row.answers, row.answered, hotOf(row.score, row.answers, row.created), post).run();
}

export async function writeAnswer(db: D1Database, person: Person, input: Input): Promise<string> {
  const post = await itemOf(db, input.post);
  if (post.table !== 'posts' || post.status !== 'ok') throw new Refusal('This post is closed.', 404);
  const parent = input.parent ? await itemOf(db, input.parent) : null;
  if (parent && (parent.table !== 'answers' || parent.post !== post.id)) throw new Refusal('This answer is not here any more.', 404);
  const text = checkText(input.text, LIMITS.answerMin, LIMITS.answer, 'your answer');
  const official = input.official === true && post.place !== '' && (await speaksFor(db, person, post.place));
  checkLinks(person, official, text);
  await within(db, 'answer', person.id, PER_DAY.answer * (official ? 5 : 1));
  const id = `a${randomCode(9)}`;
  const reader = (parent ?? post).author;
  await db
    .prepare('INSERT INTO answers (id, post, parent, reader, body, author, official, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
    .bind(id, post.id, parent?.id ?? '', reader === person.id ? '' : reader, text, person.id, official ? 1 : 0, now())
    .run();
  await count(db, post.id);
  return id;
}

export async function edit(db: D1Database, person: Person, input: Input): Promise<void> {
  const item = await itemOf(db, input.id);
  if (item.author !== person.id) throw new Refusal('Only the author can change this.', 403);
  const post = item.table === 'posts';
  const text = checkText(input.text, post ? 0 : LIMITS.answerMin, post ? LIMITS.post : LIMITS.answer, post ? 'the text' : 'your answer');
  checkLinks(person, item.official === 1, text);
  if (post) {
    const title = checkText(cleanLine(input.title), LIMITS.titleMin, LIMITS.title, 'the title');
    checkLinks(person, item.official === 1, title);
    await db.prepare('UPDATE posts SET title = ?, body = ?, edited = ? WHERE id = ?').bind(title, text, now(), item.id).run();
  } else await db.prepare('UPDATE answers SET body = ?, edited = ? WHERE id = ?').bind(text, now(), item.id).run();
}

const GONE = {
  posts: "UPDATE posts SET status = 'gone', title = '', body = '', link = '' WHERE id = ?",
  answers: "UPDATE answers SET status = 'gone', body = '' WHERE id = ?",
};

export async function remove(db: D1Database, person: Person, id: unknown): Promise<void> {
  const item = await itemOf(db, id);
  if (item.author !== person.id && !person.admin) throw new Refusal('Only the author can delete this.', 403);
  await db.batch([db.prepare(GONE[item.table]).bind(item.id), db.prepare('DELETE FROM reports WHERE item = ?').bind(item.id)]);
  if (item.table === 'answers') await count(db, item.post);
}

export async function vote(db: D1Database, person: Person, id: unknown, on: boolean): Promise<number> {
  const item = await itemOf(db, id);
  if (item.author === person.id) throw new Refusal('You wrote this one yourself.');
  await within(db, 'vote', person.id, PER_DAY.vote);
  await db.batch([
    on
      ? db.prepare('INSERT INTO votes (person, item) VALUES (?, ?) ON CONFLICT DO NOTHING').bind(person.id, item.id)
      : db.prepare('DELETE FROM votes WHERE person = ? AND item = ?').bind(person.id, item.id),
    db.prepare(`UPDATE ${item.table} SET score = (SELECT count(*) FROM votes WHERE item = ?1) WHERE id = ?1`).bind(item.id),
  ]);
  if (item.table === 'posts') await count(db, item.id);
  return (await db.prepare(`SELECT score FROM ${item.table} WHERE id = ?`).bind(item.id).first<{score: number}>())?.score ?? 0;
}

// A post that several people report waits for a check. What a university says stays up until we have looked at it.
export async function report(db: D1Database, person: Person, input: Input): Promise<void> {
  const item = await itemOf(db, input.id);
  const reason = cleanLine(input.reason).slice(0, LIMITS.reason);
  if (!reason) throw new Refusal('Say what is wrong with it.');
  await within(db, 'report', person.id, PER_DAY.report);
  await db.prepare('INSERT INTO reports (item, person, reason, created) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING').bind(item.id, person.id, reason, now()).run();
  const row = await db.prepare('SELECT count(*) AS n FROM reports WHERE item = ?').bind(item.id).first<{n: number}>();
  if (row!.n < REPORTS_TO_HIDE || item.official || item.status !== 'ok') return;
  await db.prepare(`UPDATE ${item.table} SET status = 'held' WHERE id = ?`).bind(item.id).run();
  if (item.table === 'answers') await count(db, item.post);
}

// What the owner of the site decides about a reported post: it stays, it goes, or its author goes too.
export async function judge(db: D1Database, person: Person, input: Input): Promise<void> {
  if (!person.admin) throw new Refusal('Not allowed.', 403);
  const item = await itemOf(db, input.id);
  const {verdict} = input;
  if (verdict !== 'keep' && verdict !== 'remove' && verdict !== 'ban') throw new Refusal('Not allowed.');
  await db.batch([
    db.prepare(verdict === 'keep' ? `UPDATE ${item.table} SET status = 'ok' WHERE id = ?` : GONE[item.table]).bind(item.id),
    db.prepare('DELETE FROM reports WHERE item = ?').bind(item.id),
    ...(verdict === 'ban' && item.author && item.author !== person.id
      ? [
          ...forget(db, item.author, true),
          db.prepare('UPDATE people SET banned = 1 WHERE id = ?').bind(item.author),
          ...['officials', 'sessions', 'claims'].map(table => db.prepare(`DELETE FROM ${table} WHERE person = ?`).bind(item.author)),
        ]
      : []),
  ]);
  if (item.table === 'answers') await count(db, item.post);
}
