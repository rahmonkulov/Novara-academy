import {BRAND} from '../brand';

// Pages that belong to one person are of no use in a search engine.
export const GET = () =>
  new Response(`User-agent: *\nDisallow: /api/\nDisallow: /account\nDisallow: /admin\nDisallow: /manage\nDisallow: /community/ask\nDisallow: /community/search\nDisallow: /inbox\nDisallow: /for-universities?\nAllow: /api/icon\n\nSitemap: ${BRAND.url}/sitemap.xml\n`, {headers: {'Content-Type': 'text/plain; charset=utf-8'}});
