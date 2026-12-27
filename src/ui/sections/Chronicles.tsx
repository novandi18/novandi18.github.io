import { memo } from 'react';
import { CERTIFICATIONS, EDUCATION, EXPERIENCE, RECOGNITION, formatYearMonth } from '../../content/chronicle';
import { CV } from '../../content/identity';
import type { Credential } from '../../content/types';
import { Chapter } from '../Chapter';
import { SmartLink } from '../SmartLink';

function Credentials({ entries }: { entries: readonly Credential[] }) {
  return (
    <ol className="register">
      {entries.map((entry) => (
        <li key={entry.id}>
          <time className="register__year" dateTime={String(entry.year)}>
            {entry.year}
          </time>
          <span className="register__title">{entry.title}</span>
          <span className="register__issuer">{entry.issuer}</span>
        </li>
      ))}
    </ol>
  );
}

export const Chronicles = memo(function Chronicles() {
  return (
    <Chapter id="chronicles">
      <div className="timeline">
        <h3 className="vh">Professional experience, most recent first</h3>
        <ol>
          {EXPERIENCE.map((entry) => (
            <li key={entry.id} className="timeline__entry rise" data-focus={entry.id}>
              <p className="timeline__dates">
                <time dateTime={entry.start}>{formatYearMonth(entry.start)}</time>
                <span className="timeline__to"> to </span>
                {entry.end ? <time dateTime={entry.end}>{formatYearMonth(entry.end)}</time> : <span>Present</span>}
              </p>
              <div className="timeline__body">
                <h4 className="timeline__title">{entry.title}</h4>
                <p className="timeline__org">
                  {entry.organization}
                  {entry.via && <span className="timeline__via">, {entry.via}</span>}
                </p>
                <ul>
                  {entry.highlights.map((highlight) => (
                    <li key={highlight}>{highlight}</li>
                  ))}
                </ul>
              </div>
            </li>
          ))}
        </ol>
      </div>
      <div className="archive archive--education rise" data-focus="education">
        <h3 className="archive__title">Education</h3>
        <ol className="schools">
          {EDUCATION.map((school) => (
            <li key={school.id}>
              <p className="schools__years">
                <time dateTime={String(school.startYear)}>{school.startYear}</time>
                {' to '}
                <time dateTime={String(school.endYear)}>{school.endYear}</time>
              </p>
              <p className="schools__title">{school.title}</p>
              <p className="schools__org">
                {school.organization}
                {school.note && `. ${school.note}`}
              </p>
            </li>
          ))}
        </ol>
      </div>
      <div className="archive archive--certifications rise" data-focus="certifications">
        <h3 className="archive__title">Certifications</h3>
        <Credentials entries={CERTIFICATIONS} />
        <h3 className="archive__title">Recognition</h3>
        <Credentials entries={RECOGNITION} />
        <p className="archive__exit">
          <SmartLink className="text-link" href={CV.href} newTab hint="PDF">
            Read the full CV
          </SmartLink>
        </p>
      </div>
    </Chapter>
  );
});
