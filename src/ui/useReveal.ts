import { useEffect } from 'react';
import { readVisualTest } from '../engine/qa';

/** Opacity alone: sliding several blocks at once cost Chrome 50 to 70 ms the first time. */
const FROM = { opacity: 0 };
const TIMING: KeyframeAnimationOptions = { duration: 620, easing: 'cubic-bezier(0.22, 0.61, 0.2, 1)' };

/**
 * Settles `.rise` blocks as they come up over the bottom edge. Copy is visible by default and the
 * animation is time based and plays once, so it always ends fully opaque wherever scrolling stops.
 * A jump, a search result or restored focus lands mid-screen and is simply shown.
 */
export function useReveal(): void {
  useEffect(() => {
    if (!('IntersectionObserver' in window) || readVisualTest(window.location.search).enabled) return;
    const observer = new IntersectionObserver((entries) => {
      for (const { isIntersecting, target, boundingClientRect } of entries) {
        if (!isIntersecting) continue;
        observer.unobserve(target);
        if (document.documentElement.dataset.motion === 'reduced') continue;
        if (boundingClientRect.top < window.innerHeight * 0.8 || target.contains(document.activeElement)) continue;
        target.animate([FROM, {}], TIMING);
      }
    });
    for (const target of document.querySelectorAll('.rise')) observer.observe(target);
    return () => observer.disconnect();
  }, []);
}
