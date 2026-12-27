# Quality bar, tests and acceptance

## Target environment and measurement
Visual-first high-end desktop baseline: Windows 11 or equivalent, hardware acceleration enabled, representative RTX 3060/4060/5060-class discrete GPU or stronger, current stable Chromium-based desktop browser; exact hardware/driver/browser/resolution recorded. Reference 1920×1080 and 2560×1440 at 100% browser zoom. Check another modern WebGL2 browser (Firefox; Safari if actually available) and a modern touch device for functional navigation. Weak GPU optimization is explicitly not a project goal. WebGL failure and reduced motion remain functional requirements, not alternate art modes.

Performance targets (proposed, not measured): 60 FPS target at both reference sizes on agreed hardware; p95 frame interval ≤ 22 ms, no repeated >100 ms stalls during warmed scrolling, no recurring shader recompilation after warm-up. Test at least 60 seconds of scripted scroll + pointer activity after asset load; three runs per reference viewport, report each and median, record refresh rate and measurement method. Do not equate CPU rAF intervals with GPU execution time: if available use disjoint GPU timer query and report invalid samples, otherwise label GPU timing unmeasured. For 60Hz reference, p95 ≤22 ms tolerates occasional misses; assess smoothness visually too. Profile before reducing an effect; prefer targeted fixes that preserve the shot. No automatic low/medium mode. Provisional initial asset transfer budget 15 MB compressed for first cinematic scene, total lazy-loaded site 60 MB; use as review triggers, not absolute blockers without ADR. Log measured sizes and first usable content time on a defined network if available. No fake FPS or fabricated benchmarks.

## Visual scorecard (manual expert review, not automated proof)
Score each category 0–10 with screenshot/clip evidence, reviewer and specific comments. Weighted total ≥8.5/10 and each category ≥8/10 before release; owner has final creative approval. Missing reviewer or GPU evidence means UNVERIFIED.
| Category | Weight | High-score characteristics |
|---|---:|---|
| Composition / art direction | 25% | Strong focal hierarchy, cinematic scale, unique identity, purposeful negative space |
| Materials / lighting / depth | 20% | Coherent atmosphere, textured planets, dimensional energy, controlled bloom |
| Motion / transitions | 20% | Smooth deliberate camera, no snaps, temporal coherence, distinctive set pieces |
| VFX originality / craft | 15% | Original glyphs, convincing seam, no generic gradient-only stand-ins or obvious shader artifacts |
| Typography / readability / interaction | 15% | Editorial spacing, real accessible controls, text clear at all reference shots |
| Narrative coherence | 5% | Each chapter advances professional identity, no irrelevant effects |

## Evidence checklist
Capture chapter stills at local progress .15/.5/.85 at both reference viewports (42 stills across seven chapters for final review), plus all six transition midpoints and 30–60s walkthrough clip. Add close-up hero materials and project-selection evidence. For deterministic automated screenshots, freeze time/seed/progress, wait for fonts/assets/composer readiness; snapshot DOM and canvas together. Do not claim cross-GPU pixel-perfect matching. Establish reviewed baselines per environment; use perceptual/manual diff where hardware introduces variation. Do not overwrite baselines just to pass. Save local paths or artifact links under `artifacts/qa/<date-or-commit>/`; avoid bloating production dist with evidence. If tools cannot capture GPU output, list exact missing artifacts and reproduction commands. 

## Automated checks
- `npm ci`, typecheck, lint, unit tests, build on clean checkout; record actual exit codes.
- Unit: scene registry complete, normalized progress and interpolation including jumps, finite shader inputs, deterministic RNG, URL validation, content uniqueness, old hash mapping.
- E2E: initial identity and CV visible before rendering; keyboard navigation and focus restoration; chapter anchors including legacy aliases; direct deep links; selecting project opens matching details; gallery alt/details; email/social hrefs verified; reload/back works; narrow touch layout readable; no-JS primary links; reduced motion; simulated WebGL creation failure and, where testable, context loss/restoration; no unhandled errors; all build assets return success. Audio opt-in only if included.
- Render QA: real shader compile/link checks, framebuffer completeness, one active renderer/composer, no NaN flashes, no texture seams, no z-fighting, no unintended clipping, correct colors. Resize and hide/show tab; 3 repeated full-site traversals; inspect resource counts, JS heap trend and GPU allocation proxies after warmup. No monotonic leak beyond expected cached assets; document counters and limitations.
- Accessibility: test contrast of actual composited text backgrounds (WCAG AA targets 4.5:1 normal, 3:1 large), keyboard-only workflow, visible focus, semantic landmarks, reduced motion, no rapid flashing >3 per second, screen-reader spot check if available. Automated audits supplement manual review, not certification.

## Release blockers
Missing chapter or real content; failed build/critical tests; unreadable text; unsupported WebGL path causes blank site; broken CV/contact/project link; unlicensed or confidential assets; unauthorized analytics; WebGL errors, persistent major stutter, unreviewed severe visual defects; missing real-GPU evidence or owner visual approval; unapproved production action. Any waiver must be explicit, recorded with risk and owner approval. Status cannot become DONE solely because generated code looks plausible.
