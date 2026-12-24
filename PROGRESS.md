# Progress

## Now
**M2 Beauty corner is built, its three weakest points (fur, chimney pots, moss) are fixed, and it is waiting for a person to look at it and ride it.** M1's riding numbers are locked (`tests/locked.test.ts`).

## Next
M3, but only once the look of this corner is approved. It sets the bar for everything else.

## Run it
| Command | What it does |
|---|---|
| `npm run dev` | Play at http://localhost:5173 |
| `npm run dev:phone` | The same, also open to phones on your Wi-Fi |
| `npm test` | Simulation tests |
| `node tools/look.ts <folder> 1280x720 corner overlook` | Quick pictures of any fixed view |
| `node tools/compare.ts <round>` | Our pictures beside the reference photos |
| `node tools/budget.ts` | Draw calls and triangles in view |
| `blender --background --python art/blender/mouse.py` | Rebuilds the mouse (also `props.py`, `textures.py`) |
| `node tools/pack.ts` | Compresses models and textures into `public/` |
| `npm run bot` | 20 bot runs of the test track |
| `node tools/playcheck.ts` | Real key, touch and gamepad events in Chrome (needs `npm run dev`) |
| `node tools/capture.ts m1` | Saves every fixed view and motion strip to `evidence/m1` |
| `node tools/perf.ts` | Frame times for a whole level |
| `node tools/clumsy.ts` | A key-masher, to check falls are always shown first |

Page options: `?track=m1` (the grey M1 track), `?track=surfaces`, `?quality=high`, `low` or `phone`, `?upto=light`, `materials` or `detail`, `?mode=cosy` or `pure`, `?bot=1`, `?webgl`, `?shot=bend`, `?sheet=falling`.

## Decisions
Agreed changes to the spec:
1. Bends depend on speed. A test checks every bend against the tightest turn possible at its speed, plus 20%.
2. The section 4 numbers are kept. Wobbles come from waffle pockets, landings and track edges.
3. Full lean when stopped is 22 degrees and grows to 28 by 3 m/s. It settles near 31 instead of 38.6.
4. The mouse's fear comes from looking 0.9 s ahead, not from a fixed angle.
5. Feet step backwards on the biscuit, because its top moves forward. Planted feet are locked to it exactly.
6. Respawn takes 0.7 s. The old mouse and biscuit keep tumbling in the background.

Chosen while building:
- With no keys held, the biscuit returns to 5 m/s by itself.
- A hop is 0.9 m high. The test gap is 2.5 m.
- Spin fades in the air (`hop.airDamping`), but lean carries through. Without this the mouse could topple mid-hop with no way to save it.
- The bot allows for its own 0.2 s delay when it steers, as people do.

Chosen for M2:
- Everything seen is made by our own scripts: Blender Python for models and textures, shaders for the rest. Nothing was downloaded.
- One unit is about 5 cm of the real world, so bricks and slates are huge beside the mouse.
- Waffle pockets are drawn 0.21 deep, but the ride still feels the locked 0.08. A round rim cannot reach the bottom.
- Fur is 20 thin shells on High. Lower settings use fewer.
- Numbers given to the shader `hash()` must never be negative: it turns them all into 0. That bug gave half the mouse identical hairs.
- Only the far distance blurs. The track stays sharp for 34 m.
- The graphics card builds every material before the ride starts. Without this the first frames froze for up to 250 ms.
- The page opens on the beauty corner.

## M2 measurements
- Mac mini, Apple M6, Chrome without a window: 60 fps, worst 1% 16.8 ms, at 2560x1440 on High with no resolution scaling. Also 60 fps on WebGL 2 at 1080p and on Low at 1080p. Chrome caps those runs at 60. With the cap off, High at 2560x1440 averages 135 fps, worst 1% 15.8 ms. See `evidence/m2/perf.txt`.
- In view: up to 108 draw calls and 1.45 million triangles (limits 300 and 1.5 million). Shadow and shade passes bring the total to 4.4 million.
- Whole build: 20.3 MB (limit 25 MB). `du` shows more because it counts disk blocks.
- Bot: 20 of 20 on the corner and 20 of 20 on the M1 track, no falls.

## Known limits
- Triangles in view are only 3% under the limit, so M3 needs simpler versions of distant things.
- Remaining differences from the photos are listed in `art/COMPARISONS.md`.
- In key-mashing tests about 0.4% of `classic` falls give less than 0.5 s of warning. The shortest is 0.40 s.
- S-bends of radius 6 at 6 to 7 m/s and radius 8 at 7 m/s are left out of the 1.1 m test. They sit at or past the tightest turn possible.
- The gap looks like a thin line until about 5 m away.
- On an upright phone, sharp bends run off the side of the screen.
- Wafer does not crack yet. That belongs with the washing lines in level 2.
- No sound yet. It arrives in M3, so the squeak and rolling warnings are missing.
- Never run on: the Intel laptop, a real phone, a real gamepad.
