import {iconSources, iconWidth, isIcon, parseHost} from '../../site-icons';

// GET /api/icon?site=stanford.edu → the icon of a university's website.
// The icons go through here, so that visitors do not send their address to Google with every card, and so that
// Cloudflare and the browser keep them for a month.

const MONTH = 30 * 24 * 60 * 60;
const DAY = 24 * 60 * 60;
const MOST_BYTES = 200_000;

type Icon = {bytes: Uint8Array<ArrayBuffer>; type: string};

async function load(url: string): Promise<Icon | null> {
  try {
    const answer = await fetch(url, {signal: AbortSignal.timeout(6000)});
    const type = answer.headers.get('Content-Type');
    if (!answer.ok || !isIcon(type)) return null;
    const bytes = new Uint8Array(await answer.arrayBuffer());
    return bytes.length && bytes.length < MOST_BYTES ? {bytes, type: type!} : null;
  } catch {
    return null;
  }
}

export async function GET(req: Request) {
  const host = parseHost(new URL(req.url).searchParams.get('site'));
  if (!host) return new Response(null, {status: 400});
  const key = new Request(`https://university-icons.cache/v1/${host}`);
  const edge = (globalThis as unknown as {caches?: {default?: Cache}}).caches?.default;
  const kept = await edge?.match(key).catch(() => undefined);
  if (kept) return kept;
  const icons = (await Promise.all(iconSources(host).map(load))).filter(icon => icon !== null);
  const best = icons.sort((a, b) => iconWidth(b.bytes) - iconWidth(a.bytes))[0];
  // Without an icon the page shows the initials. A day later it asks again.
  const answer = best
    ? new Response(best.bytes, {headers: {'Content-Type': best.type, 'Cache-Control': `public, max-age=${MONTH}`, 'X-Content-Type-Options': 'nosniff'}})
    : new Response(null, {status: 404, headers: {'Cache-Control': `public, max-age=${DAY}`}});
  await edge?.put(key, answer.clone()).catch(() => undefined);
  return answer;
}
