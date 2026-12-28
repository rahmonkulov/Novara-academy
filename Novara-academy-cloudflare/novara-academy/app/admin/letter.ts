// The email that invites an office. Pure functions, for the page of the owner and the tests.
import {BRAND} from '../brand';
import {communityHref, shortOf} from '../community/first';
import type {Place} from '../community/places';

export const LINK = '[personal link]'; // stands in the letter until the link is made
export type Letter = {email: string; subject: string; text: string};

export function usualLetter(place: Place, name: string): Omit<Letter, 'email'> {
  return {
    subject: `Could someone at ${shortOf(place)} answer students here?`,
    text: [
      `Dear admissions team at ${place.name},`,
      `My name is ${name}. I am a student from Uzbekistan and I am applying to universities abroad myself.`,
      '[One sentence of your own: why you write to this university.]',
      `I made ${BRAND.name}, a free website where students compare universities and ask questions about them. Yours already has a page and a community there:\n${BRAND.url}${communityHref(place.key)}`,
      'May I ask you for two things?',
      '1. Is something wrong on it? Please tell me, and I will correct it.',
      `2. Would someone from your office answer a question there now and then? This link is only for you. It takes a minute and needs no Google account:\n${LINK}`,
      'Your answers stand above all others, with the name of the university, so students know that they come from you. It is free.',
      'If someone else takes care of this, I would be grateful if you could forward my email. And if it is not for you, please just ignore it.',
      `Thank you for your time.\n\nKind regards,\n${name}\nTashkent, Uzbekistan`,
    ].join('\n\n'),
  };
}

// A letter that was written before comes in the address, after #letter=. Browsers do not send this part to anyone.
export type Ready = Letter & {place: string; from: string};
export const letterHash = (letter: Ready): string =>
  `#letter=${btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(letter)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
export function readLetter(hash: string): Ready | null {
  const code = /^#letter=([\w-]+)$/.exec(hash)?.[1];
  if (!code) return null;
  try {
    const letter = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), letter => letter.charCodeAt(0)))) as Record<string, unknown>;
    const text = (key: string) => (typeof letter[key] === 'string' ? (letter[key] as string) : '');
    return {place: text('place'), email: text('email'), subject: text('subject'), text: text('text'), from: text('from')};
  } catch {
    return null;
  }
}

// Gmail with the finished email in it. Nothing is sent before someone presses Send there. The account has to stand in the
// path: people have more than one, and with ?authuser=… Gmail opened the first one (tried on December 28, 2026).
export const gmailWith = ({email, subject, text}: Letter, link: string, from: string): string =>
  `https://mail.google.com/mail/${from && `u/${encodeURIComponent(from).replace('%40', '@')}/`}?${Object.entries({view: 'cm', fs: '1', to: email, su: subject, body: text.replaceAll(LINK, link)}).map(([key, value]) => `${key}=${encodeURIComponent(value)}`).join('&')}`;
