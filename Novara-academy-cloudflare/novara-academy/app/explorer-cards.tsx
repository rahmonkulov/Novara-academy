'use client';
import {ArrowRight} from 'lucide-react';
import {ADMISSIONS} from './admissions-data';
import {IVY_LEAGUE_IDS, OWNERSHIP_LABEL, chanceFor, formatCount, formatMoney, formatPercent, formatRate, formatSatRange, formatShare, type College} from './colleges-lib';
import {initials, signOf} from './initials';
import {LEIDEN, showShare} from './leiden-fields';
import {QsBadge} from './qs-credit';
import {SaveButton} from './site-chrome';
import {SiteIcon} from './site-icon';
import {ordinal} from './us-standing';
import {formatCompact, type WorldUniversity} from './world-lib';

// The cards of the University Explorer: US colleges show admissions data, universities elsewhere show research.

// `inArts`: the card stands in the list of liberal arts colleges, where its place comes first.
export function CollegeCard({college, sat, saved, inArts = false, onToggle}: {college: College; sat: number | null; saved: boolean; inArts?: boolean; onToggle: () => void}) {
  const chance = chanceFor(sat, college);
  const place = [college.city, college.state].filter(Boolean).join(', ');
  const ownership = college.ownership != null ? OWNERSHIP_LABEL[college.ownership] : undefined;
  return (
    <a className="cx-card" href={`/colleges/${college.id}`}>
      <div className="cx-card-top">
        <SiteIcon website={college.website} text={initials(college.name)} />
        <span className="cx-card-actions">
          {inArts && college.arts?.place ? <span className="wx-rank" title="Place among liberal arts colleges, our own count">#{college.arts.place}</span> : <QsBadge rank={college.qs} />}
          {chance && <span className={`cx-chance ${chance.tone}`} title={chance.reason}>{chance.label}</span>}
          <SaveButton saved={saved} onToggle={onToggle} compact />
        </span>
      </div>
      <h3>{college.name}</h3>
      <p className="card-location">{place}{ownership ? ` · ${ownership}` : ''}</p>
      <dl className="cx-stats">
        <div><dt>Acceptance</dt><dd>{formatRate(college.admitRate)}</dd></div>
        <div><dt>SAT middle 50%</dt><dd>{formatSatRange(college.sat)}</dd></div>
        {inArts ? (
          <>
            <div><dt>Graduate</dt><dd>{formatPercent(college.arts?.graduate ?? null)}</dd></div>
            <div><dt>Pay after 10 years</dt><dd>{formatMoney(college.arts?.earn ?? null)}</dd></div>
          </>
        ) : (
          <>
            <div><dt>Undergrads</dt><dd>{formatCount(college.size)}</dd></div>
            <div><dt>International</dt><dd>{formatShare(college.intlShare)}</dd></div>
          </>
        )}
      </dl>
      {IVY_LEAGUE_IDS.includes(college.id) && <span className="wx-badge ivy-badge">Ivy League</span>}
      {college.arts && !inArts && <span className="wx-badge ivy-badge">Liberal arts college{college.arts.place ? `, ${ordinal(college.arts.place)} of ${college.arts.of}` : ''}</span>}
      <span className="cx-card-link">View data <ArrowRight size={15} /></span>
    </a>
  );
}

export function UniversityCard({university, rank = null, byLeiden = false, saved, onToggle}: {university: WorldUniversity; rank?: number | null; byLeiden?: boolean; saved: boolean; onToggle: () => void}) {
  const place = [...new Set([university.city, university.country].filter(Boolean))].join(', ');
  return (
    <a className="cx-card" href={`/universities/${university.id}`}>
      <div className="cx-card-top">
        <SiteIcon website={university.website} text={signOf(university)} />
        <span className="cx-card-actions">
          <QsBadge rank={university.qs} />
          {rank != null && <span className="wx-rank" title="Position in this list by research citations">#{rank.toLocaleString('en-US')}</span>}
          {byLeiden && university.leiden?.place && <span className="wx-rank" title={`Place in the ${LEIDEN.short}`}>#{university.leiden.place.toLocaleString('en-US')}</span>}
          <SaveButton saved={saved} onToggle={onToggle} compact />
        </span>
      </div>
      <h3>{university.name}</h3>
      <p className="card-location">{place || 'Location not listed'}</p>
      <dl className="cx-stats">
        {byLeiden
          ? <div><dt>Top 10% papers</dt><dd>{university.leiden ? showShare(university.leiden.share) : '—'}</dd></div>
          : <div><dt>Citations</dt><dd>{formatCompact(university.citations)}</dd></div>}
        <div><dt>Research papers</dt><dd>{formatCompact(university.works)}</dd></div>
      </dl>
      {ADMISSIONS[university.id] && <span className="wx-badge">Admissions and scholarships</span>}
      <span className="cx-card-link">View university <ArrowRight size={15} /></span>
    </a>
  );
}
