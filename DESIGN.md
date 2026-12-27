# Art direction — INCURSION: The Arcane Universe

Status: approved concept direction; exact production shots require visual review. All values below are starting art-direction targets, not measured results.

## Creative brief
Two worlds converge: Creation (engineering, AI, mobile, systems) and Disruption (authorized offensive security, reverse engineering, adversarial thinking). The convergence reveals a person whose discipline is both building and understanding how systems break. The design is a cinematic narrative, not a literal portrayal of destructive behavior. Use original cosmic-fantasy mythology; do not reproduce branded film/game motifs, logos or copyrighted character designs.

Mood: vast scale, quiet menace, controlled wonder, precise geometry, dark matter, luminous energy. Contrast stillness with three or four genuinely spectacular moments. Never fill every pixel with motion. Each chapter has one hero object, a legible text zone and a deliberate camera composition.

## Visual language
| Token | Value | Role |
|---|---|---|
| void | #050509 | Main background / deepest shadow |
| abyss | #10101F | Deep scene surfaces |
| arcane | #7937E8 | Incursion seam and secondary energy |
| violet-light | #BCA0FF | Magic highlights |
| cosmic | #4169EF | Creation world atmosphere |
| gold | #D9AD63 | Glyphs, editorial labels, select highlights |
| fracture | #D75B66 | Disruption accents; restrained |
| astral | #EDE9F6 | Primary text |
| muted | #A9A5BA | Supporting text, test contrast |

Use CSS semantic tokens for UI; scene colors authored in appropriate color space per architecture. Typography: self-host Cinzel (display, sparse) and Space Grotesk (body/UI), subject to license verification and available font files; system fallback. Hero desktop size clamp(48px, 7.5vw, 112px), chapter display 40–76px, body 16–20px, line height 1.5–1.65; use readable 55–70 character text measure. Avoid uppercase body text. Use an 8px spacing grid, 12-column desktop layout, 64–96px page gutters (responsive), 24–32px touch layouts. Text on canvas uses HTML overlay; dim the specific text zone with a subtle local gradient, not a blanket dark layer.

## Entry, navigation and layout
- Initial HTML paints identity and direct CV/contact immediately. While 3D loads, show an intentional still or CSS atmosphere and optional real loading progress (loaded asset progress, not simulated completion). No forced intro or click-to-enter gate. “Enter the Incursion” is a CTA to the next chapter, not a blocker.
- Header: understated identity wordmark, chapter index with Roman numerals + accessible labels, CV action. Persistent but slim; desktop left or top rail; show clear active chapter. Keyboard focus visible. Hash links work via native navigation; do not change browser history on every scroll frame. Use explicit link clicks to navigate; update active chapter state independently.
- Fixed full-viewport canvas below main content; chapter sections are real DOM flow. No scroll trapping or mandatory horizontal scrolling. Main body supports natural scrolling, scrollbars, touch and keyboard. Optional “Quick view” expands a professional summary without playing the sequence; not a graphics quality toggle.
- Project details: real DOM expandable details or accessible dialog with title, problem, role, solution, verified evidence and public link where available. Close by Escape; restore focus. Gallery permits image browsing and credit. No cursor-only controls, no custom cursor replacing system pointer.
- Footer: direct email, verified profiles, CV, credits and optional audio toggle. No distracting badges or fictional status stats.

## Chapter storyboard and cinematography
Progress is normalized locally within each section (0–1); transitions blend between consecutive poses instead of remounting the canvas. Desktop layout reference: 1920×1080 and 2560×1440. Camera FOV values are starting ranges in degrees, shot coordinates expressed relative to subject radius R. Each stage should hold a readable composition long enough to read its copy.

| Chapter / anchor | Composition and motion | Content and interaction | Transition |
|---|---|---|---|
| I — The Incursion / `#home` | Two huge spheres flank the central seam; blue creation left, dark fractured world right; identity in upper-left/central safe zone. FOV 35–45; foreground sparse fragments, distant stars, curved rim light. 0–.25 establish; .25–.7 slow approach; .7–1 seam ignites, one controlled pulse. | Name, real professional roles, short positioning, view work/CV/contact. Pointer subtly shifts dust and camera, never moves text. | Pass through a growing arcane ring; no white flash. |
| II — The Architect / `#architect` | Blue planet and gold rotating concentric geometric circles; camera arcs 10–20° around relic; FOV 38–48. Make lines razor sharp without excessive bloom. | Software, mobile, AI and systems capabilities in a small editorial list; optional selected glyph highlights corresponding domain. | Gold glyph breaks into dark fragments. |
| III — The Disruptor / `#disruptor` | Dark obsidian planet, red-violet fissures and torn orbit; FOV 35–45; reveal depth via parallax. Avoid explosion covering text. | Offensive consulting, authorized VAPT and reverse engineering capabilities; text links open evidence where safe. | Fissure expands into a corridor of relics. |
| IV — The Artifacts / `#artifacts` | Orbit of sculptural project relics, lit one at a time. Camera stable while reading. Unique silhouette per selected project, not seven identical cubes. | Select a project via DOM buttons and optional raycast; open verified case study. Pointer selection optional, keyboard equivalent mandatory. | Relics align into constellation points. |
| V — The Chronicles / `#chronicles` | Layered constellation with connected paths; restrained star parallax, selected node highlighted; text panel remains stationary. | Real experience, education, certifications; timeline order and dates verified. | Constellation folds into gallery threshold. |
| VI — The Genesis / `#genesis` | Cosmic gallery, original art displayed in thin floating frames; neutral lighting around paintings to preserve colors; no warp on the actual artwork. | Vector art gallery from existing source; detail and credits accessible. | Frames orbit out, leaving one ring. |
| VII — The Gateway / `#gateway` | Final gold-violet portal opening against quiet dark space; static text safe zone, gentle energy convection; FOV 40–50. | Contact, social links, CV, optional audio controls; conclude narrative without obstructing actions. | End in a calm seamless loop, no forced replay. |

## Motion direction
- Camera: inertial but responsive, critically damped/lerped with delta time, bounded parallax (start with ≤2° angular shift and ≤0.05R translation). No induced roll by default. Main moves driven by scroll, ambient layers driven by monotonic scene time. Avoid smoothing that lags active navigation excessively.
- UI: opacity and 8–16px travel, typical 180–350ms; chapter reveal 500–800ms only when useful. Text remains available if JS animation fails. Use easing with purposeful acceleration/deceleration, no bouncy SaaS animation. Respect prefers-reduced-motion by disabling nonessential movement, not hiding content.
- Bloom only on emissive details; film grain almost invisible; minimal chromatic aberration reserved for seam pulses, no persistent glitch. Keep blacks dimensional, not crushed. Avoid generic radial gradients replacing material shading.
- Audio optional, muted by default, only starts via explicit action; seamless original/licensed ambient loop with no sudden spikes. Pause when hidden; provide mute and independent volume. Not a release blocker if no licensed audio.

## Visual approval
Before scaling beyond chapters I–III, capture hero stills, transition clip and text-safe compositions. Lead compares against this document and checks composition, focal hierarchy, material detail, lighting, motion polish and readability. If screenshots resemble a generic landing page, redo the art direction before adding content. See QUALITY for scoring. Proposed references for principles only: bruno-simon.com (interaction), lusion.co (GPU craft), activetheory.net (cinematic narrative). Do not copy source, assets or exact layouts.
