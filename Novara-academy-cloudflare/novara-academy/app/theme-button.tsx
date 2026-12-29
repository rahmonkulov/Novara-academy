'use client';
import {useEffect, useState} from 'react';
import {Moon, Sun} from 'lucide-react';

const THEME_KEY = 'novara-theme';

// layout.tsx sets the theme before the page is drawn. This button only switches it.
export function ThemeButton({words = false, className = ''}: {words?: boolean; className?: string}) {
  const [dark, setDark] = useState(false);
  useEffect(() => setDark(document.documentElement.classList.contains('dark')), []);
  const flip = () => {
    const next = !dark;
    const apply = () => document.documentElement.classList.toggle('dark', next);
    setDark(next);
    try {
      localStorage.setItem(THEME_KEY, next ? 'dark' : 'light');
    } catch {
      // Without storage the choice holds for this page.
    }
    if ('startViewTransition' in document && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(apply);
    else apply();
  };
  return (
    <button type="button" className={className || (words ? 'sh-theme-words' : 'sh-icon sh-theme')} onClick={flip} aria-label={dark ? 'Use light theme' : 'Use dark theme'}>
      {dark ? <Sun size={19} /> : <Moon size={19} />}{words && (dark ? 'Light theme' : 'Dark theme')}
    </button>
  );
}
