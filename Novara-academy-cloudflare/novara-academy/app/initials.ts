// The letters that stand for a university where it has no icon.
export function initials(name: string): string {
  const words = name.replace(/^The\s+/i, '').split(/[\s-]+/).filter(word => /^[A-Z]/.test(word));
  return words.slice(0, 3).map(word => word[0]).join('') || name.slice(0, 2).toUpperCase();
}

// Its own short name if that is short enough: KAIST, HKU.
export const signOf = ({name, acronym}: {name: string; acronym: string}): string => (acronym && acronym.length <= 6 ? acronym : initials(name));
