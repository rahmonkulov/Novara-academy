'use client';
import {useState, type CSSProperties} from 'react';
import {MEASURES, MEASURE_KEYS, type Measure} from '../us-standing';
import {useSeen} from '../home/seen';

// Two rankings of the same universities, joined by lines: left the world (QS), right the United States. Ranks 5
// and 270 must fit in one picture, so the scale is by times, not by steps: from 1 to 10 is as far as from 10 to 100.
export type Ranked = {id: number; name: string; qs: number} & Record<Measure, number>;

const HEIGHT = 520;
const TOP = 26;
const FLOOR = HEIGHT - 26;
const LAST = 300; // the lowest rank that the scale shows
const GAP = 30; // the least distance between two names
const y = (rank: number) => TOP + (Math.log(rank) / Math.log(LAST)) * (FLOOR - TOP);

// Names keep their order but move apart until none covers another.
export function spread(ranks: number[]): number[] {
  const order = ranks.map((_, i) => i).sort((a, b) => ranks[a] - ranks[b]);
  const at = order.map(i => y(ranks[i]));
  for (let i = 1; i < at.length; i++) at[i] = Math.max(at[i], at[i - 1] + GAP);
  const over = at[at.length - 1] - FLOOR;
  if (over > 0) {
    at[at.length - 1] -= over;
    for (let i = at.length - 2; i >= 0; i--) at[i] = Math.min(at[i], at[i + 1] - GAP);
  }
  const result: number[] = [];
  order.forEach((i, n) => (result[i] = at[n]));
  return result;
}

// On a phone the names stand on the left only.
function Lines({rows, measure, title, narrow = false}: {rows: Ranked[]; measure: Measure; title: string; narrow?: boolean}) {
  const [near, setNear] = useState<number | null>(null);
  const [ref, state] = useSeen<SVGSVGElement>(0.35);
  const width = narrow ? 372 : 760;
  const [from, to] = narrow ? [166, width - 44] : [208, width - 208];
  const bend = (to - from) * 0.38;
  const left = spread(rows.map(row => row.qs));
  const right = spread(rows.map(row => row[measure]));
  return (
    <svg ref={ref} className={narrow ? 'slope-narrow' : 'slope-wide'} viewBox={`0 0 ${width} ${HEIGHT}`} role="img" aria-label={title} data-state={state} data-near={near != null || undefined} onPointerLeave={() => setNear(null)}>
      {rows.map((row, i) => {
        const line = `M${from} ${left[i]} C${from + bend} ${left[i]} ${to - bend} ${right[i]} ${to} ${right[i]}`;
        const down = {transform: `translateY(${right[i]}px)`};
        return (
          <g key={row.id} data-on={near === row.id || undefined} onPointerEnter={() => setNear(row.id)}>
            <path pathLength={1} d={line} style={{d: `path("${line}")`, transitionDelay: `${i * 70}ms`} as CSSProperties} />
            <circle cx={from} cy={left[i]} r={5} />
            <circle cx={to} cy={0} r={5} style={down} />
            <text x={from - 58} y={left[i] + 6} textAnchor="end">{row.name}</text>
            <text className="slope-n" x={from - 14} y={left[i] + 6} textAnchor="end">{row.qs}</text>
            <g className="slope-right" style={down}>
              <text className="slope-n" x={to + 14} y={6}>{row[measure]}</text>
              {!narrow && <text x={to + 58} y={6}>{row.name}</text>}
            </g>
          </g>
        );
      })}
    </svg>
  );
}

export function SlopeChart({rows, title}: {rows: Ranked[]; title: string}) {
  const [measure, setMeasure] = useState<Measure>('admit');
  return (
    <figure className="slope">
      <div className="slope-tabs" role="group" aria-label="Order in the United States by">
        {MEASURE_KEYS.map(key => <button type="button" key={key} aria-pressed={measure === key} onClick={() => setMeasure(key)}>{MEASURES[key].label}</button>)}
      </div>
      <div className="slope-heads" aria-hidden="true"><span>Rank in the world, QS</span><span>Rank in the US</span></div>
      <Lines rows={rows} measure={measure} title={title} />
      <Lines rows={rows} measure={measure} title={title} narrow />
      <div className="sr-only"><table>
        <caption>{title}</caption>
        <thead><tr><th scope="col">University</th><th scope="col">QS, world</th>{MEASURE_KEYS.map(key => <th scope="col" key={key}>{MEASURES[key].label}, US</th>)}</tr></thead>
        <tbody>{rows.map(row => <tr key={row.id}><th scope="row">{row.name}</th><td>{row.qs}</td>{MEASURE_KEYS.map(key => <td key={key}>{row[key]}</td>)}</tr>)}</tbody>
      </table></div>
    </figure>
  );
}
