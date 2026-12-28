// The database of the community, and what all its parts need. Server only.
import schema from './schema.sql?raw';

// Something a person did that is not possible, told in words for them.
export class Refusal extends Error {
  constructor(message: string, readonly status = 400) {
    super(message);
  }
}

export const now = (): number => Math.floor(Date.now() / 1000);

const STATEMENTS = schema.replace(/--.*$/gm, '').split(';').map(statement => statement.trim()).filter(Boolean);
const nameOf = (statement: string) => /IF NOT EXISTS (\w+)/.exec(statement)![1];
// Columns that came after the first version, for a database that already has the table.
const LATER: readonly [table: string, column: string, type: string][] = [
  ['votes', 'value', 'INTEGER NOT NULL DEFAULT 1'],
  ['places', 'pinned', "TEXT NOT NULL DEFAULT ''"],
];
let made = false;
// Creates the tables, indexes and columns that are missing, once for each running copy of the site. Two visitors at the
// same moment both do it, which is harmless: a request of Cloudflare must not wait for the work of another one.
export async function ready(db: D1Database): Promise<D1Database> {
  if (made) return db;
  const {results} = await db.prepare('SELECT name, sql FROM sqlite_master WHERE name IN (SELECT value FROM json_each(?))').bind(JSON.stringify(STATEMENTS.map(nameOf))).all<{name: string; sql: string}>();
  const there = new Map(results.map(row => [row.name, row.sql]));
  const missing = STATEMENTS.filter(statement => !there.has(nameOf(statement)));
  if (missing.length) await db.batch(missing.map(statement => db.prepare(statement)));
  for (const [table, column, type] of LATER) {
    if (!there.has(table) || new RegExp(`\\b${column}\\b`).test(there.get(table)!)) continue;
    await db.prepare(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`).run().catch(error => {
      if (!/duplicate column/i.test(String(error))) throw error; // another visitor was faster
    });
  }
  made = true;
  return db;
}

// For reading. The tables are there nearly always, so nothing asks for them first, which saves a trip to the database.
// Only when one is missing they are made, and the work starts again.
export async function reading<T>(db: D1Database, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    if (made || !/no such (table|column)/i.test(String(error))) throw error;
    await ready(db);
    return work();
  }
}

const LETTERS = 'abcdefghijkmnpqrstuvwxyz23456789'; // 32 of them, without l, o, 0 and 1
export const randomCode = (length: number): string => [...crypto.getRandomValues(new Uint8Array(length))].map(byte => LETTERS[byte % 32]).join('');

// A code that cannot be turned back into the text.
export async function digest(text: string): Promise<string> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(hash)].map(byte => byte.toString(16).padStart(2, '0')).join('');
}

// Counts one use of something for today, and refuses it when that is too many.
export async function within(db: D1Database, what: string, who: string, most: number): Promise<void> {
  const at = now();
  const row = await db
    .prepare('INSERT INTO uses (key, count, expires) VALUES (?1, 1, ?2) ON CONFLICT(key) DO UPDATE SET count = count + 1 RETURNING count')
    .bind(`${what}:${who}:${Math.floor(at / 86400)}`, at + 2 * 86400)
    .first<{count: number}>();
  if (!row || row.count > most) throw new Refusal('That is a lot for one day. Please come back tomorrow.', 429);
}

// Visitors without an account are told apart by a code made from their address and the day. The address is not kept.
export const visitorOf = async (req: Request): Promise<string> =>
  (await digest(`${req.headers.get('cf-connecting-ip') || 'unknown'}|${Math.floor(now() / 86400)}`)).slice(0, 24);
