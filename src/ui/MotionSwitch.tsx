interface MotionSwitchProps {
  /** Where it stands: `.hero__motion` or `.threshold__motion`. */
  className: string;
  reducedMotion: boolean;
  onChange(next: boolean): void;
}

/**
 * Rendered twice, at the opening and beside the contact links. Both are the same setting, so they
 * share one name and one state on purpose; the section around each tells them apart.
 */
export function MotionSwitch({ className, reducedMotion, onChange }: MotionSwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={reducedMotion}
      className={`switch needs-script ${className}`}
      onClick={() => onChange(!reducedMotion)}
    >
      <span>Reduce motion</span>
      <span className="switch__track" aria-hidden="true">
        <span className="switch__thumb" />
      </span>
      <span className="switch__state" aria-hidden="true">
        {reducedMotion ? 'On' : 'Off'}
      </span>
    </button>
  );
}
