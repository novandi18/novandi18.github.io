# INCURSION — repository instructions for coding agents

## Mission
Rebuild `novandi18.github.io` from scratch as **INCURSION — The Arcane Universe**, a high-end real-time interactive digital universe and professional portfolio for Novandi Ramadhan. The result must feel like a directed cosmic-fantasy title sequence, not a template, a dashboard, a slideshow, a game HUD, or a video background. The governing trade-off is visual quality and art direction over support for weak GPUs. Do not add a low/medium quality system or dilute the creative concept for obsolete hardware. High-end desktop is the reference platform; readable semantic content and normal interaction remain required even if WebGL cannot start.

## Read before editing
- `DESIGN.md`: authoritative art direction and shot composition.
- `ARCHITECTURE.md`: module boundaries and rendering ownership.
- `PLAN.md`: phases, dependencies and exit gates.
- `CONTENT.md`: truthful portfolio content and inventory/migration rules.
- `VFX.md`: shader and effects specification.
- `QUALITY.md`: measurable acceptance criteria and review process.
- `SECURITY.md`: security, privacy and asset restrictions.
- `DEPLOYMENT.md`: static build, GitHub Pages migration and release gates.
- `TASKS.md`: task graph, editable status and evidence.
- `docs/ASSETS.md`, `docs/DECISIONS.md`, `docs/PROGRESS.md`: asset ledger, decisions and evidence log.

Explicit owner instructions supersede this kit. For conflicts within the kit, use domain-specific documents; raise material conflicts and record resolution in `docs/DECISIONS.md`. Do not silently revise product intent. `AGENT.md` and `CLAUDE.md` are entry points; this file is the shared operating contract.

## Non-negotiable decisions
- React + TypeScript strict + Vite, Three.js + React Three Fiber, WebGL 2 + GLSL, GSAP/ScrollTrigger; one persistent WebGL canvas, one render loop, one post-processing owner. Use the Three.js addon EffectComposer pipeline specified in ARCHITECTURE, not a second competing composer. Pin mutually compatible dependency versions and commit a lockfile. No backend, AI runtime, paid API, video background, mandatory sign-in or external script CDN. Use procedural VFX and original or demonstrably licensed assets.
- Root GitHub Pages URL: `https://novandi18.github.io/`, existing default branch observed as `master` (verify current remote before deployment). Build to `dist/`; base `/`. Preserve domain, public source history, existing factual content, CV and valid public links. Rewrite layout and copy, not the owner's professional history. No invented accomplishments, metrics, clients or project links.
- Use an isolated redesign branch/worktree. Never push to default branch, publish, modify repository settings or delete remote history without explicit owner authorization. Do not overwrite unrelated or dirty working-tree changes. No secrets in client code or commits.
- Visual ambition: two planets, incursion seam, arcane glyphs, seven directed chapters, physically coherent atmosphere and energy, coherent palette, smooth cinematic transitions. Avoid generic cards, decorative neon overload, tiny illegible text, intrusive overlays, fake loading bars, scroll hijacking, gratuitous camera shake or opaque UI that hides the scene.
- Semantic HTML is authoritative for portfolio copy, navigation, links and keyboard interaction; canvas is presentation. Maintain direct access to CV and contact without completing an intro. Reduced-motion and WebGL failure are accessibility/failure handling, not a lower graphics product tier. No autoplay audio.

## Workflow for every agent session
1. Inspect `git status`, existing source/assets, branch, task state and decisions. Treat docs as plans, never proof of implemented features. Identify dependencies and task ID. If a task has a conflict, work on an unblocked one; escalate only a genuine decision/safety blocker.
2. State scope, affected files and verification plan. Work in a cohesive vertical slice. Do not bulk rewrite unrelated modules. Do not substitute placeholders for required visuals and mark them done.
3. Implement production-quality code. Keep scene math pure where practical, use stable resources, mutate uniforms/transforms in the render loop rather than React state each frame, and dispose resources correctly. Avoid runtime asset fetches to unapproved origins.
4. Run applicable checks. For visual work, run the real site in a hardware-accelerated browser, capture screenshots and a short clip, review at reference viewports and revise. A successful build alone is not proof of visual quality. If GPU/browser unavailable, label visual status UNVERIFIED and give reproduction steps; do not mark acceptance complete.
5. Update `TASKS.md`, `docs/PROGRESS.md`, asset ledger and ADRs as needed. Report files changed, actual commands/results, visual evidence, unresolved defects and next task. Never fabricate test output or screenshots.

## Commands (establish in foundation phase; do not claim they exist before implementation)
`npm ci`, `npm run dev`, `npm run typecheck`, `npm run lint`, `npm run test`, `npm run build`, `npm run preview`, `npm run test:e2e`, `npm run test:visual`. Use a compatible active Node LTS and document exact version in `.nvmrc` or equivalent. CI runs clean install and non-GPU checks; dedicated GPU evidence is separate.

## Multi-agent coordination
One lead/integrator owns shared contracts, dependency lockfile, app shell and merges. Rendering agent owns `src/engine`, scene agents own assigned chapter paths, VFX agent owns `src/shaders` and `src/effects`, content/UI agent owns `src/content` and `src/ui`, QA agent owns tests and evidence, release agent owns workflow changes. Never concurrently modify shared files without agreeing on ownership. Use separate branches/worktrees if supported; submit changes for integration, not direct production pushes. Read actual code and contract before generating stubs. Rebase/merge only in the task branch and protect other contributors' work.

## Definition of done
Task-specific acceptance in TASKS and QUALITY is satisfied with evidence, relevant checks pass, no new severe console/WebGL errors, no unverified assets or false claims, no regressions to navigation/content, and scope is documented. Final release needs owner approval and all release gates, including visual review. If blocked, leave task explicitly BLOCKED or UNVERIFIED, not DONE.
