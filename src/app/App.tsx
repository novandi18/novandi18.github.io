import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react';
import { CONTEXT_LOST, type ChapterId } from '../engine/contracts';
import type { ScrollTimeline } from '../engine/timeline/scroll';
import { SiteContent } from '../ui/SiteContent';
import { useReducedMotion } from './motion';
import { jumpWithHomeAndEnd } from './jumpKeys';
import { createPlaceKeeper } from './place';
import { StageBoundary } from './StageBoundary';
import { hasGpuWebGL2 } from './support';

type StagePhase = 'loading' | 'ready' | 'failed';

// Three.js and every shader load after the content is interactive.
const Stage = lazy(() => import('../engine/Stage'));

export function App() {
  const [activeChapter, setActiveChapter] = useState<ChapterId>('incursion');
  const [phase, setPhase] = useState<StagePhase>('loading');
  const [contextLost, setContextLost] = useState(false);
  const [progress, setProgress] = useState(0);
  const [mounted, setMounted] = useState(false);
  const [generation, setGeneration] = useState(0);
  const [reducedMotion, setReducedMotion] = useReducedMotion();
  const timeline = useRef<ScrollTimeline | null>(null);
  const place = useRef<ReturnType<typeof createPlaceKeeper> | null>(null);

  useEffect(() => {
    let disposed = false;
    if (!hasGpuWebGL2()) setPhase('failed');
    void import('../engine/timeline/scroll').then(({ createScrollTimeline }) => {
      if (disposed) return;
      const sections = [...document.querySelectorAll<HTMLElement>('section[data-chapter]')];
      timeline.current = createScrollTimeline(sections, setActiveChapter);
      setMounted(true);
    });
    return () => {
      disposed = true;
      timeline.current?.dispose();
      timeline.current = null;
    };
  }, []);

  useEffect(() => {
    place.current ??= createPlaceKeeper();
    const { dataset } = document.documentElement;
    const motion = reducedMotion ? 'reduced' : 'full';
    if (dataset.stage === phase && dataset.motion === motion) return;
    place.current.hold(() => {
      dataset.stage = phase;
      dataset.motion = motion;
      timeline.current?.refresh();
    });
  }, [phase, reducedMotion]);

  useEffect(
    () => () => {
      place.current?.dispose();
      place.current = null;
    },
    [],
  );

  useEffect(() => jumpWithHomeAndEnd(), []);

  const fail = useCallback((reason: string) => {
    setContextLost(reason === CONTEXT_LOST);
    setPhase('failed');
  }, []);
  const ready = useCallback(() => setPhase('ready'), []);
  const restart = useCallback(() => {
    setPhase('loading');
    setProgress(0);
    setGeneration((value) => value + 1);
  }, []);

  return (
    <>
      <div className="stage" aria-hidden="true">
        {/* A lost context can come back, and only the mounted canvas hears of it. Any other failure is
            final, so the renderer goes and takes its loop and its video memory with it. */}
        {mounted && (phase !== 'failed' || contextLost) && (
          <StageBoundary key={generation} onError={fail}>
            <Suspense fallback={null}>
              <Stage
                timeline={timeline}
                reducedMotion={reducedMotion}
                onProgress={setProgress}
                onReady={ready}
                onFailure={fail}
                onContextRestored={restart}
              />
            </Suspense>
          </StageBoundary>
        )}
      </div>
      <SiteContent
        activeChapter={activeChapter}
        reducedMotion={reducedMotion}
        onReducedMotionChange={setReducedMotion}
        stage={{ phase, progress }}
      />
    </>
  );
}
