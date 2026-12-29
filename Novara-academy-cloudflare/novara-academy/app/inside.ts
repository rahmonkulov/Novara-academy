// The community swaps its screens itself, without asking the server for a new page. While it is open it leaves here
// how it goes somewhere, and every link of the site uses that.
type Inside = {go: (href: string) => boolean; warm: (href: string) => void};
let inside: Inside | null = null;

export const setInside = (next: Inside | null): void => void (inside = next);
export const goInside = (href: string): boolean => inside?.go(href) ?? false;

// Loads what stands behind a link before it is pressed: a finger that touches it or a pointer that rests on it is
// enough of a sign.
let resting: ReturnType<typeof setTimeout> | undefined;
export const warmInside = (href: string, wait = 0): void => {
  clearTimeout(resting);
  if (inside) resting = setTimeout(() => inside?.warm(href), wait);
};
export const coolInside = (): void => clearTimeout(resting);
