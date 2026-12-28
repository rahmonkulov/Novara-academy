'use client';
import {useEffect, useRef, useState} from 'react';

// 'before' until the element scrolls into view, then 'seen'. A page without scripts, a reader who wants no motion
// and anything already on the screen get 'seen' at once, so nothing ever stays hidden.
export function useSeen<T extends Element>(share = 0.35) {
  const ref = useRef<T>(null);
  const [state, setState] = useState<'seen' | 'before'>('seen');
  useEffect(() => {
    const element = ref.current;
    if (!element || matchMedia('(prefers-reduced-motion: reduce)').matches || element.getBoundingClientRect().top < window.innerHeight * 0.8) return;
    setState('before');
    const watcher = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      setState('seen');
      watcher.disconnect();
    }, {threshold: share});
    watcher.observe(element);
    return () => watcher.disconnect();
  }, [share]);
  return [ref, state] as const;
}
