// What people can do with their text: **bold**, *italic*, lists, quotes and links. The text is never turned into HTML:
// it becomes pieces that the page draws, so nothing in it can do harm. Pure functions.
import {pieces} from './rules';

export type Inline = {text: string; href?: string; bold?: true; italic?: true};
export type Block = {kind: 'text' | 'quote'; lines: string[]} | {kind: 'list'; ordered: boolean; items: string[]};

const BULLET = /^\s*[-*•]\s+(?=\S)/;
const NUMBER = /^\s*\d{1,2}[.)]\s+(?=\S)/;
const QUOTE = /^\s*>\s?/;
const kindOf = (line: string) => (BULLET.test(line) ? 'bullet' : NUMBER.test(line) ? 'number' : QUOTE.test(line) ? 'quote' : 'text');

export function blocksOf(text: string): Block[] {
  const blocks: Block[] = [];
  let last = '';
  for (const line of text.split('\n')) {
    if (!line.trim()) {
      last = '';
      continue;
    }
    const kind = kindOf(line);
    const open = kind === last ? blocks.at(-1) : undefined;
    last = kind;
    if (kind === 'bullet' || kind === 'number') {
      const item = line.replace(kind === 'bullet' ? BULLET : NUMBER, '').trimEnd();
      if (open?.kind === 'list') open.items.push(item);
      else blocks.push({kind: 'list', ordered: kind === 'number', items: [item]});
    } else {
      const words = kind === 'quote' ? line.replace(QUOTE, '') : line;
      if (open && open.kind !== 'list') open.lines.push(words);
      else blocks.push({kind: kind === 'quote' ? 'quote' : 'text', lines: [words]});
    }
  }
  return blocks;
}

// A star inside a word or next to a space is only a star: "5 * 3 * 2" and "snake_case_name" stay as they are.
const MARKS = /\*\*(?=\S)(.+?)(?<=\S)\*\*|(?<![\p{L}\p{N}*])\*(?=[^\s*])([^*]+?)(?<=\S)\*(?![\p{L}\p{N}*])/gu;

export function inlineOf(line: string): Inline[] {
  return pieces(line).flatMap(piece => {
    if (piece.href) return [piece];
    const found: Inline[] = [];
    let from = 0;
    for (const match of piece.text.matchAll(MARKS)) {
      if (match.index > from) found.push({text: piece.text.slice(from, match.index)});
      found.push(match[1] === undefined ? {text: match[2], italic: true} : {text: match[1], bold: true});
      from = match.index + match[0].length;
    }
    if (from < piece.text.length) found.push({text: piece.text.slice(from)});
    return found;
  });
}

// Without the marks, for the first lines of a post in a list.
export const plainOf = (text: string): string =>
  text.split('\n').map(line => line.replace(BULLET, '').replace(NUMBER, number => number.trimStart()).replace(QUOTE, '').replace(MARKS, '$1$2')).join('\n').replace(/\n{2,}/g, '\n').trim();
