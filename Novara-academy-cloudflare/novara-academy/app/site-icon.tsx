'use client';
import {useState} from 'react';
import {hostOf, iconUrl} from './site-icons';

// The sign of a university: its initials, and over them the icon of its website as soon as that is there.
export function SiteIcon({website, text, className = ''}: {website?: string | null; text: string; className?: string}) {
  const [state, setState] = useState<'waiting' | 'there' | 'none'>('waiting');
  const host = hostOf(website);
  const look = (image: HTMLImageElement | null) => {
    if (image?.complete && image.naturalWidth) setState('there'); // it came before the page was ready
  };
  return (
    <span className={`school-icon ${className}`} aria-hidden="true">
      {text}
      {host && state !== 'none' && (
        <img ref={look} src={iconUrl(host)} alt="" loading="lazy" decoding="async" data-there={state === 'there' || undefined} onLoad={() => setState('there')} onError={() => setState('none')} />
      )}
    </span>
  );
}
