# Content strategy and migration

## Positioning
Site language: English for the initial release (consistent with existing site and international professional audience). Human-readable labels accompany poetic chapter names. Suggested headline: **I build worlds. I break systems.** Subhead: **Software Developer · Offensive Security Consultant**. Proposed supporting copy: “I design and engineer digital products, then examine them with an adversarial mindset. My work connects software engineering, mobile development, and authorized offensive security.” Owner review required before publication. Do not imply unauthorized attacks or exaggerate expertise.

## Existing source inventory (observed from master/index.html; re-check before migration)
- Identity: Novandi Ramadhan; Software Developer / Offensive Security Consultant; current employer presented as PT DefendIT360; previous core banking work at BNI; GPA 3.83. Existing site includes development and vector-art experience counts; verify dates before reusing or omit time-sensitive metrics.
- Projects shown: Securi Report, Reflect, Family Agent, Apex, Journey. Verify all descriptions, roles, permissions and URLs in current HTML/assets. Do not replace with imagined projects. Additional projects may be added only after owner supplies or approves public evidence.
- Experience headings: Offensive Consultant, Software Developer, External Reviewer / Android Developer. Preserve exact organizations and date ranges from source once validated. Do not infer certifications from titles.
- Existing vector art: The Coast Of Tears, Andreas Perreira, The Quiet Girl, Minami Hamabe (multiple pieces), Twenty One Pilots, Lim Yoona, Hijab. Use unique identifiers even when titles repeat; verify asset mapping and rights to display each piece. Do not imply rights over referenced celebrities or source photographs.
- Existing direct links and CV (`assets/images/cv/cv.pdf` in observed source); inventory exact targets, ensure no broken links, do not expose private contact information not already public/approved. Verify link behavior; retain old public CV path or serve an identical public alias if moved.
- Legacy anchors: `#home`, `#connect`, `#portofolio` (existing spelling), `#projects`, `#experience`, `#about`. Keep a documented compatibility map: home→home, connect→gateway, portofolio→genesis, projects→artifacts, experience→chronicles, about→architect (or approved dedicated summary). Legacy links must resolve on initial load and hash changes.

## Chapter copy briefs
| Chapter | Heading / label | Narrative purpose | Primary action |
|---|---|---|---|
| Incursion | Novandi Ramadhan / Introduction | Identity and value proposition, no long biography above fold | Explore work; CV |
| Architect | Creation / Engineering | Full-stack, mobile, AI and systems skills as verified capability groups | View projects |
| Disruptor | Disruption / Offensive security | Authorized testing approach, technical domains, confidentiality | View relevant work/contact |
| Artifacts | Selected work / Projects | Meaningful case studies, no fictitious numbers | Read case study / verified link |
| Chronicles | Professional journey / Experience | Timeline with real roles, education, verified certifications | CV |
| Genesis | Vector art / Creative portfolio | Visual craft and existing artworks | Open gallery |
| Gateway | Contact / Connect | Plain contact links, social profiles, CV | Email / GitHub / LinkedIn if verified |

## Typed content and proof rules
Use a canonical `src/content/` data source. Suggested project fields: id, title, summary, role, problem, solution, technologies, outcome (optional, verified), visibility (`public`/`restricted`), links (optional), media (optional with alt and ledger id). Experience fields: id, title, organization, start, end (or present), responsibilities, verified public highlights. Art fields: id, title, src, alt, credits, rights, date optional. All text in DOM, not baked into canvas textures. No fake statistics, testimonials, certifications, GitHub stars, CV links, client logos or confidential screenshots. Restricted projects can use an approved generic description, not invented synthetic metrics.

## Migration checklist
Before replacement, create a source-to-new inventory with file paths, destination and status. Save only the approved public assets, not a second complete legacy app in production. Preserve source history through git. Review factual copy with owner. Compare current and new CV downloads and social links. Confirm image alt and filenames. Validate legacy anchors. Existing analytics scripts (Google Analytics, Microsoft Clarity) are not migrated by default; see SECURITY and DECISIONS. Build metadata: descriptive title, summary, canonical domain, OG image (approved original still), favicon, robots and sitemap; no search-engine blocking on production. Use static initial identity and primary links if JS disabled.
