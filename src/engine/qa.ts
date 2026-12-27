import type { ChapterId } from './contracts';

/**
 * Deterministic capture mode: `?visualTest=1&t=12`. Freezes ambient time, smoothing, pointer and
 * grain so the same URL always renders the same frame. `?probe=1` leaves everything running and only
 * exposes the same readings, for tests of live motion. Normal visits enable neither.
 */
export interface VisualTest {
  enabled: boolean;
  probe: boolean;
  time: number;
}

export interface QaApi {
  ready: boolean;
  /** Scrolls the real page, so DOM and canvas are captured together. `time` moves the frozen clock. */
  seek(chapter: ChapterId, localProgress: number, time?: number): void;
  stats(): Record<string, number>;
}

declare global {
  interface Window {
    __INCURSION__?: QaApi;
  }
}

export function readVisualTest(search: string): VisualTest {
  const query = new URLSearchParams(search);
  const time = Number.parseFloat(query.get('t') ?? '12');
  return {
    enabled: query.get('visualTest') === '1',
    probe: query.get('probe') === '1',
    time: Number.isFinite(time) ? Math.min(Math.max(time, 0), 3600) : 12,
  };
}
