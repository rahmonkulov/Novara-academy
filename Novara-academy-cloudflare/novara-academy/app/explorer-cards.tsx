'use client';
import {ArrowRight} from 'lucide-react';
import {ADMISSIONS} from './admissions-data';
import {IVY_LEAGUE_IDS, OWNERSHIP_LABEL, chanceFor, formatCount, formatRate, formatSatRange, formatShare, type College} from './colleges-lib';
import {QS, showQs} from './qs-credit';
import {SaveButton} from './site-chrome';
import {formatCompact, type WorldUniversity} from './world-lib';

// The cards of the University Explorer: US colleges show admissions data, universities elsewhere show research.

function initials(name: string): string {
  const words = name.replace(/^The\s+/i, '').split(/[\s-]+/).filter(word => /^[A-Z]/.test(word));
  return words.slice(0, 3).map(word => word[0]).join('') || name.slice(0, 2).toUpperCase();
}

function QsBadge({rank}: {rank?: string | null}) {
  return rank ? <span className="qs-badge" title={QS.name}><span aria-hidden="true">QS</span><span className="sr-only">{QS.name}:</span> {showQs(rank)}</span> : null;
}

export function CollegeCard({college, sat, saved, onToggle}: {college: College; sat: number | null; saved: boolean; onToggle: () => void}) {
  const chance = chanceFor(sat, college);
  const place = [college.city, college.state].filter(Boolean).join(', ');
  const ownership = college.ownership != null ? OWNERSHIP_LABEL[college.ownership] : undefined;
  return (
    <a className="cx-card" href={`/colleges/${college.id}`}>
      <div className="cx-card-top">
        <span className="school-icon" aria-hidden="true">{initials(college.name)}</span>
        <span className="cx-card-actions">
          <QsBadge rank={college.qs} />
          {chance && <span className={`cx-chance ${chance.tone}`} title={chance.reason}>{chance.label}</span>}
          <SaveButton saved={saved} onToggle={onToggle} compact />
        </span>
      </div>
      <h3>{college.name}</h3>
      <p className="card-location">{place}{ownership ? ` · ${ownership}` : ''}</p>
      <dl className="cx-stats">
        <div><dt>Acceptance</dt><dd>{formatRate(college.admitRate)}</dd></div>
        <div><dt>SAT middle 50%</dt><dd>{formatSatRange(college.sat)}</dd></div>
        <div><dt>Undergrads</dt><dd>{formatCount(college.size)}</dd></div>
        <div><dt>International</dt><dd>{formatShare(college.intlShare)}</dd></div>
      </dl>
      {IVY_LEAGUE_IDS.includes(college.id) && <span className="wx-badge ivy-badge">Ivy League</span>}
      <span className="cx-card-link">View data <ArrowRight size={15} /></span>
    </a>
  );
}

export function UniversityCard({university, rank = null, saved, onToggle}: {university: WorldUniversity; rank?: number | null; saved: boolean; onToggle: () => void}) {
  const place = [...new Set([university.city, university.country].filter(Boolean))].join(', ');
  return (
    <a className="cx-card" href={`/universities/${university.id}`}>
      <div className="cx-card-top">
        <span className="school-icon" aria-hidden="true">{university.acronym && university.acronym.length <= 6 ? university.acronym : initials(university.name)}</span>
        <span className="cx-card-actions">
          <QsBadge rank={university.qs} />
          {rank != null && <span className="wx-rank" title="Position in this list by research citations">#{rank.toLocaleString('en-US')}</span>}
          <SaveButton saved={saved} onToggle={onToggle} compact />
        </span>
      </div>
      <h3>{university.name}</h3>
      <p className="card-location">{place || 'Location not listed'}</p>
      <dl className="cx-stats">
        <div><dt>Citations</dt><dd>{formatCompact(university.citations)}</dd></div>
        <div><dt>Research papers</dt><dd>{formatCompact(university.works)}</dd></div>
      </dl>
      {ADMISSIONS[university.id] && <span className="wx-badge">Admissions and scholarships</span>}
      <span className="cx-card-link">View university <ArrowRight size={15} /></span>
    </a>
  );
}
