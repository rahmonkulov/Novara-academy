// Posts, answers, votes and reports. Server only.
import {Refusal, now, randomCode, within} from './db';
import {ABROAD, shortOf} from './first';
import {plainOf} from './format';
import {forget, lightsFor, newsFor, readAs, type Person, type Reader} from './people';
import {placeOf, speaksFor, type Place} from './places';
import {
  FOLDED_AT, LIMITS, NEW_FOR, OFFICIAL_KINDS, PER_DAY, PER_PAGE, POLL, RANGE_DAYS, REPORTS_TO_HIDE, cleanLine, cleanLink, cleanText, hasLink, hotOf, isKind, isTopic, parseDay, placeKey, shown, usualSort,
  type Kind, type Range, type Sort, type Tab, type Topic,
} from './rules';

export type Voted = 1 | 0 | -1; // what the reader voted
// counts: how many chose each option. null until the reader has chosen too, or the poll is over. mine: -1 is nothing yet.
export type Poll = {options: string[]; closes: number; total: number; counts: number[] | null; mine: number};
export type Post = {
  id: string; kind: Kind; topic: Topic | ''; title: string; text: string; link: string; day: string; status: 'ok' | 'held' | 'gone';
  official: boolean; score: number; answers: number; answered: boolean; pinned: boolean; created: number; edited: number;
  author: string; job: string; mine: boolean; vote: Voted; saved: boolean; poll: Poll | null; place: Place | null;
};
export type Answer = {
  id: string; parent: string; text: string; status: 'ok' | 'held' | 'gone'; official: boolean; score: number; folded: boolean; created: number; edited: number;
  author: string; job: string; mine: boolean; vote: Voted;
};

type PostRow = Omit<Post, 'official' | 'answered' | 'pinned' | 'mine' | 'saved' | 'poll' | 'place'> & {
  official: number; answered: number; pinned: number; mine: number; saved: number; poll: string | null;
  placeId: string; placeName: string | null; sign: string; country: string; website: string;
};
type AnswerRow = Omit<Answer, 'official' | 'folded' | 'mine'> & {official: number; mine: number};

// ?1 is the reader, or '' without an account.
const WHOSE = "w.name AS author, coalesce(o.job, '') AS job";
const VOTE = (item: string) => `coalesce((SELECT v.value FROM votes v WHERE v.item = ${item} AND v.person = ?1), 0) AS vote`;
const PINNED = "(p.place <> '' AND l.pinned = p.id)";
const POLLED = `CASE WHEN p.kind = 'poll' THEN (SELECT json_object('options', json(q.options), 'closes', q.closes,
      'mine', coalesce((SELECT choice FROM ballots WHERE post = p.id AND person = ?1), -1),
      'chosen', json((SELECT json_group_array(json_array(choice, n)) FROM (SELECT choice, count(*) AS n FROM ballots WHERE post = p.id GROUP BY choice))))
    FROM polls q WHERE q.post = p.id) END AS poll`;
const POSTS = (text: string) => `
  SELECT p.id, p.kind, p.topic, p.title, ${text} AS text, p.link, p.day, p.status, p.official, p.score, p.answers, p.answered, ${PINNED} AS pinned, p.created, p.edited,
    ${WHOSE}, (p.author = ?1 AND ?1 <> '') AS mine, ${VOTE('p.id')}, EXISTS (SELECT 1 FROM saves k WHERE k.person = ?1 AND k.post = p.id) AS saved, ${POLLED},
    p.place AS placeId, l.name AS placeName, l.sign, l.country, l.website
  FROM posts p LEFT JOIN places l ON l.id = p.place LEFT JOIN people w ON w.id = p.author LEFT JOIN officials o ON o.person = p.author AND o.place = p.place`;

function toPoll(row: string | null): Poll | null {
  if (!row) return null;
  const {options, closes, mine, chosen} = JSON.parse(row) as {options: string[]; closes: number; mine: number; chosen: [choice: number, count: number][]};
  const counts = options.map((_, i) => chosen.find(([choice]) => choice === i)?.[1] ?? 0);
  return {options, closes, mine, total: counts.reduce((sum, count) => sum + count, 0), counts: mine >= 0 || closes <= now() ? counts : null};
}

const toPost = ({placeId, placeName, sign, country, website, poll, saved, ...row}: PostRow): Post => ({
  ...row,
  poll: toPoll(poll),
  saved: saved === 1,
  score: shown(row.score),
  author: row.author ?? '',
  official: row.official === 1,
  answered: row.answered === 1,
  pinned: row.pinned === 1,
  mine: row.mine === 1,
  place: placeId ? {key: placeId, name: placeName ?? '', sign, country, website} : null,
});

// 'saved': what I keep for later. 'by': what `author` wrote as a person. For the page where a university works:
// 'waiting' questions and its 'official' posts.
export type FeedQuery = {
  tab: Tab | 'saved' | 'by' | 'waiting' | 'official'; sort?: Sort; range?: Range; topic?: string; q?: string; author?: string; place?: string | null; places?: string[]; page?: number; most?: number;
};
export type Feed = {posts: Post[]; more: boolean};

const NEWS = `p.kind IN (${OFFICIAL_KINDS.map(kind => `'${kind}'`).join(', ')})`;
const ORDER: Record<Sort, string> = {hot: 'p.hot DESC', new: 'p.created DESC', top: 'p.score DESC, p.created DESC', open: 'p.created DESC'};
// "For you": a post in a community of the reader counts like one with ten times the votes. Only the hottest posts are
// looked at, so the list stays quick when there are many.
const FOR_READER = "p.hot + (p.place <> '' AND p.place IN (SELECT place FROM stars WHERE person = ?1)) DESC";
const HOTTEST = "p.id IN (SELECT id FROM posts WHERE status = 'ok' ORDER BY hot DESC LIMIT 400)";

// What someone types in the search box: at most six words, and a post has to have them all.
const wordsOf = (q: string | undefined): string[] => cleanLine(q).slice(0, LIMITS.search).split(' ').filter(Boolean).slice(0, 6);

// A page of posts. `places` is My list of a visitor without an account; others have it in the database.
export async function readFeed(db: D1Database, query: FeedQuery, reader: Reader): Promise<Feed> {
  const most = Math.min(query.most ?? PER_PAGE, PER_PAGE);
  const sort = query.sort ?? usualSort(query.tab);
  const values: unknown[] = [];
  const add = (value: unknown) => `?${values.push(value) + 1}`;
  const where = ["p.status = 'ok'"];
  // On their own page people also see what waits for a check.
  if (query.tab === 'by') where.splice(0, 1, `(p.status = 'ok' OR (p.status = 'held' AND p.author = ?1)) AND p.author = ${add(query.author ?? '')} AND p.official = 0`);
  if (query.tab === 'saved') where.push('p.id IN (SELECT post FROM saves WHERE person = ?1)');
  if (query.tab === 'news') where.push(NEWS);
  if (sort === 'open') where.push("p.kind = 'question' AND p.answers = 0");
  if (sort === 'top' && query.range && RANGE_DAYS[query.range]) where.push(`p.created > ${add(now() - RANGE_DAYS[query.range] * 86400)}`);
  if (query.tab === 'waiting') where.push("p.kind = 'question' AND p.answered = 0");
  if (query.tab === 'official') where.push('p.official = 1');
  if (query.tab === 'mine') where.push(query.places ? `p.place IN (SELECT value FROM json_each(${add(JSON.stringify(query.places))}))` : 'p.place IN (SELECT place FROM stars WHERE person = ?1)');
  if (query.place) where.push(`p.place = ${add(query.place === ABROAD.key ? '' : query.place)}`);
  if (isTopic(query.topic)) where.push(`p.topic = ${add(query.topic)}`);
  for (const word of wordsOf(query.q)) {
    const like = add(`%${word.replace(/[\\%_]/g, '\\$&')}%`);
    where.push(`(p.title LIKE ${like} ESCAPE '\\' OR p.body LIKE ${like} ESCAPE '\\')`);
  }
  const personal = Boolean(reader) && query.tab === 'all' && sort === 'hot' && !query.place && !query.q && !query.topic;
  if (personal) where.push(HOTTEST);
  // In its community the pinned post stands on top. What someone kept last comes first.
  const order = query.tab === 'saved' ? '(SELECT added FROM saves WHERE person = ?1 AND post = p.id) DESC' : `${query.place && sort === 'hot' ? `${PINNED} DESC, ` : ''}${personal ? FOR_READER : ORDER[sort]}`;
  const page = add(Math.max(0, query.page ?? 0) * most);
  const {results} = await readAs(db, `${POSTS('substr(p.body, 1, 420)')} WHERE ${where.join(' AND ')} ORDER BY ${order}, p.id LIMIT ${most + 1} OFFSET ${page}`, reader, ...values).all<PostRow>();
  return {posts: results.slice(0, most).map(row => ({...toPost(row), text: plainOf(row.text).slice(0, 300)})), more: results.length > most};
}

export type Thread = {post: Post; answers: Answer[]};

export async function readPost(db: D1Database, id: string, reader: Reader): Promise<Thread | null> {
  if (!/^p[a-z0-9]{9}$/.test(id)) return null;
  const [found, answers, checks] = await db.batch([
    readAs(db, `${POSTS('p.body')} WHERE p.id = ?2`, reader, id),
    readAs(db, `
      SELECT a.id, a.parent, a.body AS text, a.status, a.official, a.score, a.created, a.edited, ${WHOSE}, (a.author = ?1 AND ?1 <> '') AS mine, ${VOTE('a.id')}
      FROM answers a JOIN posts p ON p.id = a.post LEFT JOIN people w ON w.id = a.author LEFT JOIN officials o ON o.person = a.author AND o.place = p.place
      WHERE a.post = ?2 ORDER BY a.official DESC, a.score DESC, a.created LIMIT 500`, reader, id),
    readAs(db, 'SELECT EXISTS (SELECT 1 FROM people WHERE id = ?1 AND admin = 1) AS yes', reader),
  ]);
  const row = found.results[0] as PostRow | undefined;
  if (!row) return null;
  // What waits for a check is shown only to its author and to us.
  const owner = (checks.results[0] as {yes: number}).yes === 1;
  const hidden = (item: {status: string; mine: number}) => item.status === 'gone' || (item.status === 'held' && !item.mine && !owner);
  const post = toPost(row);
  if (hidden(row)) Object.assign(post, {title: '', text: '', link: '', author: '', job: '', poll: null});
  const rows = answers.results as AnswerRow[];
  if (row.status === 'gone' && !rows.some(answer => answer.status === 'ok')) return null;
  return {
    post,
    answers: rows.map(answer => ({
      ...answer, score: shown(answer.score), folded: answer.score <= FOLDED_AT && answer.official !== 1, author: answer.author ?? '', official: answer.official === 1, mine: answer.mine === 1,
      ...(hidden(answer) && {text: '', author: '', job: '', official: false}),
    })),
  };
}

// What a person is told about, newest first: answers to what they wrote, news from universities they joined, and which
// of these turned on their light.
export type Note = {kind: 'answer' | 'news' | 'light'; id: string; post: string; title: string; text: string; created: number; author: string; official: number; place: string; fresh: number};
export async function readNotes(db: D1Database, person: Person): Promise<Note[]> {
  const {results} = await db.prepare(`
    SELECT 'answer' AS kind, a.id, a.post, p.title, substr(a.body, 1, 240) AS text, a.created, coalesce(w.name, '') AS author, a.official, p.place AS key, coalesce(l.name, '') AS name, a.created > ?2 AS fresh
    FROM answers a JOIN posts p ON p.id = a.post LEFT JOIN people w ON w.id = a.author LEFT JOIN places l ON l.id = p.place
    WHERE a.reader = ?1 AND a.status = 'ok'
    UNION ALL
    SELECT 'news', p.id, p.id, p.title, substr(p.body, 1, 240), p.created, '', 1, l.id, l.name, p.created > ?2
    FROM posts p JOIN places l ON l.id = p.place WHERE ${newsFor('?1')}
    UNION ALL
    SELECT 'light', l.id, l.id, '', '', o.since, '', 1, l.id, l.name, o.since > ?2
    FROM (${lightsFor('?1', '?3')}) o JOIN places l ON l.id = o.place
    ORDER BY created DESC LIMIT 40`).bind(person.id, person.seen, person.admin ? 1 : 0).all<Omit<Note, 'place'> & Named>();
  return results.map(({key, name, ...row}) => ({...row, place: shortOf({key, name})}));
}
type Named = {key: string; name: string};

// What a person answered, for the page with their name.
export type Said = {id: string; post: string; title: string; text: string; created: number; score: number; place: string};
export async function readAnswersBy(db: D1Database, author: string): Promise<Said[]> {
  const {results} = await db.prepare(`
    SELECT a.id, a.post, p.title, substr(a.body, 1, 300) AS text, a.created, a.score, p.place AS key, coalesce(l.name, '') AS name
    FROM answers a JOIN posts p ON p.id = a.post LEFT JOIN places l ON l.id = p.place
    WHERE a.author = ? AND a.status = 'ok' AND a.official = 0 AND p.status = 'ok' ORDER BY a.score DESC, a.created DESC LIMIT 20`).bind(author).all<Omit<Said, 'place'> & Named>();
  return results.map(({key, name, ...row}) => ({...row, score: shown(row.score), place: shortOf({key, name})}));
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
  const place = input.place && input.place !== ABROAD.key ? placeKey(input.place) : '';
  if (place === null) throw new Refusal('We could not find that university.');
  const speaks = place !== '' && (await speaksFor(db, person, place));
  const news = OFFICIAL_KINDS.includes(kind);
  if (news && !speaks) throw new Refusal('Only the university itself can post its news.', 403);
  const official = speaks && (news || input.official === true);
  const title = checkText(cleanLine(input.title), LIMITS.titleMin, LIMITS.title, 'the title');
  const body = checkText(input.text, news ? LIMITS.answerMin : 0, LIMITS.post, 'the text');
  const link = news || kind === 'talk' ? cleanLink(input.link) : '';
  if (cleanLine(input.link) && !link) throw new Refusal('This link does not work. It has to start with https://');
  const options = kind === 'poll' ? optionsOf(input.options) : [];
  const day = kind === 'deadline' ? parseDay(input.day) : '';
  if (kind === 'deadline' && !day) throw new Refusal('Choose the date of the deadline.');
  checkLinks(person, official, title, body, link, ...options);
  const at = now();
  const twice = await db.prepare("SELECT 1 AS x FROM posts WHERE author = ? AND title = ? AND status <> 'gone' AND created > ?").bind(person.id, title, at - 86400).first();
  if (twice) throw new Refusal('You already posted this today.');
  await within(db, 'post', person.id, PER_DAY.post * (speaks || person.admin ? 5 : 1));
  if (place) await placeOf(db, place);
  const id = `p${randomCode(9)}`;
  const days = POLL.days.find(count => count === input.days) ?? POLL.days[1];
  await db.batch([
    db.prepare('INSERT INTO posts (id, kind, place, topic, title, body, link, day, author, official, hot, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, kind, place, isTopic(input.topic) ? input.topic : '', title, body, link, day, person.id, official ? 1 : 0, hotOf(0, 0, at), at),
    ...(options.length ? [db.prepare('INSERT INTO polls (post, options, closes) VALUES (?, ?, ?)').bind(id, JSON.stringify(options), at + days * 86400)] : []),
  ]);
  return id;
}

function optionsOf(value: unknown): string[] {
  const options = (Array.isArray(value) ? value : []).map(cleanLine).filter(Boolean);
  if (options.length < POLL.least) throw new Refusal('A poll needs at least two answers to choose from.');
  if (options.length > POLL.most) throw new Refusal(`A poll has ${POLL.most} answers at most.`);
  if (options.some(option => [...option].length > LIMITS.option)) throw new Refusal(`An answer in a poll has ${LIMITS.option} letters at most.`);
  if (new Set(options.map(option => option.toLowerCase())).size < options.length) throw new Refusal('Two answers of your poll are the same.');
  return options;
}

// One vote for each person in a poll, and it stays. The answer has the numbers, which nobody sees before voting.
export async function choose(db: D1Database, person: Person, {id, choice}: Input): Promise<Poll> {
  const item = await itemOf(db, id);
  if (item.table !== 'posts' || item.status !== 'ok') throw new Refusal('This poll is closed.', 404);
  const poll = await db.prepare('SELECT options, closes FROM polls WHERE post = ?').bind(item.id).first<{options: string; closes: number}>();
  if (!poll) throw new Refusal('This is not a poll.');
  if (poll.closes <= now()) throw new Refusal('This poll is over.');
  if (!Number.isInteger(choice) || Number(choice) < 0 || Number(choice) >= (JSON.parse(poll.options) as string[]).length) throw new Refusal('Choose one of the answers.');
  await within(db, 'ballot', person.id, PER_DAY.ballot);
  await db.prepare('INSERT INTO ballots (person, post, choice) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(person.id, item.id, choice).run();
  return (await readPost(db, item.id, person))!.post.poll!;
}

// Keeps a post for later, or lets it go again.
export async function save(db: D1Database, person: Person, input: Input): Promise<void> {
  const item = await itemOf(db, input.id);
  if (item.table !== 'posts') throw new Refusal('Only posts can be saved.');
  if (input.on !== true) return void (await db.prepare('DELETE FROM saves WHERE person = ? AND post = ?').bind(person.id, item.id).run());
  await within(db, 'save', person.id, PER_DAY.save);
  await db.prepare('INSERT INTO saves (person, post, added) VALUES (?, ?, ?) ON CONFLICT DO NOTHING').bind(person.id, item.id, Date.now()).run();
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

// Deleting takes the words away, and with a post its poll. The place in the talk stays for the answers of others.
const GONE = {
  posts: ["UPDATE posts SET status = 'gone', title = '', body = '', link = '' WHERE id = ?", ...['polls', 'ballots', 'saves'].map(table => `DELETE FROM ${table} WHERE post = ?`)],
  answers: ["UPDATE answers SET status = 'gone', body = '' WHERE id = ?"],
};
const gone = (db: D1Database, item: {id: string; table: 'posts' | 'answers'}) => GONE[item.table].map(statement => db.prepare(statement).bind(item.id));

export async function remove(db: D1Database, person: Person, id: unknown): Promise<void> {
  const item = await itemOf(db, id);
  if (item.author !== person.id && !person.admin) throw new Refusal('Only the author can delete this.', 403);
  await db.batch([...gone(db, item), db.prepare('DELETE FROM reports WHERE item = ?').bind(item.id)]);
  if (item.table === 'answers') await count(db, item.post);
}

// value: 1 up, -1 down, anything else takes the vote back.
export async function vote(db: D1Database, person: Person, {id, value}: Input): Promise<number> {
  const item = await itemOf(db, id);
  if (item.author === person.id) throw new Refusal('You wrote this one yourself.');
  await within(db, 'vote', person.id, PER_DAY.vote);
  await db.batch([
    value === 1 || value === -1
      ? db.prepare('INSERT INTO votes (person, item, value) VALUES (?, ?, ?) ON CONFLICT (person, item) DO UPDATE SET value = excluded.value').bind(person.id, item.id, value)
      : db.prepare('DELETE FROM votes WHERE person = ? AND item = ?').bind(person.id, item.id),
    db.prepare(`UPDATE ${item.table} SET score = coalesce((SELECT sum(value) FROM votes WHERE item = ?1), 0) WHERE id = ?1`).bind(item.id),
  ]);
  if (item.table === 'posts') await count(db, item.id);
  return shown((await db.prepare(`SELECT score FROM ${item.table} WHERE id = ?`).bind(item.id).first<{score: number}>())?.score ?? 0);
}

// Puts a post on top of its community, or takes it down again. One post at a time.
export async function pin(db: D1Database, person: Person, input: Input): Promise<void> {
  const item = await itemOf(db, input.id);
  if (item.table !== 'posts' || !item.place) throw new Refusal('Only a post in the community of a university can stand on top.');
  if (!person.admin && !(await speaksFor(db, person, item.place))) throw new Refusal('Only the university itself can do this.', 403);
  await db.prepare('UPDATE places SET pinned = ? WHERE id = ?').bind(input.on === true ? item.id : '', item.place).run();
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
    ...(verdict === 'keep' ? [db.prepare(`UPDATE ${item.table} SET status = 'ok' WHERE id = ?`).bind(item.id)] : gone(db, item)),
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
