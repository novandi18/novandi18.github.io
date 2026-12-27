import { useCallback, useEffect, useState } from 'react';

const KEY = 'incursion:motion';
const QUERY = '(prefers-reduced-motion: reduce)';

function stored(): 'full' | 'reduced' | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'full' || value === 'reduced' ? value : null;
  } catch {
    return null; // Storage can be blocked; the system preference still applies.
  }
}

/** System preference, overridable by an explicit choice that is remembered on this device. */
export function useReducedMotion(): [boolean, (next: boolean) => void] {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    const media = window.matchMedia(QUERY);
    const sync = (): void => {
      const choice = stored();
      setReduced(choice ? choice === 'reduced' : media.matches);
    };
    sync();
    media.addEventListener('change', sync);
    return () => media.removeEventListener('change', sync);
  }, []);

  const choose = useCallback((next: boolean) => {
    setReduced(next);
    try {
      window.localStorage.setItem(KEY, next ? 'reduced' : 'full');
    } catch {
      // The choice still applies for this visit.
    }
  }, []);

  return [reduced, choose];
}
