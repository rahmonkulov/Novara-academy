'use client';
import {useEffect, useState, useSyncExternalStore} from 'react';
import {Star} from 'lucide-react';
import {
  LEGACY_SAT_KEY, MAX_SAVED, profileParts, readLists, readStoredProfile, summarizeProfile, usableScore, writeLists, writeScores,
  type ProfileSummary, type SavedLists, type Scores,
} from './profile-store';

// What a student enters once and reuses on every page: SAT and IELTS live in the questionnaire profile,
// saved universities in their own key. Both stay in this browser only (see profile-store.ts).
export type Saved = Scores & SavedLists;
const EMPTY_SAVED: Saved = {sat: '', ielts: '', colleges: [], universities: []};

function readSaved(): Saved {
  try {
    const lists = readLists(localStorage);
    const profile = readStoredProfile(localStorage)?.profile;
    let sessionSat = '';
    try {
      sessionSat = usableScore(sessionStorage.getItem(LEGACY_SAT_KEY));
    } catch {
      // Session storage can be blocked separately.
    }
    return {
      sat: usableScore(profile?.sat) || lists.legacy.sat || sessionSat,
      ielts: usableScore(profile?.ielts) || lists.legacy.ielts,
      colleges: lists.colleges,
      universities: lists.universities,
    };
  } catch {
    return EMPTY_SAVED;
  }
}

// One state for the whole page: the header counts the list, the deadlines board lights up what is on it, and a
// star pressed anywhere shows everywhere, in other tabs too.
type Store = {saved: Saved; loaded: boolean};
const ON_THE_SERVER: Store = {saved: EMPTY_SAVED, loaded: false};
let store = ON_THE_SERVER;
const watchers = new Set<() => void>();

export function readAgain() {
  store = {saved: readSaved(), loaded: true};
  watchers.forEach(watcher => watcher());
}

function watch(onChange: () => void) {
  if (!watchers.size) {
    // The first reader of a page: another page may have changed the storage since. Older versions kept the SAT
    // elsewhere, so what was read is written back to its place.
    store = {saved: readSaved(), loaded: true};
    keep(store.saved, true, true);
    window.addEventListener('storage', readAgain);
  }
  watchers.add(onChange);
  return () => {
    watchers.delete(onChange);
    if (!watchers.size) window.removeEventListener('storage', readAgain);
  };
}

function keep(saved: Saved, lists: boolean, scores: boolean) {
  try {
    if (lists) writeLists(localStorage, saved);
    if (scores) writeScores(localStorage, {sat: saved.sat, ielts: saved.ielts});
    sessionStorage.removeItem(LEGACY_SAT_KEY);
  } catch {
    // Storage can be unavailable (private mode); everything still works for this visit.
  }
}

function change(patch: Partial<Saved>) {
  store = {saved: {...store.saved, ...patch}, loaded: true};
  keep(store.saved, 'colleges' in patch || 'universities' in patch, 'sat' in patch || 'ielts' in patch);
  watchers.forEach(watcher => watcher());
}

const toggled = <T,>(list: T[], item: T): T[] => (list.includes(item) ? list.filter(x => x !== item) : [item, ...list].slice(0, MAX_SAVED));
const update = (patch: Partial<Scores>) => change(patch);
export function toggleCollege(id: number) {
  change({colleges: toggled(store.saved.colleges, id)});
  onStar?.(`us-${id}`, store.saved.colleges.includes(id));
}
export function toggleUniversity(id: string) {
  change({universities: toggled(store.saved.universities, id)});
  onStar?.(id, store.saved.universities.includes(id));
}

// With an account My list is the same on every device. community/me.ts keeps the two in step: it hears of every star
// here, and puts the list of the account in place of the one on this device.
let onStar: ((page: string, on: boolean) => void) | null = null;
export const hearStars = (listener: typeof onStar) => void (onStar = listener);
export const savedPages = (): string[] => {
  const {colleges, universities} = readSaved();
  return [...colleges.map(id => `us-${id}`), ...universities];
};
export function setSavedPages(pages: string[]) {
  const colleges = pages.filter(page => page.startsWith('us-')).map(page => Number(page.slice(3)));
  const universities = pages.filter(page => !page.startsWith('us-'));
  const {saved} = store.loaded ? store : {saved: readSaved()};
  if (String(colleges) !== String(saved.colleges) || String(universities) !== String(saved.universities)) change({...saved, colleges, universities});
}

export function useSaved() {
  const {saved, loaded} = useSyncExternalStore(watch, () => store, () => ON_THE_SERVER);
  return {saved, loaded, update, toggleCollege, toggleUniversity};
}

// The rest of the saved profile (name, grades, activities), read once per page.
export function useProfileSummary() {
  const [summary, setSummary] = useState<ProfileSummary | null>(null);
  useEffect(() => {
    try {
      setSummary(summarizeProfile(readStoredProfile(localStorage)));
    } catch {
      // No storage, no profile.
    }
  }, []);
  return summary;
}

export type SelectOption = {value: string; label: string};

export function FilterSelect({label, value, onChange, options, anyLabel, compact = false}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  options: SelectOption[];
  anyLabel?: string;
  compact?: boolean;
}) {
  return (
    <label className={`cx-select${compact ? ' cx-select-compact' : ''}`}>
      <span>{label}</span>
      <select value={value} onChange={event => onChange(event.target.value)}>
        {anyLabel && <option value="">{anyLabel}</option>}
        {options.map(option => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function SaveButton({saved, onToggle, compact = false}: {saved: boolean; onToggle: () => void; compact?: boolean}) {
  return (
    <button
      type="button"
      className={`cx-save${saved ? ' cx-saved' : ''}${compact ? ' cx-save-compact' : ''}`}
      aria-pressed={saved}
      aria-label={saved ? 'Remove from My list' : 'Save to My list'}
      title={saved ? 'Remove from My list' : 'Save to My list'}
      onClick={event => {
        event.preventDefault();
        event.stopPropagation();
        onToggle();
      }}
    >
      <Star size={16} />
      {!compact && <span>{saved ? 'Saved' : 'Save'}</span>}
    </button>
  );
}

// Shows what is saved, so a returning student sees it is there and does not retype it.
export function ProfileNote({saved, summary}: {saved: Saved; summary: ProfileSummary | null}) {
  const parts = profileParts({
    gpa: summary?.gpa || '',
    scale: summary?.scale || '',
    sat: saved.sat,
    ielts: saved.ielts,
    activities: summary?.activities || 0,
    hasReport: Boolean(summary?.hasReport),
  });
  const listed = saved.colleges.length + saved.universities.length;
  if (!summary && !parts.length && !listed) return null;
  const who = summary?.firstName ? `${summary.firstName}’s profile` : 'Your profile';
  return (
    <p className="cx-saved-note">
      <strong>{who}, saved on this device:</strong> {parts.length ? parts.join(' · ') : 'no scores yet'}
      {listed ? ` · ${listed} saved` : ''}.{' '}
      <a className="inline-link" href="/fit?resume=1">{summary?.activities ? 'Edit profile' : 'Add grades and activities'}</a>
      {' · '}
      <a className="inline-link" href="/fit?delete=1">Delete</a>
    </p>
  );
}
