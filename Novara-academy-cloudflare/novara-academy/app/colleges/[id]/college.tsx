'use client';
import {useEffect, useState, type ReactNode} from 'react';
import {ArrowLeft, ExternalLink, Info, Target} from 'lucide-react';
import {BRAND} from '../../brand';
import manifest from '../../cds-data/manifest.json';
import type {Season} from '../../season';
import {CollegeSeason} from '../../season-dates';
import {SaveButton, useSaved} from '../../site-chrome';
import {initials} from '../../initials';
import {SiteFooter} from '../../site-footer';
import {SiteHeader} from '../../site-header';
import {SiteIcon} from '../../site-icon';
import {loadJson} from '../../load-json';
import {CollegeCds} from '../../cds-view';
import {AskAbout, OwnWords, useCorner} from '../../community/corner';
import {CollegeRanks} from '../../how-it-ranks';
import {ArtsBadge, LeidenCredit, QsBadge, QsCredit} from '../../qs-credit';
import {
  DATA_VERSION, IVY_LEAGUE_IDS, OWNERSHIP_LABEL, TEST_POLICY_LABEL, chanceFor, formatCount, formatMoney, formatPercent, formatRate, formatSatRange, formatShare,
  parseSat, type CollegeDetail,
} from '../../colleges-lib';

function Metric({label, value, note}: {label: string; value: string; note?: ReactNode}) {
  return (
    <div className="cx-metric">
      <span>{label}</span>
      <strong>{value}</strong>
      {note && <small>{note}</small>}
    </div>
  );
}

function satSections(college: CollegeDetail): string | undefined {
  const {reading25, reading75, math25, math75} = college.sat;
  if (reading25 == null || reading75 == null || math25 == null || math75 == null) return undefined;
  return `Reading & writing ${reading25}–${reading75} · Math ${math25}–${math75}`;
}

export function CollegePage({id, season, today}: {id: number | null; season: Season | null; today: string}) {
  const [college, setCollege] = useState<CollegeDetail | null>(null);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const {saved, update: updateSaved, toggleCollege} = useSaved();
  const satText = saved.sat;
  const sat = parseSat(satText);

  useEffect(() => {
    if (!id) {
      setError('We could not find that college.');
      return;
    }
    const controller = new AbortController();
    setError('');
    loadJson<{college?: CollegeDetail}>(`/api/colleges?id=${id}&v=${DATA_VERSION}`, controller.signal, 'College data is temporarily unavailable.')
      .then(body => {
        if (!body.college) throw new Error('College data is temporarily unavailable.');
        return body.college;
      })
      .then(result => {
        setCollege(result);
        document.title = `${result.name} · ${BRAND.name}`;
      })
      .catch(err => {
        if (!controller.signal.aborted) setError(err instanceof Error ? err.message : 'College data is temporarily unavailable.');
      });
    return () => controller.abort();
  }, [id, attempt]);

  const corner = useCorner(id);
  const chance = college ? chanceFor(sat, college) : null;
  const ownership = college?.ownership != null ? OWNERSHIP_LABEL[college.ownership] : undefined;
  const place = college ? [college.city, college.state].filter(Boolean).join(', ') : '';
  const inCds = manifest.answerParts.some(ids => ids.includes(id ?? 0));
  const tuition = college ? college.tuitionOutOfState ?? college.tuitionInState : null;

  return (
    <div className="app-shell">
      <SiteHeader active="colleges" />
      <main className="cx-layout cx-detail">
        <a className="quiet cx-back" href="/colleges"><ArrowLeft size={16} /> All colleges</a>

        {error ? (
          <div className="form-error" role="alert">{error} <button type="button" className="inline-link" onClick={() => setAttempt(n => n + 1)}>Try again</button></div>
        ) : !college ? (
          <div aria-busy="true">
            <div className="cx-skeleton cx-skel-title" />
            <div className="cx-metrics">{Array.from({length: 6}, (_, i) => <div className="cx-metric cx-skeleton cx-skel-metric" key={i} />)}</div>
          </div>
        ) : (
          <>
            <section className="cx-detail-head">
              <div className="cx-name">
                <SiteIcon website={college.website} text={initials(college.name)} />
                <h1>{college.name}</h1>
              </div>
              <p className="cx-where">{place}{ownership ? `. ${ownership}` : ''}{IVY_LEAGUE_IDS.includes(college.id) ? '. Ivy League' : ''} {(college.qs || college.arts?.place) && <a className="qs-link" href="#ranks"><ArtsBadge place={college.arts?.place} /> <QsBadge rank={college.qs} /></a>}</p>
              <div className="cx-links">
                <SaveButton saved={saved.colleges.includes(college.id)} onToggle={() => toggleCollege(college.id)} />
                {college.website && <a className="secondary" href={college.website} target="_blank" rel="noopener noreferrer">Official website <ExternalLink size={16} /></a>}
                {college.priceCalculator && <a className="secondary" href={college.priceCalculator} target="_blank" rel="noopener noreferrer">Net price calculator <ExternalLink size={16} /></a>}
              </div>
            </section>

            <OwnWords corner={corner} name={college.name} />

            {season && <CollegeSeason college={college.name} id={college.id} season={season} today={today} />}

            <section className="cx-detail-grid">
              <div className="cx-metrics">
                <Metric label="Acceptance rate" value={formatRate(college.admitRate)} note="Share of applicants admitted" />
                <Metric label="SAT middle 50%" value={formatSatRange(college.sat)} note={satSections(college)} />
                <Metric label="ACT middle 50%" value={college.act25 != null && college.act75 != null ? `${college.act25}–${college.act75}` : 'Not reported'} />
                <Metric label="Test scores" value={college.testPolicy != null ? TEST_POLICY_LABEL[college.testPolicy] ?? 'Not reported' : 'Not reported'} note="SAT/ACT policy for admission" />
                <Metric label="Undergraduates" value={formatCount(college.size)} />
                <Metric label="International students" value={formatShare(college.intlShare)} note="Share of undergraduates" />
                <Metric label="Cost of attendance" value={formatMoney(college.costOfAttendance)} note="Average for American students, before aid" />
                <Metric label="Tuition" value={formatMoney(tuition)} note={college.ownership === 1 ? <>For Americans from another state. {inCds && <a className="inline-link" href="#cds">Your price</a>}</> : 'Per year'} />
                <Metric label="Graduation rate" value={formatPercent(college.gradRate)} note="Within six years" />
                <Metric label="Median earnings" value={formatMoney(college.earnings)} note="10 years after starting" />
              </div>

              <aside className="cx-chance-box" aria-labelledby="chance-title">
                <span className="profile-icon"><Target size={22} /></span>
                <h2 id="chance-title">Where do you stand?</h2>
                <label className="cx-sat">
                  <span>Your SAT</span>
                  <input inputMode="numeric" value={satText} onChange={event => updateSaved({sat: event.target.value.replace(/\D/g, '').slice(0, 4)})} placeholder="e.g. 1450" />
                </label>
                <small className="cx-fine">Saved on this device with your profile and used on every college page. <a className="inline-link" href="/fit?resume=1">Edit profile</a></small>
                {chance ? (
                  <div className="cx-chance-result">
                    <span className={`cx-chance ${chance.tone}`}>{chance.label}</span>
                    <p>{chance.reason}</p>
                  </div>
                ) : (
                  <p className="helper">{satText && !sat ? 'Enter a total SAT score between 400 and 1600.' : 'Enter your total SAT to compare it with this college’s middle 50%.'}</p>
                )}
                <p className="cx-fine">A rough guide that uses only your SAT and the admission rate. Essays, activities and whether you need financial aid matter too. International applicants who need aid often face lower odds than the overall rate.</p>
              </aside>
            </section>

            <CollegeRanks id={college.id} name={college.name} qs={college.qs ?? null} arts={college.arts} fields={college.fields ?? null} />

            <CollegeCds id={college.id} name={college.name} />

            <AskAbout corner={corner} page={college.id} name={college.name} reddit />

            <div className="prototype-note cx-source">
              <Info size={18} />
              <p>Data at the top of this page: <strong>U.S. Department of Education College Scorecard</strong>, latest figures available. The SAT middle 50% adds the two section ranges. Median earnings cover students who received US federal aid. The Common Data Set part comes from the college itself and is often a year or two newer, so the numbers can differ. The ranks in the US compare four-year colleges with at least 300 undergraduates. <QsCredit /> <LeidenCredit /></p>
            </div>
          </>
        )}
      </main>
      <SiteFooter />
    </div>
  );
}
