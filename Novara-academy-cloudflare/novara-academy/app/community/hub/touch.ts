'use client';
import {useEffect, useLayoutEffect, useRef} from 'react';

// What a finger can do on a phone besides pressing: pull a list down to load it again, and swipe between lists.

// The movement belongs to us. Otherwise the browser throws the page on after a fast one, and for half a second a press
// would only stop that.
export const keep = (event: TouchEvent): void => {
  if (event.cancelable) event.preventDefault();
};

export function usePull(refresh: () => Promise<unknown>) {
  const list = useRef<HTMLDivElement>(null);
  const again = useRef(refresh);
  useEffect(() => {
    again.current = refresh;
  });
  useEffect(() => {
    const node = list.current;
    if (!node || !window.matchMedia('(pointer: coarse)').matches) return;
    let [x, y, pulled, held, running] = [0, 0, 0, false, false];
    const put = (distance: number, slowly: boolean) => {
      node.style.transition = slowly ? 'transform .28s cubic-bezier(.2,.8,.2,1)' : '';
      node.style.transform = distance ? `translateY(${distance}px)` : '';
      node.style.setProperty('--pull', String(Math.min(1, distance / 60)));
    };
    const start = (event: TouchEvent) => {
      held = window.scrollY <= 0 && !running && event.touches.length === 1;
      [x, y, pulled] = [event.touches[0].clientX, event.touches[0].clientY, 0];
    };
    const pull = (event: TouchEvent) => {
      if (!held) return;
      const [right, down] = [event.touches[0].clientX - x, event.touches[0].clientY - y];
      if (!pulled && (down < 0 || Math.abs(right) > Math.max(10, down) || window.scrollY > 0)) held = false;
      if (!held || (!pulled && down < 8)) return;
      pulled = Math.max(1, Math.min(110, (down - 8) * 0.5));
      keep(event);
      put(pulled, false);
    };
    const end = () => {
      if (!held || !pulled) return;
      held = false;
      if (pulled < 60) return put(0, true);
      running = true;
      navigator.vibrate?.(8);
      put(56, true);
      node.dataset.pulled = '';
      void again.current().finally(() => {
        running = false;
        delete node.dataset.pulled;
        put(0, true);
      });
    };
    node.addEventListener('touchstart', start, {passive: true});
    node.addEventListener('touchmove', pull, {passive: false});
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', end);
    return () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', pull);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', end);
    };
  }, []);
  return list;
}

// Lists that stand next to each other: `at` is the one that is shown, `last` the one at the end. The list goes with the
// finger, and far or fast enough the next one takes its place. The edges of the screen belong to the phone itself, and
// rows that move sideways keep the finger for themselves.
export function useSwipe(at: number, last: number, turn: (to: number) => void) {
  const list = useRef<HTMLDivElement>(null);
  const latest = useRef({at, last, turn});
  useEffect(() => {
    latest.current = {at, last, turn};
  });
  useLayoutEffect(() => void (list.current && Object.assign(list.current.style, {transform: '', transition: ''})), [at]);
  useEffect(() => {
    const node = list.current;
    if (!node || !window.matchMedia('(pointer: coarse)').matches) return;
    let from: {x: number; y: number; time: number; held: boolean} | null = null;
    const put = (transform: string, transition = '') => Object.assign(node.style, {transform, transition});
    const next = (right: number) => latest.current.at + (right < 0 ? 1 : -1);
    const there = (to: number) => to >= 0 && to <= latest.current.last;
    const settle = () => {
      if (from?.held) put('', 'transform .26s cubic-bezier(.2,.8,.2,1)');
      from = null;
    };
    const start = (event: TouchEvent) => {
      const {clientX: x, clientY: y} = event.touches[0];
      const free = event.touches.length === 1 && x > 28 && x < window.innerWidth - 28 && !(event.target as HTMLElement).closest('[data-sideways]');
      from = free ? {x, y, time: event.timeStamp, held: false} : null;
    };
    const drag = (event: TouchEvent) => {
      if (!from) return;
      const [right, down] = [event.touches[0].clientX - from.x, event.touches[0].clientY - from.y];
      if (!from.held) {
        if (Math.abs(right) < 10 && Math.abs(down) < 10) return;
        if (Math.abs(right) < 1.6 * Math.abs(down)) return void (from = null); // it scrolls
        from.held = true;
      }
      keep(event);
      put(`translateX(${Math.round((right - Math.sign(right) * 10) * (there(next(right)) ? 1 : 0.2))}px)`);
    };
    const end = (event: TouchEvent) => {
      if (!from?.held) return settle();
      const right = event.changedTouches[0].clientX - from.x;
      const speed = Math.abs(right) / Math.max(1, event.timeStamp - from.time);
      if (!there(next(right)) || (Math.abs(right) < 110 && (Math.abs(right) < 36 || speed < 0.35))) return settle();
      from = null;
      latest.current.turn(next(right));
    };
    node.addEventListener('touchstart', start, {passive: true});
    node.addEventListener('touchmove', drag, {passive: false});
    node.addEventListener('touchend', end);
    node.addEventListener('touchcancel', settle);
    return () => {
      node.removeEventListener('touchstart', start);
      node.removeEventListener('touchmove', drag);
      node.removeEventListener('touchend', end);
      node.removeEventListener('touchcancel', settle);
    };
  }, []);
  return list;
}
