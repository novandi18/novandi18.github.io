# INCURSION — The Arcane Universe | AI Agent Development Kit

A repository-ready planning and implementation instruction pack for the full redesign of https://novandi18.github.io/. It contains specifications and prompts, not application source code. It does not install dependencies, change GitHub, generate final assets or deploy anything.

## Use
1. Extract the archive and copy its contents (including the hidden `.github/` folder) into the root of a local clone of `novandi18/novandi18.github.io` on an isolated redesign branch. Do not blindly overwrite any existing instructions: merge conflicts with the owner. Do not replace the repository's public README without checking; this README is the kit guide and can be retained as `AGENT-KIT.md` if necessary.
2. Open the coding agent in that root. `AGENTS.md` is canonical; `AGENT.md`, `CLAUDE.md` and `.github/copilot-instructions.md` point to it. For agents without automatic instructions, explicitly tell them to read `AGENTS.md`.
3. Use the kickoff prompt in `START.md`. Keep TASKS.md and docs/PROGRESS.md up to date. Review the hero in a real browser before expanding visual scope. Approve production release separately.

## Document map
| File | Purpose |
|---|---|
| AGENTS.md | Canonical cross-agent rules, ownership, verification and safety |
| AGENT.md | Singular compatibility entry point |
| CLAUDE.md | Claude Code entry point importing shared rules |
| .github/copilot-instructions.md | GitHub Copilot entry point |
| DESIGN.md | Art direction, seven chapters, typography, UX, shot direction |
| ARCHITECTURE.md | Technical contracts, scene lifecycle, rendering, scheduling |
| VFX.md | Procedural shader/material recipes and quality gates |
| CONTENT.md | Existing site migration and copy/content evidence rules |
| PLAN.md | Implementation phases and milestone gates |
| TASKS.md | Dependency-linked implementation tracker |
| QUALITY.md | Visual scorecard, benchmark targets, testing and release criteria |
| SECURITY.md | Static site security, privacy, license and CI guardrails |
| DEPLOYMENT.md | GitHub Pages migration and rollback |
| docs/ASSETS.md | Asset workflow and rights ledger |
| docs/DECISIONS.md | Product/architecture decisions |
| docs/PROGRESS.md | Actual evidence and session handoff log |
| START.md | Copy-paste kickoff and continuation prompts |

References for implementation (verify against pinned installed versions):
- https://vite.dev/guide/static-deploy
- https://threejs.org/docs/pages/EffectComposer
- https://threejs.org/manual/pages/how-to-use-post-processing.html
- https://r3f.docs.pmnd.rs/advanced/pitfalls
- https://gsap.com/docs/v3/Plugins/ScrollTrigger/
- https://code.claude.com/docs/en/memory
- https://agents.md/

The overall visual-first direction is approved in conversation; specific art/technical targets are proposed and must be validated, not represented as measured results. English instructions are chosen for portability across agents. No production changes have been made.
