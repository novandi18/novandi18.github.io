# Task graph and status

Status vocabulary: TODO, IN PROGRESS, BLOCKED, UNVERIFIED, REVIEW, DONE. Plans are not implementation. Use one owner per task; record actual status and evidence link in this file. Dependency IDs must be DONE (or explicitly reviewed exceptions) before dependent task is accepted. Lead can parallelize independent slices with worktree isolation.

| ID | Task | Depends | Role | Acceptance / evidence | Status |
|---|---|---|---|---|---|
| D01 | Baseline and safe branch | — | Lead | current commit/Pages source, clean worktree, inventory | DONE |
| D02 | Factual content and asset inventory | D01 | Content | legacy URLs, approved links/rights ledger | DONE |
| F01 | Vite/TS/React foundation and scripts | D01 | Lead | clean install, lockfile, build/typecheck/lint | DONE |
| F02 | DOM shell, nav, tokens, static identity | F01,D02 | UI | keyboard, initial HTML, direct CV/contact | DONE |
| F03 | Canvas and composer lifecycle | F01 | Render | one render loop, resize/error/context tests | DONE |
| F04 | Timeline/camera/input/seed API | F02,F03 | Experience | unit tests, native scroll/deep link | DONE |
| F05 | CI draft and test infrastructure | F01 | QA | nondeploy CI, deterministic visual harness | DONE |
| H01 | Planet material and atmosphere lab | F03 | VFX | 1440p studies, shader compile | DONE |
| H02 | Stars/nebula/debris | H01 | VFX | spatial depth, seeded visuals, trace | DONE |
| H03 | Seam, arcane pulse, distortion | H01,F04 | VFX | localized distortion, no feedback/strobe | DONE |
| H04 | Chapter I integrated shot | H02,H03,F02 | Scene | coherent hero and usable UI | DONE |
| H05 | Hero benchmark and review | H04,F05 | QA/Lead | stills/clip, scoring, real GPU, approval pending or verified | DONE |
| C01 | Architect chapter and glyphs | H05 | Scene | original circles, technical copy, transition | DONE |
| C02 | Disruptor chapter and fracture field | H05 | Scene | distinct silhouette, truthful security copy | DONE |
| C03 | Integrate chapters I–III | C01,C02 | Experience | transition continuity and smoke checks | DONE |
| P01 | Project relics and details | C03,D02 | Scene/UI | accessible selection, verified case studies | DONE |
| P02 | Constellation career timeline | C03,D02 | Scene/UI | verified chronology and navigation | DONE |
| G01 | Cosmic gallery | P01,P02,D02 | Scene/UI | artwork fidelity, alt/credits | DONE |
| G02 | Gateway and direct links | P01,P02 | Scene/UI | portal, contact/CV, audio opt-in if approved | DONE |
| G03 | Full timeline and legacy anchors | G01,G02 | Experience | seven chapters + old links, direct jumps | DONE |
| Q01 | Visual polish and reference captures | G03 | Lead/VFX | 42 stills + transitions + clip, scorecard | TODO |
| Q02 | GPU profile/resource audit | G03 | Render/QA | 3 runs each resolution, leak checks | TODO |
| Q03 | E2E/accessibility/security audit | G03,F05 | QA | check results, privacy/assets review | TODO |
| Q04 | Fix and revalidate release candidate | Q01,Q02,Q03 | Lead | no blockers; owner review | TODO |
| R01 | Prepare production build/workflow | Q04 | Release | verified dist, rollback plan, no deploy yet | DONE, ahead of Q04 (ADR 054) |
| R02 | Owner-authorized deployment | R01 | Release | explicit approval, live smoke and commit | DONE for `eed5b9d` (ADR 054); fixes from Q01 to Q04 need a new release |

## Status detail, 2026-12-27
Owner: Claude Code (lead). Branch `redesign/incursion`, base `7b554ab`, committed and pushed to that branch on 2026-12-27 at the owner's request (ADR 053). Live at https://novandi18.github.io/ since 2026-12-27 from `master` at `eed5b9d`, with the owner's approval (ADR 054). Q01 to Q04 are still open. Evidence and measurements: [docs/PROGRESS.md](docs/PROGRESS.md).

| ID | State and evidence | Blocker / next action |
|---|---|---|
| D01 | Base commit, Pages deployment and files recorded in [docs/INVENTORY.md](docs/INVENTORY.md). | Exact Pages source setting needs an authenticated session (R01). |
| D02 | Files moved with identical SHA-256 and URLs; copy checked against the old site, the CV and public READMEs. | None: the owner answered all six questions on 2026-12-27 (ADR 025). |
| F01 | Pinned versions, lockfile, strict TypeScript; scripts in `package.json`. | None. |
| F02 | All seven chapters prerendered; keyboard, no-JavaScript and forced-colours browser tests. | None. |
| F03 | One canvas, loop and composer; browser tests for context loss, failure and software rendering. | None. |
| F04 | Native scroll, deep links and legacy anchors; unit tests on camera, pacing and cuts. | None. |
| F05 | Unit, browser and deterministic visual tests run locally. | None: the CI workflow passed on GitHub on 2026-12-27 for commit `388c5d5`. It has no GPU, so the scene itself is only checked locally. |
| H01 to H04 | Chapter I integrated and running on a real GPU. | Accepted together with H05. |
| H05 | Stills, clip, six 60-second performance runs and scorecard (8.57, gate 8.5) in the evidence log. Small fixes after the score were tested but not re-scored. | **Approved by the owner on 2026-12-27** (ADR 026). |
| C01 | The blue world with an engraved dial that turns to the sign of the capability being read, and a great ring that breaks. Evidence in [docs/PROGRESS.md](docs/PROGRESS.md). | Accepted together with C03. |
| C02 | The split world, its molten core and the torn ring; copy names methods and frameworks only, never clients. | Accepted together with C03. |
| C03 | Chapters I to III run as one flight; stills, clip, contrast, performance and scorecard in the evidence log. | **Approved by the owner on 2026-12-27** (ADR 035). |
| P01 | Five relics, one per project, on one orbit; choosing by scroll, pointer or keyboard; project files open and close with focus kept. Evidence in [docs/PROGRESS.md](docs/PROGRESS.md). | **Approved by the owner on 2026-12-27** (ADR 045). |
| P02 | The career chart from the first role to the last credential, folding into a doorway toward Chapter VI. Stills, clip, contrast, performance and scorecard in the evidence log. | **Approved by the owner on 2026-12-27** (ADR 045). |
| G01 | Three artworks on a ring over a dark sea, one at a time in a gilded frame; by scroll, pointer or keyboard; the viewer opens and closes with focus kept. Colours are those of the files. Evidence in [docs/PROGRESS.md](docs/PROGRESS.md). | **Approved by the owner on 2026-12-27** (ADR 053). |
| G02 | The ring stands up and a portal opens to the two worlds of Chapter I; contact links and CV beside it. Scorecard 8.87 (gate 8.5); small fixes after the score were tested but not scored. No sound. | **Approved by the owner on 2026-12-27** (ADR 053). |
| G03 | A browser test follows links between all seven chapters and every old anchor on the live scene. | Accepted together with G01 and G02. Six speed runs passed with a game running beside them; repeat them undisturbed (Q02). |

## Per-task update template
`ID | owner | status | branch/commit | evidence path | commands/results | blockers | next action`.
