# Development evidence log

Newest session first. Everything under "Results" was run and observed on the machine named there. Anything not run is listed under "Not verified".

## 2026-12-27 — First release of INCURSION (tasks R01, R02)

- Agent: Claude Code (lead)
- Live: https://novandi18.github.io/ from `master` at `eed5b9d`. Previous site: `7b554ab`. Owner approval and the way back: ADR 054.
- Released **before** the final checks Q01 to Q04, because the live page was blank after pull request #2 was merged: Pages served the sources instead of a build.

### Results
| Check | Result |
|---|---|
| Deploy run for `b205dba` | **Failed** at the browser tests; nothing was published. The CI run of the same commit passed them |
| Deploy run for `eed5b9d` | Build and deploy passed |
| Live files | Page, CV (identical to the one in the repository), the three artworks at their old addresses, preview image, icon, robots and sitemap: 200. `/src/main.tsx`: 404, so the sources are no longer served |
| Live page in Chrome on the RTX 5060, 1920x1080 | Scene starts; all seven chapters and the five old links land; no console errors, no failed requests, no requests to other hosts. One warning, `THREE.Clock` deprecated |
| Live load, first visit, one measurement | Scene ready after 11.5 s, the still picture shown meanwhile |

### The failed run
The log needs a sign-in, so which test failed is **not known**. Repeating the suite here on four processor threads made the test of address changes fail twice in the same way. Traces showed the page standing in the right chapter each time; only the next frame came seconds late, because without a GPU the page is drawn by the processor. Tests on GitHub now wait up to 20 s instead of 5 s, with the same checks, and failed tests are named on the run's page.

### Open
- The gold frame of Chapter VI stays empty while its picture downloads, if a visitor jumps there directly (0.1 to 0.6 s measured, longer once). For Q01.
- Load time on the live site. For Q02.

### Not verified
Firefox, Safari, real phones, screen readers, other GPUs.

## 2026-12-27 — Phase 5: Chapters VI and VII, the whole timeline (tasks G01 to G03)

- Agent: Claude Code (lead/integrator; one independent agent reviewed)
- Branch: `redesign/incursion`, from `7b554ab` (same as `master`). Committed and pushed to this branch after the owner's approval (ADR 053); `master` untouched, nothing deployed.
- Owner input at the start: Chapters IV and V approved (ADR 045).
- Scope: the 3D scenes of Chapter VI (The Genesis) and Chapter VII (The Gateway), their join to Chapter V, and links across all seven chapters. **Every chapter now has its scene.** No sound: the owner has not asked for any.

### What was built
- **One place for both chapters:** a dark still sea at the far side of the doorway (ADR 046).
- **Chapter VI:** the three artworks travel on a great ring. The one being looked at hangs in a gilded frame in front of the visitor. The artwork itself is the page's own image, so its colours are the file's (ADR 047, 048).
- **VI to VII:** the pictures leave, the ring draws together, stands up in the water, and a portal opens in it.
- **Chapter VII:** through the portal one sees the two worlds and the seam of Chapter I, photographed from the real scene while loading (ADR 049). Contact links and the CV stand beside it, or below it on narrow frames.
- **Links (G03):** every chapter link and every anchor of the previous site cuts to its chapter; a new browser test follows them on the live scene.

### Test machine
As in the entry of 2026-12-26/27 below.

### Results
| Check | Result |
|---|---|
| Typecheck, lint | Exit 0 |
| Unit tests | 139 of 139 |
| Browser tests on the production build | 29 of 29 (17 content and software rendering, 12 stage). The stage set passed four times in a row before one last constant was changed, and once on the final build |
| Deterministic stills, all seven chapters, 1920x1080 and 2560x1440 | 2 of 2 pass, 82 stills |
| Approved Chapters I to V | 56 stills compared with `artifacts/qa/p02`. 54 unchanged (no pixel differs by more than 3 of 255). `chronicles-doorway` differs at both sizes: the first artwork no longer covers the lower half of the doorway |
| Frame pacing, 3 runs of 60 s per size, all seven chapters and back, pointer moving | 60 fps in all six. Frame interval median 16.7 ms, p95 16.8 ms (target 22 ms or less). 1440p: GPU time median 7.8 / 7.9 / 8.1 ms, p95 16.8 / 16.8 / 16.8 ms; one 84 ms hitch in one run, at 6.06. 1080p: median 6.6 / 7.1 / 7.2 ms, p95 15.8 / 16.2 / 16.2 ms, no hitch. Chapters VI and VII need 3 to 7 ms. **A game was running on the same computer during all six runs** (about 20% of the GPU when checked right after). So the result is on the pessimistic side and its GPU times cannot be compared with earlier entries; a clean set is still to be run |
| Text contrast on composited screenshots, 21 scroll positions in VI and VII per size | 1440x900, 1920x1080, 2560x1440, 820x1180, 390x844, 360x740, and 1920x1080 with reduced motion: no line below its threshold. Lowest 5th percentile 4.05:1 for large text (needs 3:1) and 4.87:1 for small text (needs 4.5:1) |
| Load until the live scene appears | 8.1 and 8.8 s with that game running, the still picture shown meanwhile. The build before the mirrored view, measured without it, took 6.3 s. That the game is the cause is likely, not proven |

### Visual scorecard, Chapters VI and VII
One independent agent scored the running page, stills and clip. The gate is 8.5 weighted with no category under 8.0.

| Category | Weight | Round 1 | Round 2 | VI alone | VII alone |
|---|---:|---:|---:|---:|---:|
| Composition / art direction | 25% | 8.9 | 9.0 | 8.9 | 9.1 |
| Materials / lighting / depth | 20% | 8.5 | 8.8 | 8.7 | 8.9 |
| Motion / transitions | 20% | 8.9 | 8.9 | 8.9 | 8.9 |
| VFX originality / craft | 15% | 8.65 | 8.8 | 8.6 | 9.0 |
| Typography / readability / interaction | 15% | 8.3 | 8.75 | 8.7 | 8.8 |
| Narrative coherence | 5% | 8.95 | 8.95 | 8.7 | 9.2 |
| **Weighted** | | **8.695** | **8.87** | **8.775** | **8.965** |

In round 1 Chapter VI alone failed the gate (typography and interaction 7.8), mainly because of keyboard access. The same agent judged the reworked end of the doorway in Chapter V, open since the entry below, as solved on wide screens and weaker on phones and tablets. After round 2 the mirror image was sharpened and smoothed, one arc of the portal was turned, and the keyboard handling was made safe against a quick Tab. **Those last changes were tested but not scored.**

### Evidence
Kept locally and git-ignored; reproduce with the commands shown.

| What | Path | Command |
|---|---|---|
| Stills, all seven chapters, both sizes | `artifacts/qa/g02/*.png` | `INCURSION_QA_LABEL=g02 npm run test:visual` |
| Clip, 34 s at 1080p30, from the doorway to the end | `artifacts/qa/g02/chapters-6-7.mp4` | `node scripts/clip.mjs --out artifacts/qa/g02/chapters-6-7.mp4 --seconds 34 --from 4.93 --to 7` |
| Frame pacing and GPU time | `artifacts/qa/g02/perf.txt` | `node scripts/perf.mjs --size 2560x1440 --seconds 60 --runs 3 --from 0 --to 7` |
| Text contrast | `artifacts/qa/g02/contrast-*.txt` | `node scripts/contrast.mjs --size 1920x1080 genesis:0.28 gateway:1 ...` |

The clip is rendered offline frame by frame: it proves the picture and the motion, not the frame rate.

### Defects found and fixed on the way
- **Tab into the gallery showed only mist** (round 1): the browser takes a pinned picture for visible and does not scroll. The page now moves to the place where the focused picture hangs. A browser test then caught a second case, a Tab pressed within one frame of another jump; the page now measures instead of reading a late marker.
- **Links to Chapter VI arrived in the mist** (round 1). They now arrive at the first picture, lit and titled.
- **Mirror images of the ring and portal did not match the originals** (round 1). They are now a real second view from below the surface (ADR 046).
- **Blocks and creases in the water** (rounds 1 and 2), from coarse mip levels and from a noise grid that bent the waves. The blur now takes nine weighted samples and the waves are a smooth function.
- **Reflections in the wrong order, chapter label over the pictures, focus mark lost on the gold frame, portal touching the header on phones** (round 1).
- **The clip showed two copies of a picture.** The page's own fades ran in real time during an offline recording (ADR 052). The live page never did this.
- **First artwork visible through the doorway cloud** as a hard rectangle, and a red patch of sky cut off at the horizon.

### Incidents
- **The first push missed the scene of Chapter IV.** The ignore rule `artifacts/`, meant for test evidence, also matched `src/scenes/artifacts/`. The first CI run on GitHub failed at the typecheck and showed it. The rules now apply to the top folder only; a fresh clone then passed install, typecheck, lint, unit tests and build, and gave the same page as the working copy apart from line endings.

### Open defects
All minor; none blocks reading or navigation.

- **The arrival from the doorway is weaker on phones and tablets:** flat light, dim mist, and the first picture is not there yet at 5.15. Part of it is deliberate, because copy lies over the light there (ADR 041).
- **The last picture leaves behind the chapter numerals** (5.79) for a moment.
- **While the portal opens (6.15 to 6.28) its mirror image still breaks into patches** at 100% scale. Improved after round 2, not scored.
- **Matter of taste from the review:** from 5.86 to 6.02 only the ring and two lines of copy are left.
- **Speed runs and loading time have to be repeated** without other programs on the GPU (Q02).
- **Everything under "Open defects" in the entries below** still holds.

### Not verified
- Everything listed under "Not verified" in the entries below still holds: Firefox, Safari, real touch devices, screen readers, other graphics cards, displays above 60 Hz. GitHub CI is off this list: it passed for commit `388c5d5`, without the scene, because its machines have no GPU.
- Chapters VI and VII on phones and tablets were captured, measured for contrast and partly reviewed in emulation, not on devices.

### Handoff
G01 to G03 were approved by the owner on 2026-12-27 (ADR 053). Next: Q01 to Q03, the final visual, performance and accessibility passes over the whole site.

## 2026-12-27 — Phase 4: Chapters IV and V, integration of I to V (tasks P01, P02)

- Agent: Claude Code (lead/integrator; one independent agent reviewed)
- Branch: `redesign/incursion`, from `7b554ab` (same as `master`). Nothing committed, pushed or deployed.
- Owner input at the start: Chapters II and III approved (ADR 035).
- Scope: the 3D scenes of Chapter IV (The Artifacts) and Chapter V (The Chronicles) and the transitions into, between and out of them. Chapters VI and VII still have finished content on **a deep-space backdrop only**.

### What was built
- **Chapter IV:** five relics, one per project, assembled in code from a small set of engraved bronze parts and lit by the chapter's own sky (ADR 036, 037). They stand on one wide orbit; the project being read comes to the front and lights up. Pointing at a title or reaching it by keyboard does the same (ADR 038).
- **IV to V:** the relics leave the orbit one after another and become the first stars of the career chart.
- **Chapter V:** one star per role, school, certificate and award, taken from `content/chronicle.ts`; height is the date (ADR 039). Each role is an instrument with its own three pieces of metal (ADR 044). Behind the credentials the camera pulls back to the whole chart (ADR 040).
- **V to VI:** the stars draw a frame, bronze runs along it, light opens it, and the camera goes through into a corridor (ADR 043).

### Test machine
As in the entry of 2026-12-26/27 below.

### Results
| Check | Result |
|---|---|
| Typecheck, lint | Exit 0 |
| Unit tests | 133 of 133. One unnamed test failed once while the browser tests ran beside it; it passed in every run since, three of them under the same load. Under load the tests ran up to twelve times slower, so the limit of 5 s is the likely cause, not proven; it is now 20 s |
| Browser tests on the production build | 27 of 27 (17 content and software rendering, 10 stage) |
| Deterministic stills, Chapters I to V, 1920x1080 and 2560x1440 | 2 of 2 pass, 60 stills |
| Approved Chapters I to III | 30 stills compared with `artifacts/qa/c03`. 28 unchanged (no pixel differs by more than 3 of 255). `disruptor-descent` differs at both sizes in at most 1.4% of its pixels, only in the bottom strip where the list of Chapter IV begins |
| Frame pacing, 3 runs of 60 s per size, Chapter I to the start of VI and back, pointer moving | 60 fps in all six. Frame interval median 16.7 ms, p95 16.9 to 17.0 ms (target 22 ms or less). 1440p: GPU time median 8.0 / 7.7 / 7.8 ms, p95 15.2 / 14.9 / 15.0 ms; one 67 ms hitch in one run. 1080p: median 7.1 / 6.9 / 7.1 ms, p95 13.1 / 13.2 / 12.7 ms; three hitches of 50, 83 and 67 ms close together in one run (story 0.8 to 1.1, on the way up, two long tasks), none in the other two. The heaviest place is still Chapter I (15.7 ms at 1440p); Chapters IV and V need 7 to 11 ms. Six runs of the build before the last changes had no hitch at all (`perf-round3-build.txt`) |
| Text contrast on composited screenshots, 36 scroll positions per size | 1440x900, 1920x1080, 2560x1440, 820x1180, 390x844, 360x740, and 1920x1080 with reduced motion: no line below its threshold. Lowest 5th percentile 4.51:1 for large text (needs 3:1) and 4.81:1 for small text (needs 4.5:1), both on phones; 5.67:1 on wide screens |
| Load until the live scene appears | 6.2 to 6.5 s on this machine, the still picture shown meanwhile |

### Visual scorecard, Chapters IV and V
One independent agent scored the running page, stills and clip. The gate is 8.5 weighted with no category under 8.0.

| Category | Weight | Round 1 | Round 2 | Round 3 |
|---|---:|---:|---:|---:|
| Composition / art direction | 25% | 8.4 | 8.70 | 8.80 |
| Materials / lighting / depth | 20% | 8.7 | 8.70 | 8.80 |
| Motion / transitions | 20% | 8.3 | 8.45 | 8.60 |
| VFX originality / craft | 15% | 8.4 | 8.60 | 8.65 |
| Typography / readability / interaction | 15% | 8.4 | 8.65 | 8.60 |
| Narrative coherence | 5% | 8.7 | 8.75 | 8.80 |
| **Weighted** | | **8.455** | **8.63** | **8.71** |

Chapter IV alone scored 8.77 and Chapter V 8.65 in round 3. After it the last second of the doorway, the size of the instruments in the overview, the chart's place at 1440x900 and the columns of the credentials were changed, all in answer to that review. **Those changes were tested but not scored**; they are to be looked at again together with Chapter VI. The owner approved Chapters IV and V on 2026-12-27 (ADR 045).

### Evidence
Kept locally and git-ignored; reproduce with the commands shown.

| What | Path | Command |
|---|---|---|
| Stills, Chapters I to V, both sizes | `artifacts/qa/p02/*.png` | `INCURSION_QA_LABEL=p02 npm run test:visual` |
| Clip, 34 s at 1080p30, from the end of III to the start of VI | `artifacts/qa/p02/chapters-4-5.mp4` | `node scripts/clip.mjs --out artifacts/qa/p02/chapters-4-5.mp4 --seconds 34 --from 2.95 --to 5.17` |
| Frame pacing and GPU time | `artifacts/qa/p02/perf.txt` | `node scripts/perf.mjs --size 2560x1440 --seconds 60 --runs 3 --from 0 --to 5.2` |
| Text contrast | `artifacts/qa/p02/contrast-*.txt` | `node scripts/contrast.mjs --size 1920x1080 artifacts:0.5 chronicles:0.9 ...` |

The clip is rendered offline frame by frame: it proves the picture and the motion, not the frame rate.

### Defects found and fixed on the way
- **Chart behind "Education" at 16:9** and a fold that fell apart halfway: both failed round 1. The copy now keeps one column, and the doorway builds in three steps (ADR 040, 043).
- **Corridor dissolved before the camera reached it.** It was painted on one flat plane; it is now a box the camera enters.
- **Door never whole while lit.** The bronze now finishes before the light opens.
- **Relics bunched up and crossed one another when leaving.** Each has its own departure and path; a unit test keeps them apart on a wide screen.
- **Relics missed their stars at the end of the path**, because a shared axis vector was overwritten. Fixed, with a test.
- **White flash on Apex and flat beige faces** from an unlimited highlight. Highlights now have a soft limit.
- **Glowing cracks behind the last step of Chapter III** as the camera left. The seam now dims on the way out.
- **Phones: one line at 3.69:1** (390 px) and 4.09:1 (360 px) against the light of the doorway. On narrow screens the light now waits until the copy has passed.
- **The passage ended in a fade and a blocky mist** (round 3). The bright end now comes to meet the camera and its cloud spreads over the frame.
- **Small overlaps** (round 3): the lowest instrument against the lists at 1440x900, two touching instruments, a long certificate title against its issuer.
- **Tablets: two years at 4.1:1 and 4.5:1** behind a gilded edge of the door, caused by the faster passage. Its light is now dimmed in narrow frames.
- **Doorway half built on narrow screens**, because dimming a relic also held back its assembly. The two are now separate.

### Incidents
- **Browser tab crash, not explained.** One build with a missing import (fixed) crashed the tab in two consecutive loads. Seven more loads of the same build fell back to the still as intended. Not seen since.
- **The project drive disconnected at 13:58** (external USB drive, the same reset is in the Windows log for 2026-12-25). After it was reconnected, 200 of 201 source files matched a copy taken from the dev server's memory, the other differs only because the server merges stylesheets, `git fsck` was clean and all unit tests passed. Nothing was lost. All work is still uncommitted on that one drive.

### Open defects
All minor; none blocks reading or navigation.

- **2560x1440: the left post of the door** passes behind "Universitas Islam As-Syafi'iyah" for a moment. Lowest contrast 6.65:1.
- **Faint red glow of the core** behind the first entries of Chapter IV as it arrives. Legible; kept as embers in the rock.
- **Family Agent** passes dimly behind the end of the title "The Chronicles" at 1440x900.
- **Matters of taste from the review:** the second instrument's loose parts, the fourth lit node standing above the line being read, relics hard to notice among the rocks on arrival.
- **Hitches of 50 to 83 ms** now and then, cause not found; for Q02.
- **From the entries below, still open:** strand edges at the breach, gate over the chapter rail, no motion blur, the opening still on narrow windows, the `THREE.Clock` warning, Vitest and lowercase drive letters, little GPU headroom at 1440p in the hero, stepped ring edges, crumbling near the title of Chapter III, three similar shards at the end of II.

### Not verified
- Everything listed under "Not verified" in the two entries below still holds: GitHub CI, Firefox, Safari, real touch devices, screen readers, other graphics cards, displays above 60 Hz.
- Chapters IV and V on phones and tablets were captured and measured for contrast in emulation, but not scored.

### Handoff
P01 and P02 were approved by the owner on 2026-12-27 (ADR 045). Next: G01 (gallery, Chapter VI) and G02 (gateway, Chapter VII).

## 2026-12-27 — Phase 3: Chapters II and III, integration of I to III (tasks C01 to C03)

- Agent: Claude Code (lead/integrator; one agent built the split world, one independent agent reviewed)
- Branch: `redesign/incursion`, from `7b554ab` (same as `master`). Nothing committed, pushed or deployed.
- Owner input at the start: hero approved, open content questions answered (ADR 025, 026).
- Scope: the owner's content decisions; the 3D scenes of Chapter II (The Architect) and Chapter III (The Disruptor); both transitions. Chapters IV to VII still have finished content on **a deep-space backdrop only**.

### What was built
- **Chapter II:** a second look at the blue world, circled by an engraved dial and a great ring. The dial turns to the sign of the capability being read; the same sign stands beside its entry in the page. At the end the rings crack and break.
- **Chapter III:** the pieces drift into the light of a world split open to its molten core, circled by a ring still being torn apart. The camera ends by climbing out over the open rift.
- **Shared code:** both worlds are now effects used by several chapters (ADR 027), and a new kit builds rings that can break (ADR 028).

### Test machine
As in the entry below.

### Results
| Check | Result |
|---|---|
| Typecheck, lint | Exit 0 |
| Unit tests | 110 of 110. New: camera composition and clearance, the unchanged hero flight, signs, ring pieces, light on the wreckage |
| Browser tests on the production build | 26 of 26 (16 content, 1 software rendering, 9 stage) |
| Deterministic stills, Chapters I to III, 1920x1080 and 2560x1440 | 2 of 2 pass, 30 stills |
| Approved hero | Four of seven stills identical (no pixel differs by more than 1 of 255). The last three differ only where the next world now shows through the gap |
| Frame pacing, 3 runs of 60 s per size, Chapter I to the start of IV and back, pointer moving | 60 fps in all six. Frame interval median 16.7 ms, p95 16.8 ms in every run (target 22 ms or less). One 67 ms hitch in one 1440p run, nothing over 34 ms in the other five, no long tasks. GPU time per frame, 1440p: median 10.0 / 10.3 / 10.4 ms, p95 17.9 / 18.0 / 17.8 ms. 1080p: median 8.5 / 8.7 / 8.7 ms, p95 17.4 / 17.2 / 17.1 ms |
| Text contrast on composited screenshots | 1920x1080, 2560x1440 and 1440x900, 18 scroll positions each: no line below its threshold. Lowest 5th percentile 6.04:1 |
| Build | 5.3 MB in all; the 3D chunk is 1.29 MB (370 kB gzip) |

**Reading the GPU times.** The hero shows higher times here than in the entry below (about 16 instead of 14 ms at 1440p, 15.5 instead of 12 ms at 1080p), although its picture is the same. Its draw work is identical with and without the new chapters: 56 to 65 draw calls and 10.6 million vertices per frame up to story 0.8. The card was seen running at about 1.5 GHz and 55 W: at a capped 60 fps it slows down until it only just keeps up. With the cap off (`scripts/perf.mjs --uncapped`, one short run per size, only 66 and 91 GPU samples) the hero needed about 12 to 13 ms at 1440p and 7 to 9 ms at 1080p, Chapter II about 1.5 to 3.5 ms, and Chapter III about 2.5 to 9 ms.

### Visual scorecard, Chapters I to III
One independent agent scored the work in five rounds: the running page, stills and clip in rounds 1 to 3, the saved stills and clip only in rounds 4 and 5. The gate is 8.5 weighted with no category under 8.0. Chapter I was looked at from the breach on, not scored again from the start. The owner approved Chapters II and III on 2026-12-27, after this entry was written (ADR 035).

| Category | Weight | Round 1 | Round 2 | Round 3 | Round 4 | Round 5 |
|---|---:|---:|---:|---:|---:|---:|
| Composition / art direction | 25% | 8.5 | 8.6 | 8.7 | 8.4 | 8.7 |
| Materials / lighting / depth | 20% | 8.2 | 8.3 | 8.4 | 8.4 | 8.6 |
| Motion / transitions | 20% | 8.6 | 8.7 | 8.6 | 8.5 | 8.7 |
| VFX originality / craft | 15% | 8.3 | 8.4 | 8.3 | 8.2 | 8.5 |
| Typography / readability / interaction | 15% | 8.4 | 8.5 | 8.6 | 8.4 | 8.6 |
| Narrative coherence | 5% | 9.0 | 9.0 | 9.0 | 8.8 | 9.0 |
| **Weighted** | | **8.44** | **8.54** | **8.56** | **8.41** | **8.65** |

Round 5 scored the build described here; nothing was changed after it. Round 4 failed because pieces burnt away in bright orange behind the copy; that was removed. One reviewer, and a margin of 0.15, is still "at the bar", not "well above it".

### Evidence
Kept locally and git-ignored; reproduce with the commands shown.

| What | Path | Command |
|---|---|---|
| Stills, Chapters I to III, both sizes | `artifacts/qa/c03/*.png` | `INCURSION_QA_LABEL=c03 npm run test:visual` |
| Clip, 26 s at 1080p30, from the breach to the start of IV | `artifacts/qa/c03/chapters-2-3.mp4` | `node scripts/clip.mjs --out artifacts/qa/c03/chapters-2-3.mp4 --seconds 26 --from 0.84 --to 3.3` |
| Frame pacing and GPU time | `artifacts/qa/c03/perf.txt` | `node scripts/perf.mjs --size 2560x1440 --seconds 60 --runs 3 --from 0 --to 3.3` |
| GPU time without the frame cap | `artifacts/qa/c03/perf-uncapped.txt` | the same with `--seconds 24 --runs 1 --uncapped` |
| Text contrast | `artifacts/qa/c03/contrast-*.txt` | `node scripts/contrast.mjs --size 1920x1080 architect:0.5 disruptor:0.6 ...` |

The clip is rendered offline frame by frame: it proves the picture and the motion, not the frame rate.

### Defects found and fixed on the way
- **Hero stall:** returning to the hero froze the page for about 180 ms the first time. This was the "one slow frame" left open in the entry below. Chrome had thrown away the fully transparent copy and had to paint it again (ADR 032).
- **Chapter III stall:** 50 to 70 ms when its four steps slid in together. Blocks now only fade (ADR 032).
- **Hero flight:** a new camera key bent the end of the approved shot. It is now identical again and guarded by a test (ADR 030).
- **Breaking ring:** loose pieces read as wooden boards, then as marble; they are now one dark bronze with gold inlay (ADR 033).
- **Vanishing pieces:** they shrank to nothing in plain sight, then burnt too brightly. They now pass the camera at a distance and leftovers crumble darkly (ADR 033).
- **Stray fragment early in Chapter IV:** pieces of the torn ring that had never come loose were left hanging. They now crumble with the rest.
- **Copy dimmed below 1600 px** by the shade behind the chapter rail (ADR 034).
- **Pop-ins:** worlds and wreckage now switch on and off out of sight, also at 21:9 (ADR 031).
- **Molten core:** white specks in the hottest veins, from detail finer than a pixel.
- **Labels in Chapter III** fell to 3.15:1 at 1440 px while the shade was being tuned; found by the contrast tool and fixed.
- **A flaky browser test** (Home and End) listened before the page had finished loading. 60 of 60 since the fix.

### Open defects
All minor; none blocks reading or navigation.

- **Crumbling near the title of Chapter III:** one piece still dissolves above and to the right of it for about a third of a second (clip 14.0 to 14.4 s), leaving thin red outlines at the end.
- **Three similar shards stack in a column** left of the copy as Chapter II ends (clip 11.95 to 12.1 s); it looks slightly arranged. One of them has a faint grey smudge.
- **Occasional hitches of 50 to 67 ms** while scrolling: one in the six 60-second runs, and in two of four extra faster passes, there on the way back up through the hero. Never twice at one place, and under the 100 ms limit of QUALITY.md. Cause not found; for Q02.
- **Pieces and the torn ring pass behind copy** in both chapters. The text stays legible (see contrast).
- **Ring edges** are slightly stepped at a distance, and the walls of the split world are a little regular.
- **After the exit from Chapter III** there is only sky until Chapter IV has its scene.
- **From the entry below, still open:** strand edges at the breach, gate over the chapter rail, no motion blur, the opening still on narrow windows, the `THREE.Clock` warning, Vitest and lowercase drive letters, little GPU headroom at 1440p. **Closed:** the slow frame on returning to the hero.

### Not verified
- Everything listed under "Not verified" in the entry below still holds: GitHub CI, Firefox, Safari, real touch devices, screen readers, other graphics cards, displays above 60 Hz.
- Chapters II and III on phones were captured in emulation but not scored.
- The contrast tool compares the declared text colour with the scene behind it. It cannot see an element that dims the text itself.

### Handoff
C01 to C03 were approved by the owner on 2026-12-27 (ADR 035). Next: P01 (project relics, Chapter IV) and P02 (career constellation, Chapter V). At release, the direct URLs of the five withdrawn portraits will stop working (ADR 025).

## 2026-12-26/27 — Phases 0 to 2: discovery, foundation, Chapter I (tasks D01 to H05)

- Agent: Claude Code (lead/integrator with specialist and review agents)
- Branch: `redesign/incursion`, from `7b554ab` (same as `master`). Nothing committed, pushed or deployed.
- Scope: repository audit, application foundation, all portfolio content, and the hero as a complete vertical slice. Chapters II to VII have finished content but **only a deep-space backdrop, not their own scenes** (ADR 016).

### Test machine
Windows 11 Pro, Intel i5-12400F, NVIDIA RTX 5060 (driver 32.0.16.2140), Chrome 159.0.8154.113 headless with hardware acceleration (`--use-angle=d3d11`), Node 24.15.0. Frame pacing is capped at 60 Hz by the headless compositor.

### Results
| Check | Result |
|---|---|
| Clean copy: `npm ci`, typecheck, lint, unit tests, build | All exit 0. 102 of 102 unit tests. Repeated clean build is byte-identical to `dist/` |
| `npm audit` | 0 vulnerabilities in 230 packages |
| Browser tests on the production build (`content`, `software`, `stage`) | 25 of 25 pass in one run (15 content, 1 software rendering, 9 stage) |
| Deterministic hero stills (`visual`) | 2 of 2 pass, 14 stills |
| Frame pacing, 3 runs of 60 s each per size, scrolling the hero and into Chapter II and back with the pointer moving | 60 fps in all six. 1440p: median 16.7 ms, p95 16.9 ms in every run; GPU time median 13.1 / 13.0 / 12.8 ms, p95 17.2 / 16.6 / 16.6 ms. 1080p: median 16.7 ms, p95 16.9 ms in every run; GPU median 10.4 / 10.6 / 10.5 ms, p95 14.0 / 13.8 / 13.6 ms. Slowest single frame 33.4 ms, no stalls, no long tasks. Target is p95 of 22 ms or less |
| Text contrast, measured on composited screenshots, 5 viewports, up to 10 scroll positions each | Lowest 5th percentile 4.60:1 (Email link, 1440x900). With keyboard focus held through the flight: 6.56:1. Chapter numeral behind the passing gate: 5.19:1 |
| Opening dissolve, 1920x945, 1920x1080, 2560x1440 | No doubled outlines |
| Requests to other origins while loading and running | None |
| Public links in the copy | All answer 200 except `github.com/novandi18/securi-report` (404), which the site therefore does not link |
| CV | Same URL and same SHA-256 as on `master` |
| Transfer size of the build | 7.4 MB in all, including artwork and the CV. Under the provisional 15 MB for the first scene |

### Visual scorecard
Scored by independent review agents on the running production page, the stills and the clip, not by the author of the work. The gate is 8.5 weighted with no category under 8.0. The owner approved the hero on 2026-12-27, after this entry was written (ADR 026).

| Category | Weight | Round 1 | Round 2 | Round 3 |
|---|---:|---:|---:|---:|
| Composition / art direction | 25% | 8.3 | 8.7 | 8.8 |
| Materials / lighting / depth | 20% | 7.8 | 8.4 | 8.5 |
| Motion / transitions | 20% | 7.2 | 8.2 | 8.5 |
| VFX originality / craft | 15% | 8.1 | 8.3 | 8.4 |
| Typography / readability / interaction | 15% | 8.2 | 8.6 | 8.6 |
| Narrative coherence | 5% | 7.9 | 8.4 | 8.4 |
| **Weighted** | | **7.9** | **8.45** | **8.57** |

Round 3 passes, by 0.07: less than two reviewers would normally differ by, so read it as "at the bar", not "well above it".

The build scored in round 3 was changed once more afterwards, only to act on that review: the gate's fine scale line restored and its edges softened, blunt and stray strands in the breach made to taper, and more shade behind the chapter numerals. These were checked by the author against the same frames and by the full test suite, **but not re-scored**.

### Evidence
Kept locally and git-ignored; reproduce with the commands shown.

| What | Path | Command |
|---|---|---|
| Hero stills, real page, seven scroll beats at 1920x1080 and 2560x1440 | `artifacts/qa/h05/incursion-*.png` | `INCURSION_QA_LABEL=h05 npm run test:visual` |
| Walkthrough, 32 s at 1080p30 | `artifacts/qa/h05/walkthrough.mp4` | `node scripts/clip.mjs --out artifacts/qa/h05/walkthrough.mp4` |
| Frame pacing and GPU time | `artifacts/qa/h05/perf.txt` | `node scripts/perf.mjs --size 2560x1440 --seconds 60 --runs 3 --to 1.2` |

The clip is rendered offline frame by frame: it proves the picture and the motion, not the frame rate.

### Defects found and fixed on the way
Reasons and alternatives for the larger ones are in ADRs 010 to 024.

- **Breach pacing:** the breach took 8% of the scroll and was over in one flick. The hero now runs on a pacing curve.
- **Jumps:** the main button, and later the Home key, flew the camera through the whole hero. Both now cut.
- **Close-range detail:** clouds, crust and plasma fell apart in the fly-through. They now carry their own near-field detail.
- **Seam:** strands bent into hooks or ended in blunt stumps, and sparks read as scattered needles. They now follow one shared current and taper.
- **Camera path:** five box-shaped crust pieces were removed from it.
- **Edges:** stepped outlines on the gold ring and on far clouds.
- **Opening:** the still and the live scene did not line up, so the dissolve showed two of everything.
- **Stalls:** three hitches of 60 to 250 ms from CSS effects used for the first time mid-scroll.
- **Failure paths:** emulated WebGL froze the tab; a rejected shader kept 788 MB of textures alive; a context lost at the first shader never came back.
- **Page:** focus slipped behind the chapter index; hero text held by keyboard focus was unreadable over the breach (1.9:1); the chapter rail covered the motion switch; one chapter numeral dropped to 3.8:1 as the gate passed behind it; a hash change just after loading was undone.

### Open defects
- **Strand edges against rock** are slightly jagged at the breach, and one thin shard is sunk into a plate in the passage. Minor.
- **Gate over the chapter rail:** for a moment two gold lines run through the chapter label. It stays readable (5.2:1 or better).
- **Exit from the hero:** the sky moves only a few pixels, so it still reads as nearly still.
- **No motion blur** on fast camera moves, and planet detail softens at the closest point. Suggestions, not defects.
- **One slow frame** (about 170 to 183 ms), seen now and then when returning to the hero from the far end of the page. Not reproduced on demand; for Q02. *Found and fixed in the entry above (ADR 032).*
- **Still versus live scene:** a slight mismatch in the opening dissolve on windows narrower than 16:9.
- **Console:** React Three Fiber logs a deprecation warning for `THREE.Clock`. Harmless; waits for an upstream release.
- **Vitest on Windows** fails to load if started from a path with a lowercase drive letter (`d:`). Start it from `D:`.
- **Little GPU headroom at 1440p:** the heaviest 5% of frames need about as long as a 60 Hz frame lasts. Later chapters must not add to the hero's own cost.


### Not verified
- The CI workflow has never run on GitHub (nothing is pushed). Its steps pass locally.
- Firefox, Safari, a real phone or tablet, a real screen reader and Windows contrast themes. Touch layouts and forced colours were checked in Chrome's emulation only.
- Other graphics cards, and displays above 60 Hz.
- The exact GitHub Pages source setting (needs an authenticated session).

### Handoff
Closed: the owner approved H05 and answered the open questions, listed with their answers in [INVENTORY.md](INVENTORY.md). C01 to C03 followed in the entry above.

## Session template
- Date / agent / task ID:
- Branch and commit / working tree:
- Scope and changes:
- Commands executed and actual outputs/exit codes:
- Browser/GPU/driver/resolution/refresh rate (if relevant):
- Visual evidence (path, seed, chapter progress, before/after):
- QA scorecard and measured metrics (or UNVERIFIED with reason):
- Asset IDs / decisions changed:
- Defects and blockers:
- Handoff and next unblocked task:

## Release evidence record
Candidate commit, approved content/assets, visual review score and reviewer, actual GPU runs, tests, build size, workflow run, owner approval, production commit/URL, smoke results, rollback commit. Leave blank until evidence exists.
