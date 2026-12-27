import { memo } from 'react';
import { CV, EMAIL, IDENTITY } from '../../content/identity';
import { Arrow } from '../glyphs';
import { MotionSwitch } from '../MotionSwitch';
import { SmartLink } from '../SmartLink';

export interface StageState {
  phase: 'loading' | 'ready' | 'failed';
  progress: number;
}

const HeroCopy = memo(function HeroCopy() {
  return (
    <div className="hero__copy">
      <p className="hero__roles">
        {IDENTITY.roles[0]} <span aria-hidden="true">·</span> <span className="nowrap">{IDENTITY.roles[1]}</span>
      </p>
      <h1 id="hero-name" className="hero__name">
        <span>{IDENTITY.givenName}</span> <span>{IDENTITY.familyName}</span>
      </h1>
      <p className="hero__line">
        <span className="nowrap">{IDENTITY.headline[0]}</span> <span className="nowrap">{IDENTITY.headline[1]}</span>
      </p>
      <p className="hero__positioning">{IDENTITY.positioning}</p>
      <div className="hero__actions">
        <a className="action" href="#architect">
          Enter the Incursion <Arrow to="down" />
        </a>
        <ul className="hero__links">
          <li>
            <a className="text-link" href="#artifacts">
              Selected work
            </a>
          </li>
          <li>
            <SmartLink className="text-link" href={CV.href} newTab hint="PDF">
              {CV.label}
            </SmartLink>
          </li>
          <li>
            <SmartLink className="text-link" href={EMAIL.href}>
              {EMAIL.label}
            </SmartLink>
          </li>
        </ul>
      </div>
    </div>
  );
});

/** Reports real preparation progress and an honest failure message. Never blocks anything. */
function StageStatus({ stage }: { stage: StageState }) {
  return (
    <div className="hero__status">
      {stage.phase === 'loading' && (
        <label className="needs-script">
          <span>Preparing the scene</span>
          <progress max={1} value={Number.isFinite(stage.progress) ? stage.progress : 0} />
        </label>
      )}
      <p role="status">
        {stage.phase === 'failed' && 'The 3D scene could not start in this browser. Everything else here works.'}
      </p>
    </div>
  );
}

interface IncursionProps {
  stage: StageState;
  reducedMotion: boolean;
  onReducedMotionChange(next: boolean): void;
}

export function Incursion({ stage, reducedMotion, onReducedMotionChange }: IncursionProps) {
  return (
    <section id="home" data-chapter="incursion" className="hero" aria-labelledby="hero-name">
      <div className="hero__stage">
        <HeroCopy />
        <div className="hero__foot">
          <p className="hero__cue" aria-hidden="true">
            Scroll
          </p>
          <StageStatus stage={stage} />
          <MotionSwitch className="hero__motion" reducedMotion={reducedMotion} onChange={onReducedMotionChange} />
        </div>
      </div>
    </section>
  );
}
