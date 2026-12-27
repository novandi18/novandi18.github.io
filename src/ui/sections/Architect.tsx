import { memo } from 'react';
import { CAPABILITIES } from '../../content/capabilities';
import { SIGNS } from '../../content/signs';
import { Chapter } from '../Chapter';
import { Sign } from '../glyphs';

export const Architect = memo(function Architect() {
  return (
    <Chapter
      id="architect"
      lede="Creation. Digital products for the web, for Android and for the enterprise, built from the interface down to the services and data beneath it."
    >
      <div className="ledger">
        {CAPABILITIES.map((capability) => (
          <article key={capability.id} className="ledger__entry rise" data-focus={capability.id}>
            <div className="ledger__name">
              <h3 className="ledger__title">{capability.title}</h3>
              <Sign className="ledger__sign" strokes={SIGNS[capability.id] ?? []} />
            </div>
            <div className="ledger__body">
              <p className="ledger__summary">{capability.summary}</p>
              <dl className="ledger__rows">
                {capability.rows.map((row) => (
                  <div key={row.label}>
                    <dt>{row.label}</dt>
                    <dd>{row.items.join(', ')}</dd>
                  </div>
                ))}
              </dl>
            </div>
          </article>
        ))}
        <p className="ledger__exit">
          <a className="text-link" href="#artifacts">
            See the work
          </a>
        </p>
      </div>
    </Chapter>
  );
});
