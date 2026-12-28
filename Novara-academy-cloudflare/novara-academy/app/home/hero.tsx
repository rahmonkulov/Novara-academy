'use client';
import {useCallback, useMemo} from 'react';
import {inDays, daysUntil, pageOf, tour, type Deadline} from '../deadlines';
import {PLACES} from '../explorer-lib';
import {SoftLink} from '../soft-link';
import {useToday} from '../today';
import {UniversitySearch, type Known} from '../university-search';
import {NightMap} from './night-map';

const POPULAR = ['US', 'HK', 'KR', 'CN', 'TR', 'UZ'];

export function Hero({deadlines, known, today: atRequest}: {deadlines: Deadline[]; known: Known[]; today: string}) {
  const today = useToday(atRequest);
  const stopsOf = useCallback(
    (round: number) => tour(deadlines, today, round).map(item => ({id: item.id, name: item.name, when: `closes ${inDays(daysUntil(item.date, today))}`, href: pageOf(item), at: item.at})),
    [deadlines, today],
  );
  const noted = useMemo(() => {
    const next = new Map<string, string>();
    for (const item of deadlines) if (item.date >= today && !next.has(pageOf(item))) next.set(pageOf(item), `closes ${inDays(daysUntil(item.date, today))}`);
    return known.map(item => ({...item, note: next.get(item.href)}));
  }, [deadlines, known, today]);

  return (
    <section className="hero">
      <NightMap stopsOf={stopsOf} />
      <div className="hero-text wrap">
        <h1>Every light is a university.</h1>
        <p>Find yours among more than 30,000. Admission rates, real prices, aid and deadlines, straight from official data.</p>
        <UniversitySearch known={noted} />
        <nav className="hero-places" aria-label="Popular places">
          {POPULAR.map(key => {
            const place = PLACES.find(item => item.key === key);
            return place && <SoftLink key={key} href={place.href}>{place.label}</SoftLink>;
          })}
        </nav>
      </div>
    </section>
  );
}
