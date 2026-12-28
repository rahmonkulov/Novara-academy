'use client';
import {useEffect, useState, type CSSProperties} from 'react';
import {useSeen} from './seen';

const WIDTH = 620;
const HEIGHT = 452;
const LEFT = 44;
const BOTTOM = 408;
const CEILING = 34;
const TOP = 80; // per cent, the end of both axes
const x = (value: number) => LEFT + (value / TOP) * (WIDTH - LEFT - 12);
const y = (value: number) => BOTTOM - (value / TOP) * (BOTTOM - CEILING);

// Every dot starts on the line of equal chances and falls (or climbs) to where international students really are.
export function GapChart({rates}: {rates: number[][]}) {
  const [ref, state] = useSeen<SVGSVGElement>(0.4);
  return (
    <svg ref={ref} className="gap" data-state={state} viewBox={`0 0 ${WIDTH} ${HEIGHT}`} role="img" aria-label="Chart of 89 US colleges: share of all applicants admitted against share of international applicants admitted. Most colleges are below the line of equal chances.">
      {[0, 20, 40, 60, 80].map(value => (
        <g key={value}>
          <line x1={x(0)} x2={x(TOP)} y1={y(value)} y2={y(value)} />
          <text x={LEFT - 9} y={y(value) + 4} textAnchor="end">{value}%</text>
          {value > 0 && <text x={x(value)} y={BOTTOM + 21} textAnchor={value === TOP ? 'end' : 'middle'}>{value}%</text>}
        </g>
      ))}
      <line className="gap-same" x1={x(0)} y1={y(0)} x2={x(TOP)} y2={y(TOP)} />
      <text className="gap-label" transform={`translate(${x(69) - 6},${y(69) - 10}) rotate(${(-Math.atan((y(0) - y(TOP)) / (x(TOP) - x(0))) * 180) / Math.PI})`} textAnchor="middle">Same chance</text>
      {rates.map(([all, international], i) => (
        <circle key={i} cx={x(all)} cy={y(international)} r={6} data-up={international >= all || undefined} style={{'--from': `${y(all) - y(international)}px`, transitionDelay: `${150 + all * 9}ms`} as CSSProperties} />
      ))}
      <text className="gap-axis" x={x(TOP)} y={HEIGHT - 2} textAnchor="end">Admitted: everyone</text>
      <text className="gap-axis" x={LEFT} y={15}>Admitted: international students</text>
    </svg>
  );
}

export type Payer = {id: number; name: string; aid: number; price: number; share: number; students: number};
const dollars = (value: number) => `$${value.toLocaleString('en-US')}`;

export function PayBars({payers}: {payers: Payer[]}) {
  const [ref, state] = useSeen<HTMLOListElement>();
  const most = Math.max(...payers.map(payer => payer.price));
  return (
    <ol ref={ref} className="pay" data-state={state}>
      {payers.map((payer, i) => (
        <li key={payer.id}>
          <a href={`/colleges/${payer.id}#cds`}>{payer.name}</a>
          <span>{payer.share}% get aid</span>
          <div className="pay-price" style={{width: `${(payer.price / most) * 100}%`}}>
            <div className="pay-aid" style={{width: `${(payer.aid / payer.price) * 100}%`, transitionDelay: `${i * 90}ms`}}>{dollars(payer.aid)}</div>
          </div>
          <small>of {dollars(payer.price)}</small>
        </li>
      ))}
    </ol>
  );
}

// Counts up once, when it scrolls into view.
export function Count({value, suffix = ''}: {value: number; suffix?: string}) {
  const [ref, state] = useSeen<HTMLSpanElement>(1);
  const [shown, setShown] = useState(value);
  useEffect(() => {
    if (state === 'before') return setShown(0);
    let frame = 0;
    const began = performance.now();
    const step = (now: number) => {
      const part = Math.min(1, (now - began) / 1100);
      setShown(before => (before === value ? value : Math.round(value * (1 - (1 - part) ** 4))));
      if (part < 1) frame = requestAnimationFrame(step);
      else setShown(value);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [state, value]);
  return <span ref={ref} className="count"><span aria-hidden="true">{shown.toLocaleString('en-US')}{suffix}</span><span className="sr-only">{value.toLocaleString('en-US')}{suffix}</span></span>;
}
