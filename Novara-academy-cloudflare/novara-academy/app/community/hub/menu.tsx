'use client';
import {useEffect, useLayoutEffect, useRef, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';
import {Check} from 'lucide-react';
import {SoftLink} from '../../soft-link';
import {Window} from '../parts';

// A menu under its button; on a phone it comes from below, where the thumb is.

export type Choice = {key: string; label: string; icon?: ReactNode; note?: string; on?: boolean; danger?: boolean; href?: string; onChoose?: () => void};
export type Group = {title?: string; choices: Choice[]};

export const onPhone = (): boolean => window.matchMedia('(max-width: 760px)').matches;

function List({groups, onClose, box}: {groups: Group[]; onClose: () => void; box?: React.Ref<HTMLDivElement>}) {
  return (
    <div className="mn-list" role="menu" ref={box}>
      {groups.map((group, i) => (
        <div key={i} role="group" aria-label={group.title}>
          {group.title && <h3>{group.title}</h3>}
          {group.choices.map(({key, label, icon, note, on, danger, href, onChoose}) => {
            const inside = <>{icon}<span>{label}{note && <small>{note}</small>}</span>{on && <Check size={18} strokeWidth={2.4} />}</>;
            const press = () => {
              onClose();
              onChoose?.();
            };
            const role = on === undefined ? 'menuitem' : 'menuitemradio';
            return href
              ? <SoftLink key={key} role={role} href={href} onClick={press}>{inside}</SoftLink>
              : <button key={key} type="button" role={role} aria-checked={on} data-danger={danger || undefined} onClick={press}>{inside}</button>;
          })}
        </div>
      ))}
    </div>
  );
}

function Popover({button, groups, onClose}: {button: HTMLElement; groups: Group[]; onClose: () => void}) {
  const box = useRef<HTMLDivElement>(null);
  const [at, setAt] = useState<{top: number; left: number} | null>(null);
  useLayoutEffect(() => {
    const place = button.getBoundingClientRect();
    const {offsetWidth: width, offsetHeight: height} = box.current!;
    const below = place.bottom + 6 + height < window.innerHeight || place.top < height + 12;
    // Under a round button, which stands at the end of a line, the menu goes to the left.
    const left = button.classList.contains('ic') || place.left + width > window.innerWidth - 8 ? place.right - width : place.left;
    setAt({top: below ? place.bottom + 6 : place.top - height - 6, left: Math.max(8, left)});
  }, [button]);
  useEffect(() => {
    if (at) (box.current!.querySelector<HTMLElement>('[aria-checked=true]') ?? box.current!.querySelector<HTMLElement>('[role^=menuitem]'))?.focus({preventScroll: true});
  }, [at]);
  useEffect(() => {
    const away = (event: Event) => {
      if (event instanceof KeyboardEvent) {
        const items = [...box.current!.querySelectorAll<HTMLElement>('[role^=menuitem]')];
        const step = {ArrowDown: 1, ArrowUp: -1}[event.key];
        if (step) {
          event.preventDefault();
          items[(items.indexOf(document.activeElement as HTMLElement) + step + items.length) % items.length]?.focus();
        }
        if (event.key !== 'Escape' && event.key !== 'Tab') return;
      } else if (box.current?.contains(event.target as Node) || button.contains(event.target as Node)) return;
      onClose();
    };
    const gone = () => onClose();
    document.addEventListener('pointerdown', away);
    document.addEventListener('keydown', away);
    window.addEventListener('resize', gone);
    window.addEventListener('scroll', gone, {passive: true});
    return () => {
      document.removeEventListener('pointerdown', away);
      document.removeEventListener('keydown', away);
      window.removeEventListener('resize', gone);
      window.removeEventListener('scroll', gone);
    };
  }, [button, onClose]);
  return createPortal(<div className="mn" style={at ?? {visibility: 'hidden', top: 0, left: 0}}><List groups={groups} onClose={onClose} box={box} /></div>, document.body);
}

export function Menu({label, groups, className, children, title}: {label: string; groups: Group[]; className?: string; children: ReactNode; title?: string}) {
  const button = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<'' | 'sheet' | 'popover'>('');
  // The focus goes back to the button. A window does that itself.
  const close = useRef(() => {
    setOpen('');
    if (!onPhone()) button.current?.focus({preventScroll: true});
  }).current;
  return (
    <>
      <button
        ref={button}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open !== ''}
        aria-label={label}
        onClick={event => {
          event.stopPropagation();
          setOpen(open ? '' : onPhone() ? 'sheet' : 'popover');
        }}
      >
        {children}
      </button>
      {open === 'popover' && button.current && <Popover button={button.current} groups={groups} onClose={close} />}
      <Window open={open === 'sheet'} title={title ?? label} onClose={close} className="win-menu"><List groups={groups} onClose={close} /></Window>
    </>
  );
}
