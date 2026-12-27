# VFX and shader production specification

## Shared contracts
All effects are original and procedural or use approved authored assets. Use stable seeded RNG, shared time and normalized scene units (planet radius R=1 as authoring unit; scene scales relative). Prefer GPU buffers/instancing, avoid per-frame allocation and CPU updates across thousands of points. Expose artistic controls through typed presets: intensity, frequency, scale, color, speed, seed; clamp finite inputs. Shader conventions: consistent coordinate spaces, resolution in pixels where required, world/normal transforms documented, delta seconds not frames. Support precision and valid GLSL versions per Three material. Compile every variant in a real browser. Avoid GLSL undefined behavior (division by zero, reversed smoothstep edges, unbounded loops, uninitialized values). Use noise helpers shared across effects; do not import duplicate incompatible shader libraries.

## Effect recipes and review gates
| Effect | Implementation direction | Visual acceptance |
|---|---|---|
| Planet surfaces | Sphere geometry with suitable subdivisions; multi-octave noise or licensed maps for albedo, roughness and normals; displaced silhouette only where needed; world-space triplanar or seamless spherical sampling. Directional key plus fill, consistent occlusion and terminator. | Read as massive spheres with detailed terrain at 1440p; no UV seam, pole smearing or flat colored discs. |
| Atmosphere | Separate shell with view-dependent Fresnel and lit-side attenuation; optionally bounded single-scattering approximation. Correct depth/blending; use subtle night-side rim. | Smooth thin atmospheric limb, not a thick neon outline; no glow through planet center. |
| Fracture network | Procedural domain-warped Voronoi/fissure mask with controlled widths; dark crust, emissive depth core, parallax/displacement where visible. Prebaked fractured mesh/debris for silhouettes; no runtime CSG requirement. | Cracks coherent on curvature and irregular, with visible crust depth; no obvious tiled pattern. |
| Incursion seam | Curved sheet/volume with multiscale noise, emissive filament bundles, pulsing flow, bounded depth-aware distortion mask. Two bodies approach along controlled shot, never need physics engine. | Strong focal point, not a flat purple line; worlds still recognizable, edge distortion localized. |
| Arcane circle | Concentric geometry/SDF rings, original geometric glyphs, radial ticks, nested rotating bands at varied speeds. Use analytic antialias with fwidth; selective emissive accents. | Crisp symbols, no clipping or branded glyphs, no excessive ring density. |
| Lightning | Seeded branching polylines/tube strips with temporally coherent endpoints and noise; brief intensity envelope; screen-space thickness or thin tubes as appropriate. | Branches have believable hierarchy and temporal flow; no full-screen strobe. |
| Stars / cosmic dust | Separate depth layers, seeded buffers or instanced billboards; velocity/size variance, subtle pointer influence; depth test and blend appropriate to each layer. | Vast spatial depth, no uniform snowstorm, no star trails stuck to camera. |
| Nebula | Bounded raymarch or layered procedural volumetric-looking noise, transmittance accumulation, early exit, dedicated resolution and optional stable jitter. | Deep structured clouds, no banding, noisy shimmer, obvious rectangular planes or excessive opacity. |
| Debris field | Instanced irregular geometry, variations of scale/rotation and deterministic orbit/velocity; correct depth. | Recognizable fragments, readable silhouette, no mass intersecting text. |
| Portal | Annular signed-distance field, domain-warped angular flow, interior distinct from exterior; depth mask and localized distortion, layered particles and rim. | Clearly dimensional aperture, stable ring, smooth entrance and coherent exit. |
| Lensing / shockwave | Scene-color sampling from composer input, masked radial UV shift with aspect ratio correction and clamped bounds; occlusion/depth where possible, short expanding energy envelope. | Intentional stylized lensing (not physically exact GR); no text distortion, black borders, visible rectangular mask or feedback loop. |
| Project relics | Original sculptural forms with PBR material, emissive signature and subtle orbital motion; selected pose deterministic. | Each relic distinct, active state obvious, readable details, no camera seizure on selection. |

## Starter budgets for prototype (not guaranteed)
Hero planets 128–192 segments where silhouette needs detail; use appropriate indexed topology. 30k–100k dust/star points across layers; 500–2k instanced debris in active hero; only enough for art direction. Initial nebula 48–96 bounded steps on a reduced-resolution target; profile shader GPU cost and adjust with quality review. 2K–4K hero textures where visible, KTX2 for eligible textures and glTF/GLB for authored models. One expensive distortion volume visible at a time unless profiling supports overlap. Avoid multiplying raymarch cost by full-resolution transparent overdraw.

## Mathematical guardrails
Fresnel approximation: `F = F0 + (1-F0) * pow(1-clamp(dot(N,V),0,1),5)` for a Schlick-like term; tune atmosphere separately, not claim physical accuracy. Use normalized vectors and safe epsilon. Raymarch transmittance: `alpha = 1-exp(-density*stepLength)`; accumulate front-to-back and terminate when transmittance is near zero. Radial displacement: compute radius in aspect-correct UV space, multiply by smooth annular mask and bounded intensity, convert back to UV. Never sample the active render target being written. Camera-driven pointer response must be delta-time stable. All random motion deterministic under visual-test mode.

## Development order
1. Lighting and tone mapping test scene, sphere/material studies, star depth.
2. Incursion hero still at 1440p; then scroll and pulse animation. Do not add more effects until still quality passes.
3. Shared glyph, debris and distortion systems; architect/disruptor.
4. Relic selection, constellation, gallery, gateway; reuse shared primitives with distinct silhouettes and palettes.
5. Integrated shot transitions, GPU traces, artifact cleanup and polish.

Use a local development VFX lab (not exposed in production navigation; tree-shake or build-gate debug controls) to tune uniforms, compare presets and reproduce shader bugs. Record before/after screenshots with preset/seed and hardware. No external effect packs without ledger approval.
