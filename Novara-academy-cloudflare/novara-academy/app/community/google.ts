// Checks the answer of "Sign in with Google": a note, signed by Google, that says who the person is.
// The checks are those of https://developers.google.com/identity/gsi/web/guides/verify-google-id-token

const KEYS_URL = 'https://www.googleapis.com/oauth2/v3/certs';
const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const RSA = {name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256'};

type Key = JsonWebKey & {kid?: string};
let kept: {keys: Key[]; until: number} | null = null;

// Google changes its keys from time to time and says how long they can be kept.
async function googleKeys(again: boolean): Promise<Key[]> {
  if (kept && !again && Date.now() < kept.until) return kept.keys;
  const answer = await fetch(KEYS_URL, {signal: AbortSignal.timeout(8000)});
  if (!answer.ok) throw new Error(`Google keys: ${answer.status}`);
  const {keys} = (await answer.json()) as {keys: Key[]};
  const seconds = Number(/max-age=(\d+)/.exec(answer.headers.get('Cache-Control') ?? '')?.[1] ?? 3600);
  kept = {keys, until: Date.now() + Math.min(seconds, 86400) * 1000};
  return keys;
}

const bytes = (part: string) => Uint8Array.from(atob(part.replace(/-/g, '+').replace(/_/g, '/')), letter => letter.charCodeAt(0));
function read(part: string): Record<string, unknown> | null {
  try {
    const value: unknown = JSON.parse(new TextDecoder().decode(bytes(part)));
    return typeof value === 'object' && value ? (value as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

// `email` is empty when Google has not checked it.
export type GoogleUser = {id: string; email: string; firstName: string};

// null: the note is not from Google, not for this site or too old. Throws when Google's keys cannot be read.
export async function readCredential(note: unknown, clientId: string): Promise<GoogleUser | null> {
  if (typeof note !== 'string' || note.length > 4096 || !clientId) return null;
  const parts = note.split('.');
  if (parts.length !== 3) return null;
  const [head, user] = [read(parts[0]), read(parts[1])];
  if (!head || !user || head.alg !== 'RS256' || typeof head.kid !== 'string') return null;
  const mine = (keys: Key[]) => keys.find(key => key.kid === head.kid);
  const key = mine(await googleKeys(false)) ?? mine(await googleKeys(true));
  if (!key) return null;
  const signed = await crypto.subtle
    .importKey('jwk', key, RSA, false, ['verify'])
    .then(rsa => crypto.subtle.verify(RSA, rsa, bytes(parts[2]), new TextEncoder().encode(`${parts[0]}.${parts[1]}`)))
    .catch(() => false);
  const inTime = Number(user.exp) > Date.now() / 1000 - 30;
  if (!signed || !inTime || user.aud !== clientId || !ISSUERS.includes(String(user.iss)) || typeof user.sub !== 'string' || !user.sub) return null;
  return {
    id: user.sub,
    email: user.email_verified === true && typeof user.email === 'string' ? user.email.toLowerCase() : '',
    firstName: typeof user.given_name === 'string' ? user.given_name : '',
  };
}
