// The icon of a university is the one that its own website shows in a browser tab. Pure functions, shared by the
// route /api/icon, the pages and the tests.

const HOST = /^(?=.{4,80}$)[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)*\.[a-z]{2,24}$/;

export const parseHost = (value: string | null | undefined): string | null => (value && HOST.test(value) ? value : null);

// 'https://www2.oakwood.edu/' → 'oakwood.edu', and '' for anything that is not a website.
export function hostOf(website: string | null | undefined): string {
  try {
    return parseHost(new URL(website ?? '').hostname.toLowerCase().replace(/^www\d?\./, '')) ?? '';
  } catch {
    return '';
  }
}

export const iconUrl = (host: string): string => `/api/icon?site=${host}`;

// The website of the whole university: 'web.mit.edu' → 'mit.edu', 'eng.hit.edu.cn' → 'hit.edu.cn'.
export function baseOf(host: string): string {
  const parts = host.split('.');
  const two = parts[parts.length - 1].length === 2 && /^(ac|edu|co|com|org|or|go|gov|net|ne|sch|res)$/.test(parts[parts.length - 2]);
  return parts.slice(two ? -3 : -2).join('.');
}

// Google and DuckDuckGo keep the icons of all websites for their search results. Some websites answer only with
// "www.", some only without it or only with https, so all are asked. Without an icon they answer 404, with a picture
// of a globe or an arrow. Each list is for when the one before it has nothing; the last is the website itself.
export function iconSources(host: string): [google: string[], duckDuckGo: string[], website: string[]] {
  const names = [...new Set([host, baseOf(host)])];
  return [
    names.flatMap(name => [`https://www.${name}`, `https://${name}`, `http://${name}`]).map(url =>
      `https://t3.gstatic.com/faviconV2?${new URLSearchParams({client: 'SOCIAL', type: 'FAVICON', fallback_opts: 'TYPE,SIZE,URL', url, size: '128'})}`),
    names.flatMap(name => [`https://icons.duckduckgo.com/ip3/www.${name}.ico`, `https://icons.duckduckgo.com/ip3/${name}.ico`]),
    names.flatMap(name => [`https://${name}/favicon.ico`, `https://www.${name}/favicon.ico`]),
  ];
}

const TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'image/x-icon', 'image/vnd.microsoft.icon'];
export const isIcon = (type: string | null): boolean => TYPES.includes((type ?? '').split(';')[0].trim().toLowerCase());

// How wide a PNG is: its first bytes say it. 1 for other pictures, so that any PNG is better.
export function iconWidth(bytes: Uint8Array): number {
  const png = [137, 80, 78, 71].every((byte, i) => bytes[i] === byte);
  return png && bytes.length > 24 ? new DataView(bytes.buffer, bytes.byteOffset).getUint32(16) : 1;
}
