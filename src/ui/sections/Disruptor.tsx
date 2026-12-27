import { memo } from 'react';
import { EMAIL } from '../../content/identity';
import { CONFIDENTIALITY, ENGAGEMENT, OFFENSE_INDEX } from '../../content/offense';
import { Chapter } from '../Chapter';
import { SmartLink } from '../SmartLink';

export const Disruptor = memo(function Disruptor() {
  return (
    <Chapter
      id="disruptor"
      lede="Disruption, by permission. I test client systems under authorization, prove which weaknesses matter, and write down how to close them."
    >
      <div className="descent">
        <h3 className="vh">How an engagement runs</h3>
        <ol className="descent__steps">
          {ENGAGEMENT.map((step) => (
            <li key={step.id} className="rise">
              <h4 className="descent__title">{step.title}</h4>
              <p>{step.text}</p>
            </li>
          ))}
        </ol>
      </div>
      <div className="arsenal rise">
        {OFFENSE_INDEX.map((group) => (
          <section key={group.id} className={`arsenal__group arsenal__group--${group.id}`}>
            <h3 className="arsenal__title">{group.title}</h3>
            <ul>
              {group.items.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </section>
        ))}
      </div>
      <div className="discretion rise">
        <p className="discretion__statement">{CONFIDENTIALITY.statement}</p>
        <p className="discretion__detail">{CONFIDENTIALITY.detail}</p>
        <ul className="link-row">
          <li>
            <a className="text-link" href="#artifact-apex">
              Related work: Apex
            </a>
          </li>
          <li>
            <SmartLink className="text-link" href={EMAIL.href}>
              Discuss an engagement
            </SmartLink>
          </li>
        </ul>
      </div>
    </Chapter>
  );
});
