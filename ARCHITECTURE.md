# Technical architecture

## Stack and boundaries
React + TypeScript strict + Vite, Three.js + @react-three/fiber, GLSL via Vite raw imports or typed shader modules, GSAP ScrollTrigger for camera timeline mapping, Vitest and Playwright for tests. Use npm with committed lockfile and compatible pinned versions (choose in foundation after checking peer dependencies). No server or external runtime dependencies. WebGL 2 is the committed renderer; WebGPU/TSL is out of scope until an explicit ADR and owner approval. No parallel WebGPU implementation.

## Target tree
```
public/                  # stable public assets, CV, favicon, metadata
  assets/{textures,models,art,audio,fonts,images}/
src/
  app/                   # root, shell, error boundary, bootstrap
  engine/                # canvas, lifecycle, render pipeline, asset registry
  engine/timeline/       # section progress, camera pose blending
  engine/input/          # pointer/touch events, normalized coords
  scenes/{incursion,architect,disruptor,artifacts,chronicles,genesis,gateway}/
  effects/               # reusable energy, particles, atmosphere, portal
  shaders/               # GLSL and shared includes
  content/               # typed source-of-truth factual content
  ui/                    # header, sections, dialogs, links, controls
  styles/                # tokens, global styles, component styles
  utils/                 # math, assertions, helpers
  tests/                 # unit or integration tests (or separate tests/)
tests/e2e/               # browser journeys, deterministic visual snapshots
.github/workflows/       # CI + Pages after approval
```
No need to generate empty dirs. Use feature-local code until shared by two or more consumers. Import direction: app -> UI/engine; scenes -> effects/shaders/utils; engine composes scenes via registry; content never imports scenes; effects never import app/scene modules. Prevent circular dependencies.

## Rendering and scheduling
- One persistent R3F Canvas with WebGLRenderer, perspective camera and one composer. Choose a supported context with alpha as needed, high-performance preference and depth; handle creation errors and context lost/restored events. R3F owns the animation scheduler; useFrame callbacks update runtime refs/uniforms, never React state per frame. Use a single explicit render callback at positive priority to own composer.render(delta) and suppress automatic R3F render; verify no second render or external requestAnimationFrame loop. Other callbacks run before compositor. Resize composer and render targets to the actual renderer drawing buffer; account for DPR exactly once. Dispose on teardown and recreate targets/resources when context restoration requires it. Use no separate Canvas per chapter.
- Post-processing: Three.js addon EffectComposer with RenderPass -> custom seam distortion pass (only in shot scope) -> UnrealBloomPass -> optional film effects (subtle) -> OutputPass. Anti-alias strategy chosen and measured (MSAA render target or compatible post-AA; do not assume canvas antialias works on offscreen targets). Use linear working color, sRGB output, ACESFilmic or documented chosen tone mapping; apply output conversion exactly once. Color textures sRGB, normal/roughness/masks/data linear/no color space. HDR emissive values drive selective-looking bloom; validate threshold and tone mapping. No duplicate R3F/postprocessing composer. Confirm WebGL support for chosen half-float framebuffer/MSAA combinations; use supported format or explicit failure handling. 
- High-end quality: fixed Ultra art profile, use reference renders at 1080p/1440p. Cap rendering DPR at 2 as a production starting point, not an automatic downgrade; use explicit internal resolutions for bloom and raymarch targets. Choose sample counts and sizes through GPU profiling. Avoid 4K textures for tiny objects; compress large textures without visible artifacts. Inactive scenes stop expensive updates; preload next chapter with bounded concurrency, keep adjacent transition scenes alive only as needed; shared assets have explicit ownership and reference counting. Pause when document hidden, resume with clamped delta to avoid jumps. No low/medium modes or continuous dynamic quality scaling required.

## Timeline contract
`ChapterId = 'incursion' | 'architect' | 'disruptor' | 'artifacts' | 'chronicles' | 'genesis' | 'gateway'`.
`SceneFrame`: chapterId, localProgress (0..1), globalProgress (0..1), deltaSeconds, elapsedSeconds, normalizedPointer, reducedMotion, visible.
`CameraPose`: position, target (or normalized quaternion), fov, optional exposure/shot metadata. Store plain tuples in config; evaluate poses from timeline and interpolate position + quaternion via slerp, consistent look-at convention. Validate finite values and clip distances. ScrollTrigger measures native DOM sections, refresh after fonts/assets/layout changes, cleans up on unmount; no scroll replacement. On direct anchors initialize correct shot immediately; jumps should not traverse all intermediate scenes. Ambient time independent from scroll; deterministic test override freezes time/seed. On resize recompute layout and safe framing. If reducedMotion, snap to selected stable compositions and stop nonessential particle/camera motion.

## Shared state and interaction
Use React context/local state for coarse UI (selected project, active chapter, audio, readiness); external transient refs for pointer/progress/animation. Typed scene registry maps chapter to render component, camera cues and asset manifest. Content models: `Project`, `Experience`, `ArtWork`, `Link`, `Capability`, each stable id and validated URLs. Optional fields are omitted, not filled with invented values. DOM buttons are authoritative for selecting projects; raycast visual objects mirrors selected id. Pointer normalization based on canvas rect, ignore when interacting with UI. Use proper pointer capture only if necessary, avoid interfering with native scroll.

## Lifecycle and fallback
Use initial semantic document with meaningful identity, nav and primary links in static HTML (pre-render or generate during build from canonical content where feasible; no duplicate visible text on hydrate). With JS enabled render accessible full sections; if WebGL unsupported/lost, error boundary shows still/gradient backdrop and retains all UI and direct links. Avoid hiding content until graphics readiness. Fonts self-hosted with fallback. Handle missing individual asset as explicit error/degraded scene in development, not as an invisible fake final placeholder. Provide reduced motion through media query and explicit optional toggle. Pause audio when hidden if implemented.

## Verification strategy
Use unit tests for scroll mapping, pose interpolation, chapter registry, seeded RNG, URL validators and resource lifecycle; Playwright for keyboard navigation, deep links, project detail, WebGL failure, no-JS primary links, browser errors. Deterministic visual mode (`?visualTest=1` or build-gated equivalent) freezes seeds/time, sets chapter progress using explicit test API, waits for assets and captures stills without altering standard production experience. Use real GPU review beyond CI software renderer.
