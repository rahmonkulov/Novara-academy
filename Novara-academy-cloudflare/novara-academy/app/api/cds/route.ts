import {env} from 'cloudflare:workers';
import {CDS_GROUPS, cellCodes} from '../../cds-layout';
import {CdsLoading, cdsVersion, hasCds, readColleges, readFile, readQuestions} from '../../cds-store';
import {parseId} from '../../colleges-lib';
import {cached, fail, respond} from '../../server-cache';

// GET /api/cds                         → every college with a Common Data Set, with its key values
// GET /api/cds?college=166027          → every answer of one college ({"file": null} when we have none)
// GET /api/cds?codes=C.125,C.126       → those questions answered by every college
// 202 {"loading": true} means the database is still filling up after a data update: ask again in a moment.

const MAX_CODES = 16;
const KNOWN = new Set(CDS_GROUPS.flatMap(group => group.blocks.flatMap(block => block.rows.flatMap(row => row.cells.flatMap(cellCodes)))));

export async function GET(req: Request) {
  const db = (env as unknown as {DATA_DB?: D1Database}).DATA_DB;
  if (!db) return fail('The Common Data Set is not available right now.', 503);
  const params = new URL(req.url).searchParams;
  const key = (part: string) => `cds:${cdsVersion}:${part}`;
  try {
    if (params.has('college')) {
      const id = parseId(params.get('college'));
      if (!id) return fail('We could not find that college.', 400);
      return respond(hasCds(id) ? await cached(key(`college:${id}`), () => readFile(db, id)) : '{"file":null}');
    }
    if (params.has('codes')) {
      const codes = [...new Set((params.get('codes') ?? '').split(','))].filter(code => KNOWN.has(code)).slice(0, MAX_CODES);
      if (!codes.length) return fail('We could not find that question.', 400);
      return respond(await cached(key(`codes:${codes.join(',')}`), () => readQuestions(db, codes)));
    }
    return respond(await cached(key('colleges'), () => readColleges(db)));
  } catch (error) {
    if (error instanceof CdsLoading) return respond(JSON.stringify({loading: true, loaded: error.loaded, total: error.total}), 202);
    console.error('cds request failed', error);
    return fail('The Common Data Set is temporarily unavailable. Please try again shortly.', 502);
  }
}
