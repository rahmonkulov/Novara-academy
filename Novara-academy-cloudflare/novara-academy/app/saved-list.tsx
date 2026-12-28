'use client';
import {useEffect, useState, type ReactNode} from 'react';
import {Columns3, Star} from 'lucide-react';
import manifest from './cds-data/manifest.json';
import {DATA_VERSION, PER_PAGE, parseSat, type College} from './colleges-lib';
import {CollegeCard, UniversityCard} from './explorer-cards';
import {SatField} from './explorer-shell';
import {SoftLink} from './soft-link';
import {loadJson} from './load-json';
import type {Saved} from './site-chrome';
import {WORLD_DATA_VERSION, WORLD_PER_PAGE, type WorldUniversity} from './world-lib';

// My list: every starred university in one place. US colleges and universities elsewhere come from different
// sources, so each group loads on its own and one can still show when the other source is down.

const SIDE_BY_SIDE = 8; // the most columns the Common Data Set page shows side by side

async function loadByIds<T>(path: string, ids: (string | number)[], perPage: number, version: number, signal: AbortSignal): Promise<T[]> {
  const pages = Array.from({length: Math.ceil(ids.length / perPage)}, (_, page) =>
    loadJson<{results: T[]}>(`${path}?ids=${ids.join(',')}${page ? `&page=${page}` : ''}&v=${version}`, signal, 'This data is temporarily unavailable.'));
  return (await Promise.all(pages)).flatMap(page => page.results);
}

function Group<T extends {id: string | number}>({title, path, ids, perPage, version, aside, card}: {
  title: string;
  path: string;
  ids: T['id'][];
  perPage: number;
  version: number;
  aside?: ReactNode;
  card: (item: T) => ReactNode;
}) {
  const [items, setItems] = useState<T[] | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  // Taking a star off only hides the card, so the list loads once.
  useEffect(() => {
    const controller = new AbortController();
    setError('');
    loadByIds<T>(path, ids, perPage, version, controller.signal)
      .then(setItems)
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'This data is temporarily unavailable.');
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt]);
  const byId = new Map(items?.map(item => [item.id, item]));
  const shown = ids.flatMap(id => byId.get(id) ?? []); // newest star first
  if (!ids.length) return null;
  return (
    <section className="cx-saved-group" aria-label={title}>
      <header>
        <h2>{title} <span>{ids.length}</span></h2>
        {aside}
      </header>
      {error ? (
        <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
      ) : !items ? (
        <div className="cx-grid" aria-busy="true">{ids.slice(0, 6).map(id => <div className="cx-card cx-skeleton" key={id} />)}</div>
      ) : (
        <div className="cx-grid">{shown.map(card)}</div>
      )}
    </section>
  );
}

export function SavedList({saved, loaded, onSat, onToggleCollege, onToggleUniversity}: {
  saved: Saved;
  loaded: boolean;
  onSat: (sat: string) => void;
  onToggleCollege: (id: number) => void;
  onToggleUniversity: (id: string) => void;
}) {
  if (!loaded) return <div className="cx-grid" aria-busy="true"><div className="cx-card cx-skeleton" /></div>;
  if (!saved.colleges.length && !saved.universities.length) {
    return <div className="empty-state"><Star size={28} /><h3>Your list is empty.</h3><p>Tap the star on any university to save it here.</p></div>;
  }
  const sat = parseSat(saved.sat);
  const withFile = saved.colleges.filter(id => manifest.answerParts.some(part => part.includes(id))).length;
  return (
    <>
      <Group<College>
        title="United States"
        path="/api/colleges"
        ids={saved.colleges}
        perPage={PER_PAGE}
        version={DATA_VERSION}
        aside={
          <div className="cx-saved-tools">
            <SatField value={saved.sat} onChange={onSat} />
            {withFile > 1 && <SoftLink className="secondary" href={`/colleges/cds?mine=1${withFile <= SIDE_BY_SIDE ? '&side=1' : ''}`}><Columns3 size={16} /> {withFile <= SIDE_BY_SIDE ? 'Compare side by side' : 'Compare in a table'}</SoftLink>}
          </div>
        }
        card={college => <CollegeCard key={college.id} college={college} sat={sat} saved onToggle={() => onToggleCollege(college.id)} />}
      />
      <Group<WorldUniversity>
        title="Other countries"
        path="/api/universities"
        ids={saved.universities}
        perPage={WORLD_PER_PAGE}
        version={WORLD_DATA_VERSION}
        card={university => <UniversityCard key={university.id} university={university} saved onToggle={() => onToggleUniversity(university.id)} />}
      />
    </>
  );
}
