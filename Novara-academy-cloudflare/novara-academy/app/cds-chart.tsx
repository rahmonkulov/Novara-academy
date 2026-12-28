'use client';
import {useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent} from 'react';
import {formatPercentValue, type Point} from './cds-lib';

// Each dot is one college: its admit rate for everyone (across) against its admit rate for international
// students (up). Dots under the dashed line are harder for international students. Both axes are logarithmic,
// so "half the rate" is the same distance everywhere and the most selective colleges do not pile up in a corner.
// The table under the chart holds the same numbers.

const MARGIN = {top: 14, right: 16, bottom: 44, left: 52};
const ACROSS = {low: 3, high: 100, ticks: [5, 10, 20, 50, 100]};
const UP = {low: 1, high: 100, ticks: [1, 2, 5, 10, 20, 50, 100]};
const LABELED = 5;

// 0 at the low end of a logarithmic axis, 1 at the high end.
const place = (value: number, {low, high}: {low: number; high: number}) => Math.log(Math.min(high, Math.max(low, value)) / low) / Math.log(high / low);
const nameOf = (point: Point) => point.college.short.split(':')[0]; // "Sewanee", without the rest

type Placed = Point & {cx: number; cy: number; gap: number};
type Box = {left: number; right: number; top: number; bottom: number};

const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

// Names go on saved colleges, on the college the text beside the chart talks about and on the dots furthest from
// the line, wherever they fit without touching anything.
function placeLabels(points: Placed[], saved: number[], named: number | undefined, width: number, height: number) {
  const dots = points.map(point => ({left: point.cx - 6, right: point.cx + 6, top: point.cy - 6, bottom: point.cy + 6}));
  const wanted = [
    ...points.filter(point => saved.includes(point.college.id)),
    ...points.filter(point => point.college.id === named),
    ...[...points].sort((a, b) => Math.abs(b.gap) - Math.abs(a.gap)).slice(0, width < 480 ? 3 : LABELED),
  ];
  const placed: (Box & {point: Placed; x: number; y: number; anchor: 'start' | 'end'})[] = [];
  for (const point of new Set(wanted)) {
    const length = nameOf(point).length * 6.6 + 4;
    for (const [dx, dy, anchor] of [[10, 4, 'start'], [-10, 4, 'end'], [10, -8, 'start'], [-10, -8, 'end'], [10, 16, 'start'], [-10, 16, 'end']] as const) {
      const x = point.cx + dx;
      const y = point.cy + dy;
      const box = {left: anchor === 'start' ? x : x - length, right: anchor === 'start' ? x + length : x, top: y - 11, bottom: y + 3};
      const inside = box.left >= MARGIN.left && box.right <= width - 2 && box.top >= 0 && box.bottom <= height - MARGIN.bottom;
      if (!inside || placed.some(other => overlaps(box, other)) || dots.some(dot => overlaps(box, dot) && dot.left !== point.cx - 6)) continue;
      placed.push({...box, point, x, y, anchor});
      break;
    }
  }
  return placed;
}

export function CdsChart({points, saved, named}: {points: Point[]; saved: number[]; named?: number}) {
  const frame = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(640);
  const [active, setActive] = useState<number | null>(null);
  useEffect(() => {
    const node = frame.current;
    if (!node) return;
    const observer = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.round(entry.contentRect.width))));
    observer.observe(node);
    return () => observer.disconnect();
  }, []);

  const height = Math.round(Math.min(460, Math.max(300, width * 0.66)));
  const placed = useMemo<Placed[]>(() => {
    const across = width - MARGIN.left - MARGIN.right;
    const up = height - MARGIN.top - MARGIN.bottom;
    return [...points]
      .sort((a, b) => a.x - b.x || a.y - b.y)
      .map(point => ({...point, cx: MARGIN.left + place(point.x, ACROSS) * across, cy: MARGIN.top + (1 - place(point.y, UP)) * up, gap: Math.log(point.y / point.x)}));
  }, [points, width, height]);
  const labels = useMemo(() => placeLabels(placed, saved, named, width, height), [placed, saved, named, width, height]);
  useEffect(() => setActive(null), [points]);

  const x = (value: number) => MARGIN.left + place(value, ACROSS) * (width - MARGIN.left - MARGIN.right);
  const y = (value: number) => MARGIN.top + (1 - place(value, UP)) * (height - MARGIN.top - MARGIN.bottom);
  const shown = active != null ? placed[active] : undefined;

  // The pointer only has to be closest to a dot, not on it.
  const onPointer = (event: PointerEvent<SVGSVGElement>) => {
    const box = event.currentTarget.getBoundingClientRect();
    const px = event.clientX - box.left;
    const py = event.clientY - box.top;
    let best = -1;
    let distance = 40 * 40;
    placed.forEach((point, i) => {
      const next = (point.cx - px) ** 2 + (point.cy - py) ** 2;
      if (next < distance) {
        distance = next;
        best = i;
      }
    });
    setActive(best < 0 ? null : best);
  };
  const onKey = (event: KeyboardEvent<SVGSVGElement>) => {
    const move = {ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1}[event.key];
    if (move && placed.length) {
      event.preventDefault();
      setActive(current => (current == null ? (move > 0 ? 0 : placed.length - 1) : (current + move + placed.length) % placed.length));
    }
    if (event.key === 'Escape') setActive(null);
    if (event.key === 'Enter' && shown) window.location.assign(`/colleges/${shown.college.id}`);
  };

  return (
    <figure className="cds-chart">
      <figcaption>
        <strong>International admit rate against the rate for everyone</strong>
        <span className="cds-legend">
          <span><i className="cds-dot" aria-hidden="true" /> College</span>
          {placed.some(point => saved.includes(point.college.id)) && <span><i className="cds-dot cds-dot-saved" aria-hidden="true" /> On your list</span>}
          <span><i className="cds-dash" aria-hidden="true" /> Same rate for both</span>
        </span>
      </figcaption>
      <div className="cds-plot" ref={frame}>
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          role="application"
          tabIndex={0}
          aria-label={`Chart of ${placed.length} colleges. Use the arrow keys to move between colleges and Enter to open one. The table below has the same numbers.`}
          onPointerMove={onPointer}
          onPointerDown={onPointer}
          onPointerLeave={event => event.pointerType === 'mouse' && setActive(null)}
          onClick={() => shown && window.matchMedia('(hover: hover)').matches && window.location.assign(`/colleges/${shown.college.id}`)}
          onKeyDown={onKey}
          onBlur={() => setActive(null)}
          style={{cursor: shown ? 'pointer' : 'default'}}
        >
          {ACROSS.ticks.map(tick => (
            <g key={tick} className="cds-grid">
              <line x1={x(tick)} x2={x(tick)} y1={MARGIN.top} y2={height - MARGIN.bottom} />
              <text x={x(tick)} y={height - MARGIN.bottom + 17} textAnchor="middle">{tick}%</text>
            </g>
          ))}
          {UP.ticks.map(tick => (
            <g key={tick} className="cds-grid">
              <line x1={MARGIN.left} x2={width - MARGIN.right} y1={y(tick)} y2={y(tick)} />
              <text x={MARGIN.left - 8} y={y(tick) + 4} textAnchor="end">{tick}%</text>
            </g>
          ))}
          <text className="cds-axis" x={MARGIN.left + (width - MARGIN.left - MARGIN.right) / 2} y={height - 6} textAnchor="middle">Admit rate, all applicants</text>
          <text className="cds-axis" transform={`translate(11 ${MARGIN.top + (height - MARGIN.top - MARGIN.bottom) / 2}) rotate(-90)`} textAnchor="middle">International applicants</text>
          <line className="cds-same" x1={x(ACROSS.low)} y1={y(ACROSS.low)} x2={x(100)} y2={y(100)} />
          {placed.map((point, i) => (
            <circle key={point.college.id} className={`cds-point${saved.includes(point.college.id) ? ' cds-point-saved' : ''}${i === active ? ' cds-point-active' : ''}`} cx={point.cx} cy={point.cy} r={i === active ? 7 : 5} />
          ))}
          {labels.map(label => (
            <text key={label.point.college.id} className="cds-name" x={label.x} y={label.y} textAnchor={label.anchor}>{nameOf(label.point)}</text>
          ))}
        </svg>
        {shown && (
          <div className={`cds-tip${shown.cx > width * 0.6 ? ' cds-tip-left' : ''}`} style={{left: shown.cx, top: shown.cy}} role="status">
            <strong>{shown.college.short}</strong>
            <span><b>{formatPercentValue(shown.y)}</b> international</span>
            <span><b>{formatPercentValue(shown.x)}</b> everyone</span>
            <a href={`/colleges/${shown.college.id}`} tabIndex={-1}>Open college</a>
          </div>
        )}
      </div>
    </figure>
  );
}
