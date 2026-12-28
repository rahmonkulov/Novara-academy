import type {CdsAnswers} from './cds-lib';

// What a year costs an international student, line by line, from the college's own file. A public college often has
// a lower price for Americans from another state, and that is the one most websites show. So it stands next to it.

export type Line = {label: string; international: number | null; american: number | null};
export type Prices = {lines: Line[]; estimates: Line[]; paid: Line; total: Line | null; twoPrices: boolean; varies: string[]};

const amount = (answers: CdsAnswers, code: string): number | null => {
  const value = answers[code]?.[0];
  return typeof value === 'number' ? value : null;
};
const sum = (values: (number | null)[]): number => values.reduce<number>((total, value) => total + (value ?? 0), 0);

export function pricesOf(answers: CdsAnswers): Prices | null {
  const tuition = amount(answers, 'X.tuition_intl');
  const living = amount(answers, 'X.food_housing');
  if (tuition == null || living == null) return null;
  const outOfState = amount(answers, 'G.105');
  const same = (label: string, value: number | null): Line => ({label, international: value, american: value});
  const lines: Line[] = [
    {label: 'Tuition', international: tuition, american: outOfState},
    {label: 'Required fees', international: amount(answers, 'X.fees_intl'), american: amount(answers, 'G.111')},
    same('Food and housing', living),
  ].filter(line => line.international != null);
  const estimates = [
    same('Books and supplies', amount(answers, 'G.501')),
    same('Transport', amount(answers, 'G.502')),
    same('Personal expenses', amount(answers, 'G.503')),
  ].filter(line => line.international); // some files say 0 where they have no estimate
  const add = (label: string, parts: Line[]): Line => ({label, international: sum(parts.map(part => part.international)), american: sum(parts.map(part => part.american))});
  const paid = add('Price of a year', lines);
  const yes = (code: string) => String(answers[code]?.[0]).startsWith('Yes');
  return {
    lines,
    estimates,
    paid,
    total: estimates.length ? add('With everything', [...lines, ...estimates]) : null,
    twoPrices: outOfState != null && paid.american !== paid.international,
    varies: [...(yes('G.401') ? ['the program'] : []), ...(yes('G.301') ? ['the year of study'] : [])],
  };
}
