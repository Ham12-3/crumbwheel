# Progress

## Now
**M3, level 1 "Bakery window sill", is built from start to finish with sound, and is waiting for a person to play it.** Level 1 is now dressed for Christmas; `?plain` shows the approved look without it. M1's riding numbers are still locked (`tests/locked.test.ts`), and M2's look is the bar.

## Next
M4 (level 2 and biting), but only once level 1 has been played and approved.

## Run it
| Command | What it does |
|---|---|
| `npm run dev` | Play at http://localhost:5173 |
| `npm run dev:phone` | The same, also open to phones on your Wi-Fi |
| `npm test` | Simulation tests |
| `node tools/look.ts <folder> 1280x720 corner overlook` | Quick pictures of any fixed view |
| `node tools/compare.ts <round>` | Our pictures beside the reference photos |
| `node tools/budget.ts` | Draw calls and triangles in view along level 1 |
| `node tools/listen.ts <folder>` | Renders the sound of a whole ride to files and measures how loud each part is |
| `blender --background --python art/blender/mouse.py` | Rebuilds the mouse (also `props.py`, `sill.py`, `festive.py`, `textures.py`) |
| `node tools/pack.ts` | Compresses models and textures into `public/` |
| `node tools/botrun.ts sill 20 [greedy]` | 20 bot runs of level 1, or steering for crystals |
| `node tools/playcheck.ts` | Real key, touch and gamepad events in Chrome (needs `npm run dev`) |
| `node tools/capture.ts m1` | Saves every fixed view and motion strip to `evidence/m1` |
| `node tools/perf.ts` | Frame times for a whole level, with every hitch and where it happened. Run it with nothing else going |
| `node tools/clumsy.ts` | A key-masher, to check falls are always shown first |

Page options: level 1 is the default, `?plain` (level 1 without Christmas), `?track=corner` (the M2 corner), `?track=m1` (the grey M1 track), `?track=surfaces`, `?quality=high`, `low` or `phone`, `?upto=light`, `materials` or `detail`, `?mode=cosy` or `pure`, `?bot=1`, `?webgl`, `?shot=bend`, `?sheet=falling`.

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

Chosen for M3:
- Every sound is made by our own code in `src/audio/synth.ts`, in a worker, in under half a second. No sound files are downloaded.
- Each lantern lit adds an instrument. A fall stops the music dead while the city carries on.
- Browsers allow no sound before the first key, click or tap, so it starts then.
- The finish waits for a hop, a tap or R. After the line the mouse is kept upright, because the ride is over.
- Esc, the gamepad menu button or the two small bars at the top open the pause panel: three volumes, mute (M), reduced motion.
- Distant roofs, stacks, slates and road swap to light versions. Everything is drawn once before the ride starts, or the first sight of each new roof froze the game for up to 230 ms.
- The usual bot foresees its own delay perfectly, so it only proves a level can be done. The `novice` bot cannot. It showed that one bend near the end caused most beginners' falls, so that bend and the S-bend are now wider and gentler.
- Not built yet, as the spec puts them later: medals and ghosts (M5), bite marks in the rolling sound (M4).

Chosen for Christmas (asked for after M3):
- Only the look of level 1 changes. The track, the riding and the sound are the same. The M1 track and M2 corner are not decorated.
- Everything is made by `art/blender/festive.py` and `src/game/art/festive.ts`, with one shared material, so each kind of decoration is one draw.
- Decorations switch to light far versions one by one (`Scatter.crowd`), not by block, and are dropped once well behind the rider.
- No lights hang across a gap, where they would hide the hop. Snow stays off the middle of the road so the sugar crystals still show.
- Moss, dew and towels are left out at Christmas. They would be under snow, and that pays for the decorations.
- Busiest view: 299 draws (limit 300) and 1.40 million triangles (limit 1.5 million). There is no room for more draws at the start of the level without removing something.
- Evidence is in `evidence/christmas`.

## M3 measurements
- Mac mini, Apple M6, Chrome without a window, High at 2560x1440, whole level: 60 fps, worst 1% 16.8 ms, longest frame 17 ms. With Chrome's cap off: 129 fps. WebGL 2 and Low at 1080p, first 20 s: 60 fps, no hitches. See `evidence/m3/perf.txt`.
- In view: up to 294 draw calls and 1.46 million triangles (limits 300 and 1.5 million).
- Whole build: 22.0 MB (limit 25 MB).
- Bot: 20 of 20, about 81 s, no falls. Steering for crystals: 20 of 20, 47 to 50 of 50.
- Novice bot, 30 rides at each reaction time from 0.15 to 0.35 s: all finish, with 1 to 2 falls a ride.
- Sound of a whole ride: -22.6 LUFS, peak -3.9 dBFS, nothing clips. Nobody has judged it by ear yet.

## M2 measurements
- Mac mini, Apple M6, Chrome without a window: 60 fps, worst 1% 16.8 ms, at 2560x1440 on High with no resolution scaling. Also 60 fps on WebGL 2 at 1080p and on Low at 1080p. Chrome caps those runs at 60. With the cap off, High at 2560x1440 averages 135 fps, worst 1% 15.8 ms. See `evidence/m2/perf.txt`.
- In view: up to 108 draw calls and 1.45 million triangles (limits 300 and 1.5 million). Shadow and shade passes bring the total to 4.4 million.
- Whole build: 20.3 MB (limit 25 MB). `du` shows more because it counts disk blocks.
- Bot: 20 of 20 on the corner and 20 of 20 on the M1 track, no falls.

## Known limits
- Level 1 starts only 2% under the draw call limit and 3% under the triangle limit, so later levels need care near their busiest spot.
- About 1 in 10 novice bot rides falls in the first 15 seconds, in lapses of attention. The spec says nobody should.
- Slate in deep shade is still bluer than photo 12.
- Remaining differences from the photos are listed in `art/COMPARISONS.md`.
- In key-mashing tests about 0.4% of `classic` falls give less than 0.5 s of warning. The shortest is 0.40 s.
- S-bends of radius 6 at 6 to 7 m/s and radius 8 at 7 m/s are left out of the 1.1 m test. They sit at or past the tightest turn possible.
- The gap itself still looks thin from far off, but orange flags now mark both edges.
- On an upright phone, sharp bends run off the side of the screen.
- Wafer does not crack yet. That belongs with the washing lines in level 2.
- Never run on: the Intel laptop, a real phone, a real gamepad.
