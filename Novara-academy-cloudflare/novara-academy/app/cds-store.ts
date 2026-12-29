// Common Data Set answers in the DATA_DB (novara-data) D1 database. Server only.
//
// Nobody has to load anything by hand. The files in app/cds-data ship with the Worker; the first requests copy
// them into the database, one part at a time, because a free Worker gets little computing time per request.
// When the files or the table definitions change, everything is loaded again the same way.
import schema from './cds-data/schema.sql?raw';
import manifest from './cds-data/manifest.json';

type Text = Promise<{default: string}>;
type Part = {read: () => Text; insert: string};

const FROM_ROWS = 'FROM json_each(?1)';
// '->> n' takes item n of a row as a value; '->' keeps it as JSON.
const BASE: Part[] = [
  {
    read: () => import('./cds-data/colleges.json?raw'),
    insert: `INSERT INTO cds_colleges (id, name, short_name, aliases, city, state, ownership)
      SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6 ${FROM_ROWS}`,
  },
  {
    read: () => import('./cds-data/items.json?raw'),
    insert: `INSERT INTO cds_items (code, section, topic, question, detail, value_type, is_key, sort_order)
      SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6, value ->> 7 ${FROM_ROWS}`,
  },
  {
    read: () => import('./cds-data/documents.json?raw'),
    insert: `INSERT INTO cds_documents (id, college_id, cds_year, file_format, page_url, file_url, price_year, retrieved_on, remark)
      SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6, value ->> 7, value ->> 8 ${FROM_ROWS}`,
  },
  {
    read: () => import('./cds-data/notes.json?raw'),
    insert: `INSERT INTO cds_notes (college_id, question, file_says, problem)
      SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3 ${FROM_ROWS}`,
  },
];
const KEY_VALUES: Part[] = [{
  read: () => import('./cds-data/key-values.json?raw'),
  insert: `INSERT OR REPLACE INTO cds_key_values (item_code, college_id, document_id, value_num, value_text, source_page, status)
    SELECT value ->> 0, value ->> 1, value ->> 2, value ->> 3, value ->> 4, value ->> 5, value ->> 6 ${FROM_ROWS}`,
}];
const ANSWER_FILES: (() => Text)[] = [
  () => import('./cds-data/answers-1.json?raw'),
  () => import('./cds-data/answers-2.json?raw'),
  () => import('./cds-data/answers-3.json?raw'),
  () => import('./cds-data/answers-4.json?raw'),
  () => import('./cds-data/answers-5.json?raw'),
  () => import('./cds-data/answers-6.json?raw'),
  () => import('./cds-data/answers-7.json?raw'),
  () => import('./cds-data/answers-8.json?raw'),
];
const PARTS: Record<string, Part[]> = {
  base: BASE,
  'key-values': KEY_VALUES,
  ...Object.fromEntries(ANSWER_FILES.map((read, i) => [`answers-${i + 1}`, [{
    read,
    insert: `INSERT OR REPLACE INTO cds_answers (document_id, answers) SELECT value ->> 0, value -> 1 ${FROM_ROWS}`,
  }]])),
};
export const ANSWER_PARTS = ANSWER_FILES.map((_, i) => `answers-${i + 1}`);

// Answer parts are about 0.2 MB each, so one request loads at most this many parts.
const PARTS_PER_REQUEST = 3;
const LOAD_TIMEOUT_SECONDS = 30;

// Splits the SQL file into statements. Its comments and strings hold no semicolons (checked by the tests).
export const schemaStatements = (sql: string): string[] =>
  sql.replace(/--.*$/gm, '').split(';').map(statement => statement.trim()).filter(Boolean);

const SCHEMA = schemaStatements(schema);
const checksum = (text: string) => Array.from(text).reduce((sum, letter) => (Math.imul(sum, 31) + letter.charCodeAt(0)) >>> 0, 7).toString(36);
// Changes with the data files and with the table definitions.
const VERSION = `${manifest.version}-${checksum(SCHEMA.join(';'))}`;
const tableOf = (statement: string) => /^CREATE TABLE IF NOT EXISTS (\w+)/.exec(statement)?.[1];
const isPartsTable = (statement: string) => tableOf(statement) === 'cds_parts';
const DATA_TABLES = SCHEMA.filter(statement => !isPartsTable(statement));
// The data tables are copies of the files, so a new version starts from empty ones. Tables that others refer to are dropped last.
const START_OVER = [
  ...DATA_TABLES.map(statement => `DROP TABLE IF EXISTS ${tableOf(statement)}`).reverse(),
  ...DATA_TABLES,
  `DELETE FROM cds_parts WHERE name <> 'base'`,
];

// Thrown while the database is still filling up. The pages ask again after a moment.
export class CdsLoading extends Error {
  constructor(readonly loaded: number, readonly total: number) {
    super('The Common Data Set is being loaded.');
  }
}

export const cdsVersion = VERSION;
export const hasCds = (collegeId: number): boolean => manifest.answerParts.some(ids => ids.includes(collegeId));
const answerPartOf = (collegeId: number): string => ANSWER_PARTS[manifest.answerParts.findIndex(ids => ids.includes(collegeId))];

// Whether it is there, never the promise of it: Cloudflare stops the work of a visitor who leaves, and whoever waits for
// that work would wait forever.
let partsTable = false;
async function ensurePartsTable(db: D1Database) {
  if (partsTable) return;
  await db.prepare(SCHEMA.find(isPartsTable)!).run();
  partsTable = true;
}

const ready = new Set<string>(); // parts this Worker instance has already seen in the database

async function loadedParts(db: D1Database): Promise<Set<string>> {
  const {results} = await db.prepare('SELECT name FROM cds_parts WHERE version = ? AND loaded = 1').bind(VERSION).all<{name: string}>();
  return new Set(results.map(row => row.name));
}

async function loadPart(db: D1Database, name: string): Promise<boolean> {
  const now = Math.floor(Date.now() / 1000);
  // Only one visitor loads a part. The others wait for it, or take over if that load died.
  const claimed = await db
    .prepare(`INSERT INTO cds_parts (name, version, started, loaded) VALUES (?1, ?2, ?3, 0)
      ON CONFLICT(name) DO UPDATE SET version = excluded.version, started = excluded.started, loaded = 0
      WHERE (cds_parts.version <> excluded.version OR cds_parts.loaded = 0) AND cds_parts.started <= ?3 - ?4
        OR cds_parts.version <> excluded.version AND cds_parts.loaded = 1
      RETURNING name`)
    .bind(name, VERSION, now, LOAD_TIMEOUT_SECONDS)
    .first();
  if (!claimed) return false;
  const texts = await Promise.all(PARTS[name].map(part => part.read()));
  // A batch is one transaction: the part is either completely in, or not at all.
  await db.batch([
    ...(name === 'base' ? START_OVER.map(statement => db.prepare(statement)) : []),
    ...PARTS[name].map((part, i) => db.prepare(part.insert).bind(texts[i].default)),
    db.prepare('UPDATE cds_parts SET loaded = 1 WHERE name = ?').bind(name),
  ]);
  return true;
}

async function ensureParts(db: D1Database, names: string[]): Promise<void> {
  const wanted = ['base', ...names];
  if (wanted.every(name => ready.has(name))) return;
  await ensurePartsTable(db);
  let done = await loadedParts(db);
  let loads = 0;
  for (const name of wanted) {
    if (done.has(name)) continue;
    if (loads >= PARTS_PER_REQUEST || !(await loadPart(db, name))) break;
    loads++;
    done.add(name);
  }
  if (loads) done = await loadedParts(db);
  for (const name of done) ready.add(name);
  const missing = wanted.filter(name => !done.has(name));
  if (missing.length) throw new CdsLoading(wanted.length - missing.length, wanted.length);
}

// While another version of the site is loading its files, rows can be missing again. Then the next request starts
// over, and the page asks again, instead of showing holes.
function complete<T>(rows: T[], expected: number): T[] {
  if (rows.length >= expected) return rows;
  ready.clear();
  throw new CdsLoading(0, 1);
}

// Newest file of each college. (A later data release can hold several years of one college.)
const NEWEST = 'd.cds_year = (SELECT max(cds_year) FROM cds_documents WHERE college_id = d.college_id)';
const COLLEGE_FIELDS = `'id', c.id, 'name', c.name, 'short', c.short_name, 'aliases', c.aliases, 'city', c.city, 'state', c.state,
  'ownership', c.ownership, 'year', d.cds_year, 'priceYear', d.price_year`;
const STATUS_LETTER = `CASE k.status WHEN 'exact' THEN 'e' WHEN 'verified' THEN 'v' WHEN 'parsed' THEN 'p' WHEN 'uncertain' THEN 'u' ELSE 'c' END`;

// All colleges with their key values, as JSON text: {"colleges": [...]}. SQLite builds the JSON, so the Worker does not have to.
export async function readColleges(db: D1Database): Promise<string> {
  await ensureParts(db, ['key-values']);
  const {results} = await db.prepare(`
    SELECT json_object(${COLLEGE_FIELDS}, 'values', json(v.answers)) AS json
    FROM cds_colleges c
    JOIN cds_documents d ON d.college_id = c.id AND ${NEWEST}
    JOIN (
      SELECT k.college_id, json_group_object(k.item_code, json_array(coalesce(k.value_num, k.value_text), k.source_page, ${STATUS_LETTER})) AS answers
      FROM cds_key_values k GROUP BY k.college_id
    ) v ON v.college_id = c.id
    ORDER BY c.short_name`).all<{json: string}>();
  return `{"colleges":[${complete(results, manifest.colleges).map(row => row.json).join(',')}]}`;
}

// Every answer of one college, as JSON text: {"file": {...}}, or {"file": null} when we have no file for it.
export async function readFile(db: D1Database, collegeId: number): Promise<string> {
  if (!hasCds(collegeId)) return '{"file":null}';
  await ensureParts(db, [answerPartOf(collegeId)]);
  const {results} = await db.prepare(`
    SELECT json_object(${COLLEGE_FIELDS}, 'format', d.file_format, 'pageUrl', d.page_url, 'fileUrl', d.file_url, 'retrievedOn', d.retrieved_on, 'remark', d.remark,
      'notes', (SELECT json_group_array(json_object('question', n.question, 'says', n.file_says, 'problem', n.problem)) FROM cds_notes n WHERE n.college_id = c.id),
      'answers', json(a.answers)) AS json
    FROM cds_colleges c
    JOIN cds_documents d ON d.college_id = c.id AND ${NEWEST}
    JOIN cds_answers a ON a.document_id = d.id
    WHERE c.id = ?`).bind(collegeId).all<{json: string}>();
  return `{"file":${complete(results, 1)[0].json}}`;
}

// The same questions answered by every college: {"items": [...], "rows": [{"id", "answers": {"C.125": [...]}}]}.
export async function readQuestions(db: D1Database, codes: string[]): Promise<string> {
  await ensureParts(db, ANSWER_PARTS);
  const marks = codes.map((_, i) => `?${i + 1}`);
  const [items, rows] = await db.batch<{json: string}>([
    db.prepare(`SELECT json_object('code', code, 'question', question, 'detail', detail) AS json FROM cds_items WHERE code IN (${marks.join(',')}) ORDER BY sort_order`).bind(...codes),
    db.prepare(`
      SELECT json_object('id', d.college_id, 'answers', json_object(${marks.map(mark => `${mark}, json_extract(a.answers, '$."' || ${mark} || '"')`).join(', ')})) AS json
      FROM cds_answers a JOIN cds_documents d ON d.id = a.document_id AND ${NEWEST}`).bind(...codes),
  ]);
  return `{"items":[${items.results.map(row => row.json).join(',')}],"rows":[${complete(rows.results, manifest.colleges).map(row => row.json).join(',')}]}`;
}
