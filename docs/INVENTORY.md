# Legacy inventory and migration map

Audited 2026-12-26 from commit `7b554ab` (`master`), which is also the latest `github-pages` deployment (2026-07-17). The repository serves Pages from `master`; the settings API is not readable without authentication, so the exact Pages source setting is unconfirmed. Recover any legacy file with `git show 7b554ab:<path>`.

## Files

| Legacy path | Destination | Status |
|---|---|---|
| `assets/images/cv/cv.pdf` | `public/assets/images/cv/cv.pdf` (same public URL) | Moved, SHA-256 identical |
| `assets/images/portofolio/`: `thecoastoftears.png`, `quietgirl.png`, `hijab.jpg` | `public/assets/images/portofolio/*` (same public URLs) | Moved, SHA-256 identical |
| `assets/images/portofolio/`: `andreasperreira.jpg`, `minamihamabe.jpg`, `minamihamabetopi.jpg`, `twentyonepilots.jpg`, `yoona.jpg` | None | Not published: portraits of public figures, withdrawn by the owner on 2026-12-27 (ADR 025). Recover from `7b554ab` |
| `assets/images/icons/favicon.png` (owner portrait, 1.1 MB) | `public/assets/images/icons/favicon.png` (same public URL) | Moved, SHA-256 identical; no longer loaded, replaced by `favicon.svg` |
| `index.html`, `assets/css`, `assets/js` | Rewritten under `src/` | Removed on this branch only |
| Google Analytics `G-4HZX8JFPDT`, Microsoft Clarity `hy1h2q85ik` | Not migrated (ADR 007) | Owner may override |
| unpkg Feather Icons, jsDelivr Three.js | Replaced by bundled dependencies | No external runtime requests |

## Legacy anchors

`#home` -> Incursion, `#about` -> Architect, `#projects` -> Artifacts, `#experience` -> Chronicles, `#portofolio` -> Genesis, `#connect` -> Gateway. Implemented as real anchor targets, so they work without JavaScript.

## Public links (checked 2026-12-26)

| Link | Result |
|---|---|
| github.com/novandi18, /reflect-android, /family-agent, /apex, /journey | 200 |
| github.com/novandi18/snap-share | 200 (checked 2026-12-27) |
| github.com/novandi18/securi-report | **404**: private, renamed or removed. Not linked; the project is no longer shown. |
| instagram.com/novan_r18, linkedin.com/in/novandi-ramadhan | 200 (content behind sign-in not verified) |

## Facts that needed the owner (all answered 2026-12-27, ADR 025)

1. **BNI title.** The site says "Software Developer"; the CV says "Low Code Developer ... via PT. Suwadharma Duta Data". **Answer:** Low Code Developer at PT Bank Negara Indonesia Tbk. The CV's "via" detail stays.
2. **Securi Report.** The public repository link is dead. **Answer:** replaced by Snap Share. The CV's mention of Securi Report as internal work at DefendIT360 stays in the experience list.
3. **Family Agent** was labelled "Mobile"; the repository is a Python multi-agent system. Corrected.
4. **Artwork rights.** All eight pieces are signed by the owner: seven with `novan_r18`, the first Minami Hamabe piece with a pen-nib mark reading "NOVANDI". Several portray public figures. **Answer:** stop showing those; three pieces remain.
5. **Dropped claims.** "3+ years development", "5+ years vector art" and "trusted by professional security teams" are time-sensitive or unverifiable and were not carried over. **Answer:** fine, together with leaving analytics out.
6. **CV privacy.** The published PDF contains a phone number and street address. The site does not surface them, but the file itself is public. **Answer:** keep the file as it is.
