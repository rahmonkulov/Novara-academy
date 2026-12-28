import {env} from 'cloudflare:workers';
import {UNIVERSITIES} from '../all-deadlines';
import {BRAND} from '../brand';
import collegeRows from '../cds-data/colleges.json';
import {ready} from '../community/db';
import {FIRST, communityHref} from '../community/first';
import {postHref} from '../community/rules';

// The pages that search engines should know: the main ones, the universities with the most to read, and every post.
const PAGES = ['/', '/universities', '/colleges', '/colleges?list=arts', '/colleges/cds', '/rankings', '/deadlines', '/scholarships', '/community', '/c', '/for-universities', '/fit', '/rules', '/privacy', '/contact'];
const MOST = 5000;

export async function GET() {
  const db = (env as unknown as {DATA_DB?: D1Database}).DATA_DB;
  const posts = db
    ? await ready(db).then(() => db.prepare("SELECT id, max(created, edited) AS at FROM posts WHERE status = 'ok' ORDER BY created DESC LIMIT ?").bind(MOST).all<{id: string; at: number}>()).then(answer => answer.results, () => [])
    : [];
  const urls: [path: string, day?: string][] = [
    ...PAGES.map((path): [string] => [path]),
    ...FIRST.map((place): [string] => [communityHref(place.key)]),
    ...Object.keys(UNIVERSITIES).map((id): [string] => [`/universities/${id}`]),
    ...(collegeRows as (string | number)[][]).map(([id]): [string] => [`/colleges/${id}`]),
    ...posts.map((post): [string, string] => [postHref(post.id), new Date(post.at * 1000).toISOString().slice(0, 10)]),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.map(([path, day]) => `<url><loc>${BRAND.url}${path === '/' ? '/' : path.replace(/&/g, '&amp;')}</loc>${day ? `<lastmod>${day}</lastmod>` : ''}</url>`).join('\n')}\n</urlset>\n`;
  return new Response(xml, {headers: {'Content-Type': 'application/xml; charset=utf-8', 'Cache-Control': 'public, max-age=3600'}});
}
