// What the pages of the community need on the server: the database, and who is reading. Server only.
import {env} from 'cloudflare:workers';
import {cookies} from 'next/headers';
import {ready} from './db';
import {COOKIE, personOf, type Person} from './people';

// null when the database does not answer: then a page is drawn without it and asks again in the browser.
export async function visit<T>(work: (db: D1Database, reader: Person | null) => Promise<T>): Promise<T | null> {
  const db = (env as unknown as {DATA_DB?: D1Database}).DATA_DB;
  if (!db) return null;
  try {
    await ready(db);
    return await work(db, await personOf(db, (await cookies()).get(COOKIE)?.value));
  } catch (error) {
    console.error('community page failed', error);
    return null;
  }
}
