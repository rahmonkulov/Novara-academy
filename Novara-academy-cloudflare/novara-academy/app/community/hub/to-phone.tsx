'use client';
import {useState, useSyncExternalStore} from 'react';
import {EllipsisVertical, Share, Smartphone, SquarePlus} from 'lucide-react';
import {Window} from '../parts';

// On the Home Screen of a phone the community opens like any other app. Android asks by itself when the page tells it
// to; on an iPhone the person has to do it.

type Ask = Event & {prompt: () => Promise<unknown>};
let ask: Ask | null = null;
let done = false;
const watchers = new Set<() => void>();
const watch = (watcher: () => void) => {
  watchers.add(watcher);
  return () => void watchers.delete(watcher);
};
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault(); // no bar over the page: there is a line in the menu for it
    ask = event as Ask;
  });
  window.addEventListener('appinstalled', () => {
    done = true;
    watchers.forEach(watcher => watcher());
  });
}
const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const canBe = () => !done && window.matchMedia('(pointer: coarse)').matches && !window.matchMedia('(display-mode: standalone)').matches;

export function ToPhone() {
  const shown = useSyncExternalStore(watch, canBe, () => false);
  const [how, setHow] = useState<'' | 'apple' | 'other'>('');
  if (!shown) return null;
  const add = () => {
    if (!ask) return setHow(isApple() ? 'apple' : 'other');
    void ask.prompt().catch(() => setHow('other'));
    ask = null; // it can ask once
  };
  return (
    <>
      <button type="button" className="hs-phone" onClick={add}><Smartphone size={20} /> Put Novara on your Home Screen</button>
      <Window open={how !== ''} title="On your Home Screen" onClose={() => setHow('')}>
        <p>Then it opens with one press and fills the whole screen, like your other apps.</p>
        {how === 'apple' ? (
          <ol className="steps">
            <li>Press <Share size={18} aria-hidden="true" /> <strong>Share</strong>. In newer versions of Safari it is behind <strong>•••</strong></li>
            <li>Choose <SquarePlus size={18} aria-hidden="true" /> <strong>Add to Home Screen</strong></li>
            <li>Press <strong>Add</strong></li>
          </ol>
        ) : (
          <ol className="steps">
            <li>Press <EllipsisVertical size={18} aria-hidden="true" /> at the top of your browser</li>
            <li>Choose <strong>Add to Home screen</strong> or <strong>Install app</strong></li>
          </ol>
        )}
      </Window>
    </>
  );
}
