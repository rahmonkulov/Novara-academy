import type {CdsAnswers} from './cds-lib';
import {pricesOf, type Line} from './prices';

const dollars = (value: number | null) => (value == null ? '' : `$${Math.round(value).toLocaleString('en-US')}`);

export function PriceTable({answers, year}: {answers: CdsAnswers; year: string}) {
  const prices = pricesOf(answers);
  if (!prices) return null;
  const {lines, estimates, paid, total, twoPrices, varies} = prices;
  const row = (line: Line, className?: string) => (
    <tr key={line.label} className={className}>
      <th scope="row">{line.label}</th>
      <td className="cds-num">{dollars(line.international)}</td>
      {twoPrices && <td className="cds-num">{dollars(line.american)}</td>}
    </tr>
  );
  return (
    <section className="price" aria-labelledby="price-title">
      <h3 id="price-title">What a year costs, {year}</h3>
      <table className="cds-table">
        <thead>
          <tr>
            <td />
            <th scope="col" className="cds-num">International student</th>
            {twoPrices && <th scope="col" className="cds-num">American from another state</th>}
          </tr>
        </thead>
        <tbody>
          {lines.map(line => row(line))}
          {row(paid, 'cds-total')}
          {estimates.map(line => row(line))}
          {total && row(total, 'cds-total')}
        </tbody>
      </table>
      <p>
        {twoPrices && <><strong>You pay {dollars(paid.international! - paid.american!)} more</strong> than an American from another state. Many websites show only their price. </>}
        Before any aid. {estimates.length > 0 && 'The college estimates books, transport and personal expenses; you do not pay them to the college. '}
        {varies.length > 0 && `Tuition depends on ${varies.join(' and ')}, so check yours on the college’s website.`}
      </p>
    </section>
  );
}
