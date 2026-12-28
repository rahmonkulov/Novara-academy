import {hrefOf} from './address';
import type {Topic} from './rules';

// Questions that students really have before they apply. Pressing one opens the form with it.
export const IDEAS: readonly [title: string, topic: Topic][] = [
  ['Which IELTS score got you in, and where?', 'tests'],
  ['How did you pay for your first year abroad?', 'money'],
  ['What did you write about in your personal statement?', 'essays'],
  ['How long did your student visa take?', 'visa'],
];
// The same in the community of one university.
export const IDEAS_HERE: typeof IDEAS = [
  ['Which test scores got you in?', 'tests'],
  ['How did you pay for your first year?', 'money'],
  ['What did you write about in your personal statement?', 'essays'],
  ['What do you wish you had known before you came?', 'life'],
];
export const askHref = (title: string, topic: Topic | '', place = ''): string => hrefOf({at: 'write', place, title, topic});
