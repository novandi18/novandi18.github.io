# Implementation roadmap — gated, evidence-driven

All phases start NOT STARTED. No calendar promises. Build vertical slices; do not generate all seven scenes before the visual benchmark passes. TASKS.md is the live execution tracker.

| Phase | Scope | Exit gate |
|---|---|---|
| 0 — Discovery | Audit current repository, assets, license/permissions, branch and deployment; create safe redesign branch; inventory old content/URLs; document baseline screenshots if possible. | Inventory and migration map, compatible stack choices, no production changes. |
| 1 — Foundation | Vite/React/TS, lint/typecheck/tests, semantic shell, tokens, content schema, static entry, one persistent canvas, composer, input/time/resize, error handling, CI draft. | Clean install + build, one canvas/render owner, direct links, first test scene visible, baseline checks pass. |
| 2 — Hero vertical slice | Planet materials/atmospheres, stars/nebula, debris, seam, arcane energy, camera/scroll, UI safe zone, deterministic snapshots. | Visual score >= 8.5/10 and each category >= 8/10, no critical defects; GPU evidence recorded or gate UNVERIFIED. Owner review requested at this milestone before expensive scaling. |
| 3 — Creation & disruption | Chapter II/III, shared glyphs, fracture effects, authored transitions, capability content. | First three chapters feel like one universe; navigation and scroll stable; hero quality not degraded. |
| 4 — Work & timeline | Relic scenes, accessible selection, verified project case studies, constellation timeline. | Public facts/links verified, keyboard paths pass, relic silhouettes distinct. |
| 5 — Gallery & ending | Artwork migration, cosmic gallery, gateway, direct links, optional licensed audio, legacy hash map. | All seven chapters complete, truthful content, end-to-end flow and gallery/CV tested. |
| 6 — Cinematic polish | Transition continuity, color grading, motion, high-end profiling, shader/resource fixes, accessibility and cross-browser review. | QUALITY gates, actual GPU review, no critical errors; no placeholder content or temporary dev UI. |
| 7 — Release | Build dist, validate static assets/security, CI, review diff and deployment/rollback; owner authorizes production. | Owner approval, deployment configured, post-deploy smoke test and rollback documented. |

## Agent team and handoff
Lead agent: architecture, task coordination, dependency versions and final integration. Rendering engineer: Canvas, composer, scene registry, lifecycle. Technical artist: procedural materials, shaders, VFX and lighting. Experience engineer: GSAP, camera, navigation, input, accessibility. Content engineer: semantic UI, factual inventory, art/CV migration. QA agent: reproducibility, visual regression, real GPU evidence, defects. Release agent: workflow and post-deploy smoke. Roles are logical, can be one agent sequentially; don't assume parallel tool availability. Agents must share only agreed contracts, not edit the same files simultaneously.

Every handoff includes task ID, branch/commit, files, contract changes, executed commands, evidence paths, known limitations and dependencies. Integrator reviews shared changes and resolves merge issues without overwriting unrelated work. No autonomous deployment or external asset purchase. If owner feedback is absent after hero is built, continue only reversible independent tasks; leave visual approval explicitly pending.

## Scope exclusions
No server/API, CMS, account system, game combat, free-roaming avatar, blockchain, mandatory audio, AI runtime, multi-renderer rewrite, video background, low-spec support program, or seven separately mounted canvases. Do not use elaborate visual gimmicks as a substitute for original composition and readable work. Owner may approve scope changes via ADR.
