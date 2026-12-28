// What the pages of the community need on the server: the database, and who is reading. Server only.
import {env} from 'cloudflare:workers';
import {cookies} from 'next/headers';
import {reading} from './db';
import {COOKIE, readerOf, type Reader} from './people';

// null when the database does not answer: then a page is drawn without it and asks again in the browser.
export async function visit<T>(work: (db: D1Database, reader: Reader) => Promise<T>): Promise<T | null> {
  const db = (env as unknown as {DATA_DB?: D1Database}).DATA_DB;
  if (!db) return null;
  try {
    const reader = await readerOf((await cookies()).get(COOKIE)?.value);
    return await reading(db, () => work(db, reader));
  } catch (error) {
    console.error('community page failed', error);
    return null;
  }
}
