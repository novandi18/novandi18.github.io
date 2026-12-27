# GitHub Pages release and rollback

Repository: `novandi18/novandi18.github.io`; observed branch `master`, verify remote and Pages settings. Site: `https://novandi18.github.io/`. This kit does not modify any repository or deployment settings.

## Migration safety
1. Inspect `git status`, remotes and branch. Record current production commit and Pages source configuration (if accessible). Create `redesign/incursion` or owner-approved branch from clean current default. Preserve original history, old URLs and CV. No force-push, remote deletion, or default-branch change.
2. Audit assets and build the rewrite in branch. Remove old implementation only in that branch once inventory verified. Review diff, not just generated files. Avoid deploying incomplete scenes to production.
3. Build with supported Node LTS version pinned in `.nvmrc`/CI, npm lockfile and Vite base `/`. Static output `dist/`. Use hash anchors, no server-dependent routes. Public assets resolved consistently; use stable root-relative or Vite base-aware paths. Include canonical URL, OG metadata, sitemap/robots and favicon. Set no production sourcemaps by default. Confirm direct `/assets/images/cv/cv.pdf` still resolves if historically public.

## Workflow requirements
CI on pull requests and redesign branch: checkout, setup Node from pinned version, npm ci, typecheck, lint, test, build, optional E2E using built preview. Minimal permissions `contents: read`. Keep QA artifacts separate from site. Deployment workflow modeled on Vite's official static-deploy guide: build artifact from reviewed production branch, configure Pages, upload `dist`, deploy using GitHub Pages environment. Pin verified action versions to SHA at implementation; no fake SHA placeholders in executable workflow. Use `pages: write` and `id-token: write` only in deploy job where possible, `contents: read` for checkout. Use concurrency group for Pages to avoid overlapping deploys; no production release from PR or feature branch. Until owner authorizes, deploy workflow must be non-production or gated/manual and never actually invoked by agent. If Pages currently deploys from branch, owner must approve switch to GitHub Actions in Settings → Pages. Do not assume repository settings can be changed.

## Local release verification
`npm ci && npm run typecheck && npm run lint && npm run test && npm run build` then `npm run preview`; use Playwright on preview. Inspect output: assets/paths, content, secrets, no debug panel, no sourcemaps by default, no external runtime dependency, license notices. Confirm first load, legacy hashes, reload, CV, project links, WebGL fallback, console/network errors. Record tested commit, build size, environment and results.

## Production release (explicit owner approval required)
Provide release notes, review screenshots/clip, QA status, known limitations, exact commit and rollback plan. After owner merges/authorizes, deploy through approved Pages settings/workflow. Check live domain, first load and critical actions, static assets, headers as actually served, console and workflow status. Do not announce success until verified. If failure: use previous known-good commit/workflow artifact if compatible or owner-approved revert/redeploy. If switching back to branch-based Pages required, owner must authorize settings restoration. Record previous and new deployment commit and actual rollback steps. Do not use destructive git reset/force push as rollback.

Official references: https://vite.dev/guide/static-deploy ; https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site
