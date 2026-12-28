import {env} from 'cloudflare:workers';
import {Refusal, ready, visitorOf} from '../../community/db';
import {invite, takeBack} from '../../community/invites';
import {NO_COOKIE, changeKey, leave, markSeen, meOf, personOf, rename, star, tokenOf, type Person} from '../../community/people';
import {claim, closeMessage, decide, dismiss, nameThem, readCorner, readDesk, readOffice, savePage, writeMessage} from '../../community/places';
import {edit, judge, pin, readFeed, readNotes, readPost, remove, report, vote, writeAnswer, writePost} from '../../community/posts';
import {PER_PAGE, isSort, isTab, placeKey, placeKeys} from '../../community/rules';

// GET /api/community?me=1                              → the person who is signed in, or null
// GET /api/community?tab=all&sort=new&topic=&q=&place= → posts, &page=1 the next ones. tab=mine&places=I1,us-2 is My list
//                                                        without an account
// GET /api/community?id=p…                             → one post with its answers
// GET /api/community?corner=I172675005&most=4          → what the page of a university shows
// GET /api/community?notes=1 | office=I… | desk=1      → for the person, for a university, for the owner of the site
// POST /api/community {"do": "post", …}                → everything that changes something, see ACTIONS

type Input = Record<string, unknown>;
type Action = (db: D1Database, person: Person, input: Input) => Promise<unknown>;

const ACTIONS: Record<string, Action> = {
  post: async (db, person, input) => ({id: await writePost(db, person, input)}),
  answer: async (db, person, input) => ({id: await writeAnswer(db, person, input)}),
  edit,
  remove: (db, person, input) => remove(db, person, input.id),
  vote: async (db, person, input) => ({score: await vote(db, person, input)}),
  pin,
  report,
  star: async (db, person, input) => {
    await star(db, person, input.pages, input.on === true);
    if (input.on === true) await nameThem(db, input.pages);
  },
  seen: markSeen,
  rename: (db, person, input) => rename(db, person, input.name),
  'new-key': changeKey,
  leave,
  claim,
  page: savePage,
  decide,
  dismiss,
  invite,
  'take-back': takeBack,
  judge,
  'close-message': (db, person, input) => closeMessage(db, person, input.id),
};

const MOST_BYTES = 40_000;
const reply = (body: unknown, status = 200, cookie?: string) =>
  Response.json(body, {status, headers: {'Cache-Control': 'no-store', ...(cookie && {'Set-Cookie': cookie})}});

async function answer(work: (db: D1Database) => Promise<Response>): Promise<Response> {
  const db = (env as unknown as {DATA_DB?: D1Database}).DATA_DB;
  if (!db) return reply({error: 'The community is not available right now.'}, 503);
  try {
    return await work(await ready(db));
  } catch (error) {
    if (error instanceof Refusal) return reply({error: error.message}, error.status);
    console.error('community request failed', error);
    return reply({error: 'Something went wrong on our side. Please try again in a minute.'}, 500);
  }
}

export function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  return answer(async db => {
    const person = await personOf(db, tokenOf(req));
    if (params.has('me')) return reply(person && (await meOf(db, person)));
    if (params.has('corner')) {
      const key = placeKey(params.get('corner'));
      if (!key) throw new Refusal('We could not find that university.');
      return reply(await readCorner(db, key, person, Math.max(1, Math.min(PER_PAGE, Number(params.get('most')) || 4))));
    }
    if (params.has('id')) {
      const thread = await readPost(db, params.get('id')!, person);
      return thread ? reply(thread) : reply({error: 'This post is not here any more.'}, 404);
    }
    if (params.has('notes') || params.has('own') || params.has('office') || params.has('desk')) {
      if (!person) throw new Refusal('Please sign in first.', 401);
      if (params.has('notes')) return reply({notes: await readNotes(db, person)});
      if (params.has('own')) return reply(await readFeed(db, {tab: 'own', page: Number(params.get('page')) || 0}, person));
      return reply(params.has('office') ? await readOffice(db, person, params.get('office')) : await readDesk(db, person));
    }
    const [tab, sort] = [params.get('tab'), params.get('sort')];
    return reply(await readFeed(db, {
      tab: isTab(tab) ? tab : 'all',
      sort: isSort(sort) ? sort : undefined,
      topic: params.get('topic') ?? '',
      q: params.get('q') ?? '',
      place: placeKey(params.get('place')),
      places: params.has('places') ? placeKeys(params.get('places')!.split(',')) : undefined,
      page: Number(params.get('page')) || 0,
    }, person));
  });
}

export async function POST(req: Request) {
  if (req.headers.get('origin') !== new URL(req.url).origin) return reply({error: 'Not allowed.'}, 403);
  const body = await req.text();
  if (body.length > MOST_BYTES) return reply({error: 'This text is too long.'}, 413);
  let input: Input;
  try {
    input = JSON.parse(body) as Input;
  } catch {
    return reply({error: 'Not allowed.'}, 400);
  }
  return answer(async db => {
    const person = await personOf(db, tokenOf(req));
    if (input.do === 'message') {
      await writeMessage(db, person?.id ?? (await visitorOf(req)), input);
      return reply({ok: true});
    }
    const action = typeof input.do === 'string' && Object.hasOwn(ACTIONS, input.do) ? ACTIONS[input.do] : null;
    if (!action) throw new Refusal('Not allowed.');
    if (!person) throw new Refusal('Please sign in first.', 401);
    const result = await action(db, person, input);
    return reply(result ?? {ok: true}, 200, input.do === 'leave' ? NO_COOKIE : undefined);
  });
}
