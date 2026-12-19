# Asset and license tracker

Rule: every model, texture, sound, font and library used here is listed with its source and license.
Only CC0 / permissive licenses are allowed. Nothing is copied from any other portfolio, template or paid product.

## Created in this project (original work)
| Item | Type | Source | License |
| --- | --- | --- | --- |
| Rally-jeep, valley, landmarks, animated townsfolk, vegetation, beacon, lift and track | Models | Procedural meshes, instanced foliage and batched geometry in `src/game/` and `src/game/district/` | Own work |
| Grass blades and rain streaks | Procedural | `src/game/Grass.tsx`, `src/game/Sky.tsx` | Own work |
| AAYAN DESAI block lettering | Model | Hand-drawn polygon outlines in `src/game/PlazaLetters.tsx` | Own work |
| HUD icons | SVG | `src/ui/Icon.tsx` | Own work |
| Sky, clouds, beams, particles | Shaders / procedural | Written in this repo | Own work |
| Music, engine and effect sounds | Audio | Synthesised live with the Web Audio API (`src/audio.ts`) | Own work |
| World layout, track layout, lore, UI design | Design | Original to this project | Own work |
| Content text | Copy | Written for this project from the owner's own CV facts | Own work |
| `public/resume.pdf` | Document | Owner's own resume | Own work |

## Third-party libraries
| Library | License |
| --- | --- |
| react, react-dom | MIT |
| three | MIT |
| @react-three/fiber, @react-three/drei, @react-three/postprocessing | MIT |
| postprocessing | Zlib |
| zustand | MIT |
| gsap | GSAP Standard "no charge" license (free for this use) |
| Baloo 2, DM Sans (Google Fonts) | SIL Open Font License 1.1 |

## Model sourcing — 2026-12-17
The Kenney Nature Kit download site was unreachable during implementation. No third-party GLB, texture pack, or character rig was imported. There are no glTF files to compress. The valley uses shared vertex buffers, culling tiles, batched meshes and instancing instead.

## Official unmodified brand marks (`public/logos/`)
Loaded unmodified as local SVGs into one shared atlas plaque mesh (`src/game/LogoPlaques.tsx`); trademark rights remain with their respective owners.
| File | Source |
| --- | --- |
| `github.svg`, `n8n.svg`, `typescript.svg`, `react.svg`, `python.svg`, `google.svg`, `meta.svg` | `cdn.jsdelivr.net/npm/simple-icons@latest/icons/` |
| `linkedin.svg`, `playwright.svg`, `azure.svg` | `cdn.jsdelivr.net/gh/devicons/devicon@latest/icons/` |

## Optional CC0 packs (not used yet)
If external models are added later, log them here BEFORE committing:
`name | author | URL | license (must be CC0) | date added`
Suggested sources: Kenney.nl, Quaternius, Poly Haven.
