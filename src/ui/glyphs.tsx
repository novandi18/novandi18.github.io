import { strokePath, type Stroke } from '../utils/strokes';

/** Original line glyphs. Decorative only: the adjacent text always carries the meaning. */

/** A sign of the project's own notation, the same one the scene engraves. */
export function Sign({ strokes, className }: { strokes: readonly Stroke[]; className?: string }) {
  return (
    <svg className={className} viewBox="-1 -1 2 2" width="44" height="44" aria-hidden="true" focusable="false">
      {strokes.map((stroke, i) =>
        stroke.kind === 'lozenge' ? (
          <path key={i} d={strokePath(stroke)} fill="currentColor" />
        ) : (
          <path key={i} d={strokePath(stroke)} fill="none" stroke="currentColor" strokeWidth={0.13 * stroke.weight} strokeLinecap="round" />
        ),
      )}
    </svg>
  );
}

/** Two limbs facing each other across a seam: the site mark. */
export function Mark({ className }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 32 32" width="32" height="32" aria-hidden="true" focusable="false">
      <path className="mark__left" d="M4 3.5A19.4 19.4 0 0 1 4 28.5" />
      <path className="mark__right" d="M28 3.5A19.4 19.4 0 0 0 28 28.5" />
      <path className="mark__seam" d="M16 2.5Q17.5 16 16 29.5Q14.5 16 16 2.5Z" />
    </svg>
  );
}

type ArrowDirection = 'down' | 'left' | 'right' | 'out';

const ARROWS: Record<ArrowDirection, string> = {
  down: 'M8 1.5V14M3 9.2L8 14.2L13 9.2',
  left: 'M14.5 8H2M6.8 3L1.8 8L6.8 13',
  right: 'M1.5 8H14M9.2 3L14.2 8L9.2 13',
  out: 'M3.5 12.5L12.3 3.7M5.2 3.5H12.5V10.8',
};

export function Arrow({ to }: { to: ArrowDirection }) {
  return (
    <svg className="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d={ARROWS[to]} />
    </svg>
  );
}

export function Cross() {
  return (
    <svg className="arrow" viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <path d="M2.5 2.5L13.5 13.5M13.5 2.5L2.5 13.5" />
    </svg>
  );
}
