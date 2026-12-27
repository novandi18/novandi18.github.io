import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { useEffect, useRef, type RefObject } from 'react';
import type { PerspectiveCamera } from 'three';
import { CONTEXT_LOST, type Gallery } from './contracts';
import { createPointerInput, type PointerInput } from './input/pointer';
import { readVisualTest } from './qa';
import type { ScrollTimeline } from './timeline/scroll';
import { hangIn } from './timeline/stageBox';
import { Universe } from './universe';

export interface StageProps {
  timeline: RefObject<ScrollTimeline | null>;
  reducedMotion: boolean;
  onProgress(fraction: number): void;
  onReady(): void;
  onFailure(reason: string): void;
  /** Fired when the browser gives the graphics context back after a loss. */
  onContextRestored(): void;
}

/** The only canvas on the site. It is decorative: all content and controls live in the DOM. */
export default function Stage(props: StageProps) {
  return (
    <Canvas
      // Chapters share one camera; near/far cover the gate fly-through and the star field.
      camera={{ fov: 42, near: 0.01, far: 400, position: [0, 0, 3] }}
      dpr={[1, 2]}
      frameloop="always"
      gl={{ antialias: false, alpha: false, depth: false, stencil: false, powerPreference: 'high-performance' }}
      resize={{ scroll: false, debounce: { scroll: 0, resize: 80 } }}
      tabIndex={-1}
    >
      <UniverseHost {...props} />
    </Canvas>
  );
}

function UniverseHost({
  timeline,
  reducedMotion,
  onProgress,
  onReady,
  onFailure,
  onContextRestored,
}: StageProps) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera) as PerspectiveCamera;
  const size = useThree((state) => state.size);
  const dpr = useThree((state) => state.viewport.dpr);
  const universe = useRef<Universe | null>(null);
  const pointer = useRef<PointerInput | null>(null);
  const visualTest = useRef(readVisualTest(window.location.search));
  const hung = useRef<{ of: ScrollTimeline['gallery']; at: number; gallery: Gallery | null }>({ of: null, at: 0, gallery: null });
  const callbacks = useRef({ onProgress, onReady, onFailure, onContextRestored });

  useEffect(() => {
    callbacks.current = { onProgress, onReady, onFailure, onContextRestored };
  });

  useEffect(() => {
    const instance = new Universe(gl, scene, camera, timeline.current?.story ?? 0);
    const input = createPointerInput();
    universe.current = instance;
    pointer.current = input;
    let cancelled = false;
    // A context lost while still preparing must never be reported as ready afterwards.
    let lostContext = false;

    instance
      .prepare((fraction) => !cancelled && callbacks.current.onProgress(fraction))
      .then(() => {
        if (cancelled || lostContext) return;
        callbacks.current.onReady();
        if (visualTest.current.enabled || visualTest.current.probe) {
          window.__INCURSION__ = {
            ready: true,
            seek: (chapter, progress, time) => {
              if (time !== undefined) visualTest.current.time = time;
              window.scrollTo({ top: timeline.current?.offsetOf(chapter, progress) ?? 0, behavior: 'instant' });
            },
            stats: () => ({
              geometries: gl.info.memory.geometries,
              textures: gl.info.memory.textures,
              programs: gl.info.programs?.length ?? 0,
              story: instance.story,
            }),
          };
        }
      })
      .catch((error: unknown) => {
        if (cancelled || lostContext) return;
        // Preparation can trip over a lost context before the browser has announced it.
        if (gl.getContext().isContextLost()) return;
        console.error('INCURSION: the renderer could not start.', error);
        callbacks.current.onFailure(error instanceof Error ? error.message : 'unknown');
      });

    const canvas = gl.domElement;
    const lost = (event: Event): void => {
      // Without preventDefault the browser never offers the context back.
      event.preventDefault();
      lostContext = true;
      if (!cancelled) callbacks.current.onFailure(CONTEXT_LOST);
    };
    const restored = (): void => {
      if (!cancelled) callbacks.current.onContextRestored();
    };
    canvas.addEventListener('webglcontextlost', lost);
    canvas.addEventListener('webglcontextrestored', restored);

    return () => {
      cancelled = true;
      canvas.removeEventListener('webglcontextlost', lost);
      canvas.removeEventListener('webglcontextrestored', restored);
      instance.dispose();
      input.dispose();
      universe.current = null;
      pointer.current = null;
      delete window.__INCURSION__;
    };
  }, [gl, scene, camera, timeline]);

  useEffect(() => {
    universe.current?.resize();
    // The pixel ratio changes on its own when the window moves to another display.
  }, [size.width, size.height, dpr]);

  // Positive priority hands rendering to us: R3F skips its own draw, so each frame is composited once.
  useFrame((_, delta) => {
    const { current: last } = hung;
    const measured = timeline.current?.gallery ?? null;
    const at = size.width + size.height / 1e5;
    // Laid out anew only when the page is.
    if (measured !== last.of || at !== last.at) hung.current = { of: measured, at, gallery: measured && hangIn(measured, size.width, size.height) };
    universe.current?.frame({
      story: timeline.current?.story ?? 0,
      focus: timeline.current?.focus ?? 0,
      entry: timeline.current?.entry ?? 0,
      gallery: hung.current.gallery,
      pointerX: pointer.current?.x ?? 0,
      pointerY: pointer.current?.y ?? 0,
      delta,
      reducedMotion,
      frozenTime: visualTest.current.enabled ? visualTest.current.time : null,
    });
  }, 1);

  return null;
}
