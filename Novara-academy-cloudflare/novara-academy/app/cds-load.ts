import {loadJson} from './load-json';

// Browser-side fetch for /api/cds. Right after a data update the first visitors meet a database that is still
// filling up (202, {"loading": true}). Then it waits a moment and asks again, for up to about 15 seconds.
export const CDS_RETRY_MS = 700;
const MAX_TRIES = 20;

export async function loadCds<T extends object>(url: string, signal: AbortSignal, fetcher: typeof fetch = fetch): Promise<T> {
  const fallback = 'The Common Data Set is temporarily unavailable.';
  for (let attempt = 0; attempt < MAX_TRIES; attempt++) {
    if (attempt) await new Promise(resolve => setTimeout(resolve, CDS_RETRY_MS));
    if (signal.aborted) throw new DOMException('Aborted', 'AbortError');
    const body = await loadJson<T & {loading?: boolean}>(url, signal, fallback, fetcher);
    if (!body.loading) return body;
  }
  throw new Error('The data is still being prepared. Please try again in a minute.');
}
