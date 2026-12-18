# Sky Courier

Drive through Lantern Valley or open the portfolio directly from the start screen. Deliver to Projects, About, Skills, Education, Contact, Resume and Experience to activate the beacon, observatory and Sky Lift. Drive onto the lift beside the plaza to start a two-lap time trial.

## Run

Use Node 22.12+ and npm. From this directory run `npm ci`, then `npm run dev`. `npm run build` type-checks and builds `dist/`; use `npm run preview` to check the production build. Serve from the site root. No API keys are needed.

## Controls

- Keyboard: WASD or arrows, hold Shift for unlimited turbo, Space to jump, R to recover. T advances the lighting preset; Y toggles rain.
- Touch: steer on the left; gas, brake, jump and hold TURBO on the right.
- Standard gamepad: left stick, RT/A accelerate, LT/B brake, X jump, hold Y/RB for turbo, Back reset.

## Project guide

- `src/content.ts` and `public/resume.pdf`: review personal details and links before publishing. NPC dialogue is scripted; AI chat has no provider configured.
- `src/game/roads.ts` is the road network used by terrain height, paint, the minimap and prop placement. `npm run check:roads` fails if a prop sits on a road or a grade exceeds 14%.
- `src/game/terrainData.ts`, `Terrain.tsx`, `worldData.ts` and `surfaces.ts`: shared ground heights, roads, pads and collisions. Internal island IDs remain for save compatibility.
- `src/game/World.tsx`, `Islands.tsx` and `district/`: delivery interactions, landmarks, characters and lift. `carPhysics.ts` runs the arcade simulation. `raceControl.ts` manages checkpoints, timing and local ghost recording.
- `src/store.ts`: preferences and progress in browser storage under a versioned schema. A corrupt or newer save is copied to `.bak` and replaced. `GAMEPLAY_REV` in `src/persistence/gameplay.ts` is currently 3. Bump it when handling, road shape or the boundary changes; that drops the ghost and best laps and keeps achievements and visited districts.
- `src/Scene.tsx`: Low reduces vegetation and effects; Medium enables dynamic shadows; High adds ambient occlusion and bloom. In development `window.__perf` reports FPS, draw calls, triangles and pixel ratio. Open `?perf` on a phone for a real device sample; desktop numbers below are not phone FPS.
- UI locks follow one order: failure, lost context, loader, rotate, ready, paused, expanded journal, race results, garage, achievements, fast travel, valley map, then the driving kiosk. M opens the valley map. Esc closes the top layer.

## Development log

- `9b55311`: original sky-island prototype, driving, timed circuit, portfolio and procedural audio.
- 2026-12-17: replaced floating portfolio islands with a connected valley, added two districts, rebuilt car and landmarks, added interactive lettering, changed controls and widened the aerial circuit. The models, lettering and layouts were authored here without importing the reference template or its derivatives. See `ASSETS.md` for sources.
- 2026-12-19: roads follow the meadow within a 14% grade, grass bends under the car, the plaza letters fall in a chain, rain is drawn as streaks, and the car gained a spare wheel, roll bar and roof rack. Remaining art gaps are listed in `qa/art-debt.md`.

## Regression checks

Start in a fresh browser profile. Check direct navigation without driving, then drive through the name, jump, hold and release turbo, and switch graphics settings. Check trees retain foliage, night signage is legible and delivery beams fade close to the car. Try the Skills ramp at normal and boosted speed. Visit seven districts, check lift access, hold turbo over a cyan circuit pad for a pink speed stack, race twice to check the ghost, and return to the valley. Repeat touch driving in portrait and landscape.

Short local browser samples at the plaza: Medium desktop 69 FPS, Low touch emulation about 60 FPS in both orientations with one active game. These are not physical phone benchmarks or guarantees for the full course.
