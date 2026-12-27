import { CREDITS } from '../content/credits';
import { IDENTITY } from '../content/identity';
import { SmartLink } from './SmartLink';

export function Colophon() {
  return (
    <footer className="colophon">
      <p>
        © {IDENTITY.copyrightYear} {IDENTITY.name}
      </p>
      <div className="colophon__credits">
        <h2 className="colophon__title">Credits</h2>
        <ul>
          {CREDITS.map((credit) => (
            <li key={credit.id}>
              <SmartLink href={credit.link.href}>{credit.name}</SmartLink> <span>({credit.license})</span>
            </li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
