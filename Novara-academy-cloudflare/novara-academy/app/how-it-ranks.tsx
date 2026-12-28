'use client';
import {useEffect, useState} from 'react';
import {ArrowRight, ExternalLink} from 'lucide-react';
import {DATA_VERSION, formatMoney, formatRate, type College} from './colleges-lib';
import {FIELDS, FIELD_KEYS, LEIDEN, showShare, type LeidenRanks} from './leiden-fields';
import {loadJson} from './load-json';
import {ELSEWHERE, QS, findIn, showQs} from './qs-credit';
import {SoftLink} from './soft-link';
import {MEASURES, MEASURE_KEYS, differs, ordinal, type Measure, type Standing} from './us-standing';

const SAYS: Record<Measure, (value: number) => string> = {
  admit: value => `${formatRate(value)} of applicants get in`,
  graduate: value => `${Math.round(value * 100)}% finish within six years`,
  earn: value => `Half of them earn more than ${formatMoney(value)} a year`,
};

function Elsewhere({name, sites}: {name: string; sites: readonly (keyof typeof ELSEWHERE)[]}) {
  return (
    <p className="hr-more">
      Find it in {sites.map((key, i) => <span key={key}>{i > 0 && (i === sites.length - 1 ? ' and ' : ', ')}<a className="inline-link" href={findIn(name, ELSEWHERE[key].site)} target="_blank" rel="noopener noreferrer">{ELSEWHERE[key].name} <ExternalLink size={12} /></a></span>)}.
      {' '}Their owners do not let other sites show their ranks, so each link is a search for {name} on their site.{' '}
      <SoftLink className="inline-link" href="/rankings">What each ranking measures <ArrowRight size={13} /></SoftLink>
    </p>
  );
}

// The big number on the night: QS, the ranking that most people ask for first.
function QsPlace({qs}: {qs: string | null}) {
  return (
    <div className="hr-number hr-world">
      <h3>In the world</h3>
      <strong className={qs ? undefined : 'hr-none'}>{qs ? showQs(qs) : 'Not ranked'}</strong>
      <p>{qs ? <>in the <a className="inline-link" href={QS.url} target="_blank" rel="noopener noreferrer">{QS.name}</a>{qs.startsWith('=') && ', shared with others'}</> : <>by QS. Its list has {QS.ranked.toLocaleString('en-US')} universities that do a lot of research, out of more than 30,000 in the world.</>}</p>
    </div>
  );
}

// World rankings look at research and have almost no liberal arts colleges, so here the big number is the place among
// their own kind.
function ArtsPlace({arts, qs}: {arts: NonNullable<College['arts']>; qs: string | null}) {
  return (
    <div className="hr-number hr-world">
      <h3>Among liberal arts colleges</h3>
      <strong className={arts.place ? undefined : 'hr-none'}>{arts.place ? ordinal(arts.place) : 'No place'}</strong>
      <p>
        {arts.place ? `of ${arts.of}, by admission, graduation and pay together. ` : 'because it does not publish all three numbers that the list needs. '}
        {qs ? `QS, which looks at research, has it at ${showQs(qs)} in the world. ` : 'World rankings look at research, so they leave out almost all of these small teaching colleges. '}
        <SoftLink className="inline-link" href="/colleges?list=arts">See the list</SoftLink>
      </p>
    </div>
  );
}

// How much the world uses its research: the Leiden Ranking, all fields together.
function LeidenPlace({place, share}: {place: number | null; share: number}) {
  const {of, least} = FIELDS.all;
  return (
    <div className="hr-number">
      <h3>By how often its research is used</h3>
      <strong className={place ? undefined : 'hr-none'}>{place ? ordinal(place) : showShare(share)}</strong>
      <p>
        {place ? <>of {of.toLocaleString('en-US')} in the <LeidenLink />. {showShare(share)} of its papers</> : <>of its papers in the <LeidenLink /></>} are among the 10% most cited in the world. The average is 10%.
        {!place && ` A place needs ${least.toLocaleString('en-US')} papers in four years.`}
      </p>
    </div>
  );
}
const LeidenLink = () => <a className="inline-link" href={LEIDEN.url} target="_blank" rel="noopener noreferrer">{LEIDEN.short}</a>;

// The same field by field, the best place first.
function FieldPlaces({fields, whole = false}: {fields: LeidenRanks; whole?: boolean}) {
  const rows = FIELD_KEYS.flatMap(field => (fields[field] && (whole || field !== 'all') ? [{field, ...fields[field], ...FIELDS[field]}] : []))
    .sort((a, b) => Number(b.field === 'all') - Number(a.field === 'all') || (a.place ?? Infinity) / a.of - (b.place ?? Infinity) / b.of || b.share - a.share);
  if (!rows.length) return null;
  return (
    <div className="hr-list hr-wide">
      <h3>Its research, field by field</h3>
      <p>How many of its papers are among the 10% most cited in the world{whole && <>, in the <LeidenLink /></>}. The line marks the world average.</p>
      <ul>
        {rows.map(({field, label, place, of, least, share}) => (
          <li key={field}>
            <span>{label}</span>
            <strong className={place ? undefined : 'hr-few'}>{place ? ordinal(place) : 'no place'}</strong>
            <i className="hr-share" aria-hidden="true"><b style={{width: `${Math.min(100, share / 0.3)}%`}} /></i>
            <small>{showShare(share)} of its papers. {place ? `Place among ${of.toLocaleString('en-US')} universities` : `A place needs ${least.toLocaleString('en-US')} papers in four years`}</small>
          </li>
        ))}
      </ul>
    </div>
  );
}

// A US college: its rank in the world next to its ranks in the US.
export function CollegeRanks({id, name, qs, arts, fields}: {id: number; name: string; qs: string | null; arts: College['arts']; fields: LeidenRanks | null}) {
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
        {arts ? <ArtsPlace arts={arts} qs={qs} /> : <QsPlace qs={qs} />}
        {standing !== null && (
          <div className="hr-list" aria-busy={standing === undefined}>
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
        {fields && <FieldPlaces fields={fields} whole />}
      </div>
      {standing && !arts && differs(qs, standing.admit) && (
        <p className="hr-why"><strong>Why so far apart?</strong> Half of a QS score is about research: what professors around the world think, and how often it is cited. How hard it is to get in and how many students graduate do not count there. In the official US numbers about students, {name} is near the top.</p>
      )}
      <Elsewhere name={name} sites={arts ? ['usNews', 'monthly'] : ['usNews', 'the', 'shanghai']} />
    </section>
  );
}

// A university anywhere: QS, its fields, and what the university itself says about other rankings.
export function UniversityRanks({name, qs, fields, stated}: {name: string; qs: string | null; fields: LeidenRanks | null; stated: {name: string; rank: string; url: string}[]}) {
  const others = stated.filter(item => !/^QS World University Rankings\b/i.test(item.name));
  return (
    <section className="hr" id="ranks" aria-labelledby="ranks-title">
      <h2 id="ranks-title">How it ranks</h2>
      {qs || fields ? (
        <div className="hr-grid hr-two">
          <QsPlace qs={qs} />
          {fields?.all ? <LeidenPlace {...fields.all} /> : (
            <div className="hr-number">
              <h3>By how often its research is used</h3>
              <strong className="hr-none">Not ranked</strong>
              <p>The <LeidenLink /> compares the {LEIDEN.universities.toLocaleString('en-US')} universities that published at least 1,500 papers in four years. This one is not among them, which is normal for a teaching university.</p>
            </div>
          )}
          {fields && <FieldPlaces fields={fields} />}
        </div>
      ) : (
        <p className="hr-why">QS ranks {QS.ranked.toLocaleString('en-US')} universities and Leiden {LEIDEN.universities.toLocaleString('en-US')}, out of more than 30,000 in the world. {name} is in neither list, like most universities that mainly teach. Its place by research citations is above.</p>
      )}
      {others.length > 0 && (
        <p className="hr-stated">
          The university also says: {others.map(item => <a className="wx-ranking" key={item.name} href={item.url} target="_blank" rel="noopener noreferrer"><strong>{item.rank}</strong> {item.name}</a>)}
        </p>
      )}
      <Elsewhere name={name} sites={['the', 'shanghai', 'usNewsWorld']} />
    </section>
  );
}
