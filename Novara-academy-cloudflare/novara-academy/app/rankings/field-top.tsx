'use client';
import {useState} from 'react';
import {ArrowRight} from 'lucide-react';
import {initials} from '../initials';
import {FIELDS, FIELD_KEYS, showShare, type Field} from '../leiden-fields';
import {SiteIcon} from '../site-icon';
import {SoftLink} from '../soft-link';

export type TopRow = {name: string; country: string; share: number; href: string; website: string};

// The best ten of a field in the Leiden Ranking. The reader chooses the field; the bars show the share of papers.
export function FieldTop({lists}: {lists: Record<Field, TopRow[]>}) {
  const [field, setField] = useState<Field>('math');
  const {label, of} = FIELDS[field];
  return (
    <div className="ft">
      <div className="ft-tabs" role="group" aria-label="Field of study">
        {[...FIELD_KEYS.slice(1), FIELD_KEYS[0]].map(key => (
          <button type="button" key={key} aria-pressed={field === key} onClick={() => setField(key)}>
            <strong>{FIELDS[key].label}</strong>
            <span>{FIELDS[key].majors}</span>
          </button>
        ))}
      </div>
      <div className="ft-list">
        <ol key={field} aria-label={`The first ten: ${label}`}>
          {lists[field].map((row, i) => (
            <li key={row.href}>
              <b>{i + 1}</b>
              <SiteIcon website={row.website} text={initials(row.name)} />
              <span><SoftLink href={row.href}>{row.name}</SoftLink><small>{row.country}</small></span>
              <i className="hr-share" aria-hidden="true"><b style={{width: `${row.share / 0.3}%`}} /></i>
              <strong>{showShare(row.share)}</strong>
            </li>
          ))}
        </ol>
        <p>The line marks the world average, 10%.</p>
        <SoftLink className="more" href={`/universities?sort=leiden${field === 'all' ? '' : `&field=${field}`}`}>All {of.toLocaleString('en-US')} in order <ArrowRight size={18} /></SoftLink>
      </div>
    </div>
  );
}
