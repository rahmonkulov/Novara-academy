'use client';
import {useEffect, useRef, useState} from 'react';
import {useRouter} from 'next/navigation';
import {Pause, Play} from 'lucide-react';
import {placeHref, placeName} from '../explorer-lib';
import {SoftLink} from '../soft-link';
import {project, readLights, viewOf, type LightFile, type Lights, type View} from './night-sky';

export type Stop = {id: string; name: string; when: string; href: string; at: [lat: number, lng: number]};

const STAY = 4800; // how long the map shows one closing date
const SUNSET = 2600; // how long the lights take to come on, all around the world
const FLARE = 420;
const MANY = 6; // places with this many universities glow gold

// Drawn once and then copied: a soft gold glow.
function glowOf(size: number, inner: string): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d')!;
  const half = size / 2;
  const light = context.createRadialGradient(half, half, 0, half, half, half);
  light.addColorStop(0, inner);
  light.addColorStop(0.35, inner.replace(/[\d.]+\)$/, '0.16)'));
  light.addColorStop(1, inner.replace(/[\d.]+\)$/, '0)'));
  context.fillStyle = light;
  context.fillRect(0, 0, size, size);
  return canvas;
}

const radiusOf = (many: number) => 0.7 + 0.42 * Math.log2(many);

// The whole drawing: `sky` keeps the finished lights, every frame copies it and adds what moves.
class Night {
  private context: CanvasRenderingContext2D;
  private sky = document.createElement('canvas');
  private paint = this.sky.getContext('2d')!;
  private glow = glowOf(96, 'rgba(255,205,110,0.42)');
  private beam = glowOf(128, 'rgba(255,205,110,1)');
  private order: Uint16Array; // lights in the order in which they come on
  private wait: Float32Array; // when each comes on, from 0 to 1
  private lit = 0;
  private flares: {i: number; at: number}[] = [];
  private twinkling: number[];
  private frame = 0;
  private began = 0;
  private last = 0;
  private stopSince = 0;
  private stop: [x: number, y: number] | null = null;
  private look: number;
  private ratio = 1;
  private width = 0;
  private height = 0;
  view: View = {scale: 1, left: 0, top: 0, pans: false};
  still = false;

  constructor(private canvas: HTMLCanvasElement, readonly lights: Lights, private label: () => HTMLElement | null, sunset: number) {
    this.context = canvas.getContext('2d')!;
    // Evening starts at the visitor's own longitude, read from the clock: 15 degrees for each hour.
    const [homeX, homeY] = project(38, -new Date().getTimezoneOffset() / 4);
    this.look = homeX;
    const {x, y, many} = lights;
    const far = Array.from(x, (value, i) => Math.hypot(value - homeX, (y[i] - homeY) * 0.7));
    const most = far.reduce((a, b) => Math.max(a, b), 0);
    this.wait = Float32Array.from(far, value => value / most);
    this.order = Uint16Array.from(x.keys()).sort((a, b) => this.wait[a] - this.wait[b]);
    const big = [...many.keys()].filter(i => many[i] >= MANY);
    this.twinkling = big.filter((_, i) => i % 7 === 0);
    this.began = performance.now() + (sunset ? 0 : -SUNSET);
    this.resize();
  }

  resize() {
    const box = this.canvas.getBoundingClientRect();
    this.ratio = Math.min(window.devicePixelRatio || 1, 2);
    this.width = box.width;
    this.height = box.height;
    this.canvas.width = Math.round(box.width * this.ratio);
    this.canvas.height = Math.round(box.height * this.ratio);
    this.view = viewOf(box.width, box.height, this.look);
    this.sky.width = Math.ceil(5.5 * this.view.scale * this.ratio);
    this.sky.height = this.canvas.height;
    this.paint.setTransform(this.ratio, 0, 0, this.ratio, 0, 0);
    this.lit = 0; // paint everything again, without the show for lights that are already on
    this.flares = [];
    this.draw(performance.now(), true);
  }

  // x in the sky canvas, which is as wide as the world
  private skyX = (x: number) => (x + 2.75) * this.view.scale;

  private addLight(i: number) {
    const {x, y, many} = this.lights;
    const px = this.skyX(x[i]);
    const py = this.view.top - y[i] * this.view.scale;
    const radius = radiusOf(many[i]);
    if (many[i] >= MANY) this.paint.drawImage(this.glow, px - radius * 6, py - radius * 6, radius * 12, radius * 12);
    this.paint.fillStyle = many[i] >= MANY ? `rgba(255,228,176,${Math.min(1, 0.6 + 0.1 * Math.log2(many[i]))})` : `rgba(198,216,242,${0.44 + 0.14 * Math.log2(many[i])})`;
    this.paint.beginPath();
    this.paint.arc(px, py, radius, 0, 7);
    this.paint.fill();
  }

  show(at: [lat: number, lng: number] | null) {
    this.stop = at && project(...at);
    this.stopSince = performance.now();
    if (this.still) this.draw(this.stopSince, true);
  }

  // The light nearest to a point on the screen, or -1.
  hit(px: number, py: number): number {
    const {x, y} = this.lights;
    const {scale, left, top} = this.view;
    let best = -1;
    let bestDistance = 13 * 13;
    for (let i = 0; i < x.length; i++) {
      const dx = left + x[i] * scale - px;
      const dy = top - y[i] * scale - py;
      const distance = dx * dx + dy * dy;
      if (distance < bestDistance) {
        best = i;
        bestDistance = distance;
      }
    }
    return best;
  }

  placeOf = (i: number): [number, number] => [this.view.left + this.lights.x[i] * this.view.scale, this.view.top - this.lights.y[i] * this.view.scale];

  private draw(now: number, all = false) {
    const {context, ratio} = this;
    const evening = this.still ? 1 : Math.min(1, (now - this.began) / SUNSET);
    const front = evening * (2 - evening); // fast at first, then slower
    while (this.lit < this.order.length && this.wait[this.order[this.lit]] <= front) {
      const i = this.order[this.lit++];
      this.addLight(i);
      if (!all && this.lights.many[i] > 1) this.flares.push({i, at: now});
    }
    if (this.view.pans && this.stop) {
      const goal = this.stop[0];
      this.look += this.still ? goal - this.look : (goal - this.look) * 0.07;
      this.view = viewOf(this.width, this.height, this.look);
    }
    const {scale, left, top} = this.view;
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.clearRect(0, 0, this.canvas.width, this.canvas.height);
    context.drawImage(this.sky, Math.round((left - 2.75 * scale) * ratio), 0);
    context.setTransform(ratio, 0, 0, ratio, 0, 0);
    context.globalCompositeOperation = 'lighter';
    this.flares = this.flares.filter(flare => now - flare.at < FLARE);
    for (const {i, at} of this.flares) {
      const rest = 1 - (now - at) / FLARE;
      const [x, y] = this.placeOf(i);
      const size = (10 + 5 * radiusOf(this.lights.many[i])) * (1.7 - 0.7 * rest);
      context.globalAlpha = rest * 0.75;
      context.drawImage(this.glow, x - size, y - size, size * 2, size * 2);
    }
    if (evening === 1 && !this.still) {
      this.twinkling.forEach((i, n) => {
        const pulse = Math.sin(now / (900 + (n % 9) * 170) + n * 1.7);
        if (pulse < 0.2) return;
        const [x, y] = this.placeOf(i);
        const size = 6.5 * radiusOf(this.lights.many[i]);
        context.globalAlpha = (pulse - 0.2) * 0.8;
        context.drawImage(this.glow, x - size, y - size, size * 2, size * 2);
      });
    }
    context.globalAlpha = 1;
    this.drawStop(now, left, top, scale);
    context.globalCompositeOperation = 'source-over';
  }

  private drawStop(now: number, left: number, top: number, scale: number) {
    const label = this.label();
    if (!this.stop) return;
    const {context} = this;
    const x = left + this.stop[0] * scale;
    const y = top - this.stop[1] * scale;
    const age = this.still ? 9999 : now - this.stopSince;
    const grow = Math.min(1, age / 500);
    context.globalAlpha = grow;
    context.drawImage(this.beam, x - 34, y - 34, 68, 68);
    context.globalAlpha = 1;
    context.strokeStyle = '#ffc552';
    for (const start of [0, 700]) {
      const wave = (age - start) / 1500;
      if (wave <= 0 || wave >= 1) continue;
      context.globalAlpha = 1 - wave;
      context.lineWidth = 1.5;
      context.beginPath();
      context.arc(x, y, 5 + 38 * (1 - (1 - wave) ** 3), 0, 7);
      context.stroke();
    }
    context.globalAlpha = 0.9 * grow;
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(x, y, 11, 0, 7);
    context.stroke();
    context.globalAlpha = 1;
    if (label) {
      label.dataset.side = this.view.pans ? 'below' : x > this.width - 330 ? 'left' : 'right';
      label.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
    }
  }

  run() {
    const step = (now: number) => {
      this.frame = requestAnimationFrame(step);
      if (now - this.began > SUNSET + FLARE && now - this.last < 32) return; // 30 pictures a second are enough for twinkling
      this.last = now;
      this.draw(now);
    };
    cancelAnimationFrame(this.frame);
    if (this.still) this.draw(performance.now(), true);
    else this.frame = requestAnimationFrame(step);
  }

  rest() {
    cancelAnimationFrame(this.frame);
  }
}

let names: Promise<string[][]> | null = null;
const loadNames = () => {
  names ??= fetch('/light-names.json').then(response => response.json() as Promise<string[]>).then(list => list.map(text => text.split('|')));
  names.catch(() => {
    names = null;
  });
  return names;
};

export function NightMap({stopsOf}: {stopsOf: (round: number) => Stop[]}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const label = useRef<HTMLAnchorElement>(null);
  const night = useRef<Night | null>(null);
  const router = useRouter();
  const [ready, setReady] = useState(false);
  const [paused, setPaused] = useState(false);
  const [held, setHeld] = useState(false); // the pointer or the focus is on the label
  const [turn, setTurn] = useState({round: 0, at: 0});
  const [tip, setTip] = useState<{x: number; y: number; place: string; many: number; country: string; left: boolean} | null>(null);
  const stops = stopsOf(turn.round);
  const stop = stops[turn.at];

  useEffect(() => {
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    let open = true;
    if (calm) setPaused(true);
    fetch('/lights.json')
      .then(response => response.json() as Promise<LightFile>)
      .then(file => {
        if (!open || !canvas.current) return;
        const map = new Night(canvas.current, readLights(file), () => label.current, calm ? 0 : SUNSET);
        map.still = calm;
        night.current = map;
        setReady(true);
      })
      .catch(() => {}); // the page works without the map
    return () => {
      open = false;
      night.current?.rest();
      night.current = null;
    };
  }, []);

  // Draw only while the map can be seen.
  useEffect(() => {
    const map = night.current;
    const element = canvas.current;
    if (!ready || !map || !element) return;
    map.still = paused;
    let visible = true;
    const update = () => (visible && !document.hidden ? map.run() : map.rest());
    const watcher = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      update();
    });
    const sizer = new ResizeObserver(() => map.resize());
    watcher.observe(element);
    sizer.observe(element);
    document.addEventListener('visibilitychange', update);
    return () => {
      watcher.disconnect();
      sizer.disconnect();
      document.removeEventListener('visibilitychange', update);
      map.rest();
    };
  }, [ready, paused]);

  const stopId = stop?.id;
  useEffect(() => {
    if (ready) night.current?.show(stop?.at ?? null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, stopId]);

  useEffect(() => {
    if (!ready || paused || held || stops.length < 2) return;
    const timer = setTimeout(() => setTurn(({round, at}) => (at + 1 < stops.length ? {round, at: at + 1} : {round: round + 1, at: 0})), STAY + (turn.at || turn.round ? 0 : SUNSET / 2));
    return () => clearTimeout(timer);
  }, [ready, paused, held, turn, stops.length]);

  const point = (event: React.PointerEvent) => {
    const map = night.current;
    if (!map || event.pointerType !== 'mouse') return;
    const box = event.currentTarget.getBoundingClientRect();
    const i = map.hit(event.clientX - box.left, event.clientY - box.top);
    if (i < 0) return setTip(null);
    void loadNames().then(list => {
      if (!night.current || !canvas.current) return;
      const {lights} = map;
      const country = lights.country[i];
      const [x, y] = map.placeOf(i);
      setTip({x, y, place: list[country][i - lights.first[country]], many: lights.many[i], country: lights.countries[country], left: x > box.width - 260});
    }, () => {});
  };

  return (
    <div className="nm" data-ready={ready || undefined}>
      <canvas
        ref={canvas}
        aria-hidden="true"
        data-link={tip ? true : undefined}
        onPointerMove={point}
        onPointerLeave={() => setTip(null)}
        onClick={() => tip && router.push(placeHref(tip.country))}
      />
      {tip && (
        <div className="nm-tip" data-side={tip.left ? 'left' : 'right'} style={{transform: `translate(${tip.x}px,${tip.y}px)`}}>
          <div><strong>{tip.place}</strong>{placeName(tip.country)}<br />{tip.many === 1 ? '1 university or college' : `${tip.many} universities and colleges`}</div>
        </div>
      )}
      {ready && stop && (
        <SoftLink ref={label} key={stop.id} className="nm-stop" href={stop.href} onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onFocus={() => setHeld(true)} onBlur={() => setHeld(false)}>
          <span><strong>{stop.name}</strong>{stop.when}</span>
        </SoftLink>
      )}
      <div className="nm-key">
        <span>Each light is a place with a university. The gold ones have six or more.</span>
        <button type="button" onClick={() => setPaused(!paused)} aria-label={paused ? 'Move the map again' : 'Pause the map'}>{paused ? <Play size={15} /> : <Pause size={15} />}</button>
      </div>
    </div>
  );
}
