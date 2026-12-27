import { CV, EMAIL, PROFILES } from '../../content/identity';
import { Chapter } from '../Chapter';
import { Arrow } from '../glyphs';
import { MotionSwitch } from '../MotionSwitch';
import { SmartLink } from '../SmartLink';

const [mailbox, host] = (EMAIL.detail ?? '').split('@');

interface GatewayProps {
  reducedMotion: boolean;
  onReducedMotionChange(next: boolean): void;
}

export function Gateway({ reducedMotion, onReducedMotionChange }: GatewayProps) {
  return (
    <Chapter id="gateway" lede="Write to me about building something, or about testing it.">
      <div className="threshold">
        <SmartLink className="threshold__email" href={EMAIL.href}>
          <span className="vh">Email </span>
          {mailbox}
          <wbr />@{host}
        </SmartLink>
        <ul className="threshold__profiles">
          {PROFILES.map((profile) => (
            <li key={profile.id}>
              <SmartLink href={profile.href}>
                <span className="threshold__name">
                  {profile.label} <Arrow to="out" />
                </span>
                <span className="threshold__handle">{profile.detail}</span>
              </SmartLink>
            </li>
          ))}
          <li>
            <SmartLink href={CV.href} newTab>
              <span className="threshold__name">
                {CV.label} <Arrow to="out" />
              </span>
              <span className="threshold__handle">PDF</span>
            </SmartLink>
          </li>
        </ul>
        <MotionSwitch
          className="threshold__motion"
          reducedMotion={reducedMotion}
          onChange={onReducedMotionChange}
        />
      </div>
    </Chapter>
  );
}
