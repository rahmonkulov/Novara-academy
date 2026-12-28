'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, ExternalLink, Trophy} from 'lucide-react';
import {DATA_VERSION, formatMoney, formatRate} from './colleges-lib';
import {loadJson} from './load-json';
import {ELSEWHERE, QS, showQs} from './qs-credit';
import {SoftLink} from './soft-link';
import {MEASURES, MEASURE_KEYS, differs, ordinal, type Measure, type Standing} from './us-standing';

const SAYS: Record<Measure, (value: number) => string> = {
  admit: value => `${formatRate(value)} of applicants get in`,
  graduate: value => `${Math.round(value * 100)}% finish within six years`,
  earn: value => `Half of them earn more than ${formatMoney(value)} a year`,
};

function Elsewhere({world = false}: {world?: boolean}) {
  const links = world ? ELSEWHERE.slice(1) : ELSEWHERE;
  return (
    <p className="hr-more">
      Not here, because their owners do not allow it: {links.map((link, i) => <span key={link.name}>{i > 0 && (i === links.length - 1 ? ' and ' : ', ')}<a className="inline-link" href={link.href} target="_blank" rel="noopener noreferrer">{link.name} <ExternalLink size={12} /></a></span>)}.{' '}
      <SoftLink className="inline-link" href="/rankings">What each ranking measures <ArrowRight size={13} /></SoftLink>
    </p>
  );
}

// A US college: its rank in the world next to its ranks in the US.
export function CollegeRanks({id, name, qs}: {id: number; name: string; qs: string | null}) {
  const [standing, setStanding] = useState<Standing | null | undefined>(undefined);
  useEffect(() => {
    const controller = new AbortController();
    loadJson<{colleges?: Standing[]}>(`/api/colleges?standing=${id}&v=${DATA_VERSION}`, controller.signal, '')
      .then(body => setStanding(body.colleges?.[0] ?? null))
      .catch(() => {
        if (!controller.signal.aborted) setStanding(null);
      });
    return () => controller.abort();
  }, [id]);
  const places = standing ? MEASURE_KEYS.flatMap(key => (standing[key] ? [{key, ...standing[key]}] : [])) : [];
  return (
    <section className="hr" id="ranks" aria-labelledby="ranks-title">
      <h2 id="ranks-title">How it ranks</h2>
      <div className="hr-grid">
        <div className="hr-world">
          <h3>In the world</h3>
          <strong className={qs ? undefined : 'hr-none'}>{qs ? showQs(qs) : 'Not ranked'}</strong>
          <p>{qs ? <>in the <a className="inline-link" href={QS.url} target="_blank" rel="noopener noreferrer">{QS.name}</a>{qs.startsWith('=') && ', shared with others'}</> : <>by QS. Its list has {QS.ranked.toLocaleString('en-US')} universities that do a lot of research. Small teaching colleges are usually missing, even the best ones.</>}</p>
        </div>
        {standing !== null && (
          <div className="hr-us" aria-busy={standing === undefined}>
            <h3>In the United States</h3>
            {standing ? (
              <ul>
                {places.map(({key, place, of, value}) => (
                  <li key={key}>
                    <span>{MEASURES[key].label}</span>
                    <strong>{ordinal(place)}</strong>
                    <i aria-hidden="true"><b style={{width: `${Math.max(1, 100 * (1 - (place - 1) / of))}%`}} /></i>
                    <small>of {of.toLocaleString('en-US')} colleges. {SAYS[key](value)}</small>
                  </li>
                ))}
              </ul>
            ) : <div className="cx-skeleton hr-wait" />}
          </div>
        )}
      </div>
      {standing && differs(qs, standing.admit) && (
        <p className="hr-why"><strong>Why so far apart?</strong> Half of a QS score is about research: what professors around the world think, and how often it is cited. How hard it is to get in and how many students graduate do not count there. In the official US numbers about students, {name} is near the top.</p>
      )}
      <Elsewhere />
    </section>
  );
}

// A university outside the US: one line under its name, with what the university itself says about other rankings.
export function UniversityRanks({qs, stated}: {qs: string | null; stated: {name: string; rank: string; url: string}[]}) {
  const others = stated.filter(item => !/^QS World University Rankings\b/i.test(item.name));
  return (
    <section className="wx-rankings" aria-label="Rankings">
      <Trophy size={16} />
      <a className={qs ? 'wx-ranking' : 'wx-ranking wx-unranked'} href={QS.url} target="_blank" rel="noopener noreferrer">
        {qs ? <><strong>{showQs(qs)}</strong> {QS.name}</> : `Not in the ${QS.name}`}
      </a>
      {others.map(item => <a className="wx-ranking" key={item.name} href={item.url} target="_blank" rel="noopener noreferrer"><strong>{item.rank}</strong> {item.name}</a>)}
      {others.length > 0 && <span className="wx-ranking-note">The last {others.length === 1 ? 'one' : others.length}: as the university states it</span>}
      <Elsewhere world />
    </section>
  );
}
