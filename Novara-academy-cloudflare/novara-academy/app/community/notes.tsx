'use client';
import {useEffect, useState} from 'react';
import {loadJson} from '../load-json';
import {SoftLink} from '../soft-link';
import {communityHref} from './first';
import {act, refresh} from './me';
import {Light, Time, nowSeconds} from './parts';
import type {Note} from './posts';
import {postHref} from './rules';

// What a person is told about: answers to them, and news from the universities they joined. Seeing them once is enough,
// so the number in the header goes away.
export function Notes({most = 40, onGo}: {most?: number; onGo?: () => void}) {
  const [notes, setNotes] = useState<Note[] | null>(null);
  const [error, setError] = useState('');
  useEffect(() => {
    const controller = new AbortController();
    loadJson<{notes: Note[]}>('/api/community?notes=1', controller.signal, 'This did not load.')
      .then(body => {
        setNotes(body.notes);
        if (body.notes.some(note => note.fresh)) void act('seen').then(refresh).catch(() => {});
      })
      .catch(problem => controller.signal.aborted || setError((problem as Error).message));
    return () => controller.abort();
  }, []);
  if (error) return <p className="form-error" role="alert">{error}</p>;
  if (!notes) return <div className="cx-skeleton ac-wait" aria-busy="true" />;
  if (!notes.length) return <p className="nt-none">When someone answers you, or a university you joined has news, you find it here.</p>;
  return (
    <ul className="nt">
      {notes.slice(0, most).map(note => (
        <li key={note.id} data-fresh={note.fresh === 1 || undefined}>
          <SoftLink href={note.kind === 'light' ? communityHref(note.post) : note.kind === 'news' ? postHref(note.post) : `${postHref(note.post)}#${note.id}`} onClick={onGo}>
            {note.kind === 'light' ? (
              <><span><Light name={note.place} /> is here now</span><span>Its light is on. Ask what you want to know.</span></>
            ) : note.kind === 'news' ? (
              <><span><Light name={note.place} /> has news</span><span>{note.title}</span></>
            ) : (
              <><span>{note.official ? <Light name={note.place} /> : <strong>{note.author || 'Someone who left'}</strong>} answered in “{note.title || 'a deleted post'}”</span><span>{note.text}</span></>
            )}
            <Time at={note.created} now={nowSeconds()} />
          </SoftLink>
        </li>
      ))}
    </ul>
  );
}
