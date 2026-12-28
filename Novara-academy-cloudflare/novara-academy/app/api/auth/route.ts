import {env} from 'cloudflare:workers';
import {Refusal, ready, visitorOf, within} from '../../community/db';
import {readCredential} from '../../community/google';
import {GOOGLE_CLIENT_ID} from '../../community/google-id';
import {NO_COOKIE, enter, exit, tokenOf} from '../../community/people';
import {PER_DAY} from '../../community/rules';

// POST   /api/auth {credential, name?} → signs in with the answer of the Google button. A new person first gets
//                                        {"suggestion": "…"} and sends the same again with the name they chose.
// DELETE /api/auth                     → signs out
// The browser keeps the session in a cookie that no script can read (app/community/people.ts).

const reply = (body: object, status = 200, cookie?: string) =>
  Response.json(body, {status, headers: {'Cache-Control': 'no-store', ...(cookie && {'Set-Cookie': cookie})}});
const fromHere = (req: Request) => req.headers.get('origin') === new URL(req.url).origin;
const database = () => (env as unknown as {DATA_DB?: D1Database}).DATA_DB;

export async function POST(req: Request) {
  if (!fromHere(req)) return reply({error: 'Not allowed.'}, 403);
  const db = database();
  if (!db || !GOOGLE_CLIENT_ID) return reply({error: 'Accounts open soon.'}, 503);
  const input = (await req.json().catch(() => ({}))) as {credential?: unknown; name?: unknown};
  try {
    await ready(db);
    await within(db, 'enter', await visitorOf(req), PER_DAY.enter);
    const user = await readCredential(input.credential, GOOGLE_CLIENT_ID);
    if (!user) return reply({error: 'Google did not confirm this account. Please try again.'}, 401);
    const answer = await enter(db, user, input.name);
    return 'cookie' in answer ? reply({ok: true}, 200, answer.cookie) : reply(answer);
  } catch (error) {
    if (error instanceof Refusal) return reply({error: error.message}, error.status);
    console.error('sign in failed', error);
    return reply({error: 'We could not sign you in right now. Please try again in a minute.'}, 503);
  }
}

export async function DELETE(req: Request) {
  if (!fromHere(req)) return reply({error: 'Not allowed.'}, 403);
  const db = database();
  if (db) await ready(db).then(() => exit(db, tokenOf(req))).catch(error => console.error('sign out failed', error));
  return reply({ok: true}, 200, NO_COOKIE);
}
