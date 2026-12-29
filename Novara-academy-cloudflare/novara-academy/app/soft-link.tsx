'use client';
import {useRouter} from 'next/navigation';
import type {ComponentProps} from 'react';
import {coolInside, goInside, warmInside} from './inside';

// A link that swaps the page without loading everything again. (The <Link> of vinext 1.0.0-beta.5 fails in the
// production build; its router works.) `scroll={false}` keeps the page where it is, so a menu stays under the
// pointer. `onChoose` handles the click without leaving the page, and returns false when the link leads elsewhere.
export function SoftLink({href, onChoose, scroll = true, onClick, children, ...rest}: {href: string; onChoose?: () => boolean; scroll?: boolean} & ComponentProps<'a'>) {
  const router = useRouter();
  return (
    <a
      {...rest}
      href={href}
      onTouchStart={() => warmInside(href)}
      onPointerEnter={event => event.pointerType === 'mouse' && warmInside(href, 70)}
      onPointerLeave={coolInside}
      onClick={event => {
        onClick?.(event);
        if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return; // new tab or window
        event.preventDefault();
        if (!onChoose?.() && !goInside(href)) router.push(href, {scroll});
      }}
    >
      {children}
    </a>
  );
}
