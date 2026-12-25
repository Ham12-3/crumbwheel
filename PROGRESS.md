# Progress

## Now
**M4 is built: biscuit condition, the gull, level 2 "Washing lines" and level 3 "Chimney row", and it is waiting for a person to play it.** All three levels are dressed for Christmas (`?plain` turns that off). Phones can steer by tilting or by sliding a thumb. M1's riding numbers are still locked (`tests/locked.test.ts`).

**It is online.** Play at https://crumbwheel.vercel.app. The code is at https://github.com/Ham12-3/crumbwheel (public), and every push to `master` puts a new version online.

**The Christmas film** is [video/crumbwheel-merry-christmas.mp4](video/crumbwheel-merry-christmas.mp4): 60 s, 1080x1080, 60 fps. Every frame is the real game ridden by the bot, with special camera places for five shots. The sound is the game's own, over "We Wish You a Merry Christmas" (traditional) played by our own instruments. [video/crumbwheel-merry-christmas-wide.mp4](video/crumbwheel-merry-christmas-wide.mp4) is the 16:9 version (1920x1080, `WIDE=1`), filmed after all three levels were decorated.

## Next
M5, but only once levels 2 and 3 have been played and approved. Still open from M3: the first two bends, the quiet alley and the two similar hops on level 1.

## Run it
| Command | What it does |
|---|---|
| `npm run dev` | Play at http://localhost:5173 |
| `npm run dev:phone` | The same, also open to phones on your Wi-Fi |
| `npm test` | Simulation tests |
| `node tools/look.ts <folder> 1280x720 corner overlook` | Quick pictures of any fixed view |
| `node tools/compare.ts <round>` | Our pictures beside the reference photos |
| `node tools/budget.ts` | Draw calls and triangles in view. Add `lines` or `chimneys` for levels 2 and 3 |
| `node tools/listen.ts <folder>` | Renders the sound of a whole ride to files and measures how loud each part is. Add `lines` or `chimneys` |
| `blender --background --python art/blender/mouse.py` | Rebuilds the mouse (also `props.py`, `sill.py`, `festive.py`, `perils.py`, `textures.py`) |
| `node tools/pack.ts` | Compresses models and textures into `public/` |
| `node tools/botrun.ts sill 20 [greedy]` | 20 bot runs of level 1, or steering for crystals |
| `node tools/playcheck.ts` | Real key, touch, tilt and gamepad events in Chrome (needs `npm run dev`) |
| `node tools/capture.ts m1` | Saves every fixed view and motion strip to `evidence/m1` |
| `node tools/perf.ts` | Frame times for a whole level, with every hitch and where it happened. Run it with nothing else going. Usage: `node tools/perf.ts "start to finish" chimneys` |
| `node tools/film-score.ts <parts>`, `node tools/film.ts <parts>`, `zsh tools/film-cut.sh <parts> <out.mp4>` | Makes the film again: the music, the shots (needs `npm run dev`), then the join. `node tools/film.ts <folder> stills` takes three test frames of each shot |
| `node tools/clumsy.ts` | A key-masher, to check falls are always shown first |

Page options: level 1 is the default, `?track=lines` (level 2), `?track=chimneys` (level 3), `?plain` (a level without Christmas), `?track=corner` (the M2 corner), `?track=m1` (the grey M1 track), `?track=surfaces`, `?quality=high`, `low` or `phone`, `?upto=light`, `materials` or `detail`, `?mode=cosy` or `pure`, `?bot=1`, `?webgl`, `?shot=bend`, `?sheet=falling`.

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
- Only the look of the levels changes. The tracks, the riding and the sound are the same. The M1 track and M2 corner are not decorated.
- Levels 2 and 3 followed later. Father Christmas's washing hangs on level 2's lines, gusts carry the snow, and the gull wears a hat. No lights hang over wafer planks, spoons or the gull's strike, so each danger still reads.
- Everything is made by `art/blender/festive.py` and `src/game/art/festive.ts`, with one shared material, so each kind of decoration is one draw.
- Decorations switch to light far versions one by one (`Scatter.crowd`), not by block, and are dropped once well behind the rider.
- No lights hang across a gap, where they would hide the hop. Snow stays off the middle of the road so the sugar crystals still show.
- Moss, dew and towels are left out at Christmas. They would be under snow, and that pays for the decorations.
- Busiest view: 299 draws (limit 300) and 1.40 million triangles (limit 1.5 million). There is no room for more draws at the start of the level without removing something.
- Evidence is in `evidence/christmas`.

Chosen for M4:
- The gull's order is fixed: shadow, call, swoop, strike at 2.6 s. It stops following the mouse 0.95 s before it strikes, so there is time to dodge or hop. A bite never knocks a balanced mouse off by itself.
- Its first shadow is drawn in the road's own colour. The real one would fall far from the road, because the sun is so low.
- A biscuit holds at most three bites. Every lantern after the first on level 3 has a fresh one, held by a clothes peg.
- Wafer planks break a moment after the wheel touches them, so keep rolling. Sugar on a broken plank falls with it and cannot be picked up. A respawn puts both back.
- Tea is simulated and tested, and the soggy look exists, but no level has tea yet. The spec uses it in level 4 (M5).
- Wind is felt only after the smoke leans, the leaves fly and the gust is heard.
- The finish card and the pause panel link the levels. Enter on the finish card goes on.
- Everything new is made by `art/blender/perils.py`, `src/game/art/perils.ts` and `src/audio/synth.ts`.

Chosen for phones (asked for after M4):
- On the first visit the ride waits and asks: tilt the phone, or slide a thumb. The answer is remembered, and "Tilt to steer" in the pause panel changes it.
- Tilt: 20 degrees is full lean, 1.5 degrees either side of level is straight. Any touch hops at once. It is worked out from gravity, so it does not matter how far back the phone is held or which way up it is.
- Thumb: slide anywhere on the screen, not only the left half. A quick tap, a second finger or the Hop button hops.
- iPhones ask for permission to use motion, and only over https, so tilt does not work through `npm run dev:phone` there. If a phone gives no tilt, the game says so and offers the thumb.
- The screen is kept awake while tilting, because nothing touches it.
- An upright phone gets a wider view that looks deeper into bends (`upright` in `src/game/camera.ts`). Other screens are unchanged.

## Christmas and phone measurements
- In view with decorations: up to 299 draws and 1.40 million triangles on level 1, 295 and 1.36 on level 2, 289 and 1.46 on level 3 (limits 300 and 1.5).
- Mac mini, Apple M6, Chrome without a window, High at 2560x1440, each level start to finish: 60 fps, longest frame 17 ms, no hitches (`evidence/christmas/frame-rate.txt`).
- Tests: 344 of 344. Controls: 49 of 49, with touch and tilt sent by Chrome as a phone would (`evidence/phone/controls.txt`).
- Bot: 20 of 20 on every level with no falls.
- Whole build: 23.7 MB (limit 25 MB).

## M4 measurements
- Mac mini, Apple M6, Chrome without a window, High at 2560x1440, each level start to finish: 60 fps, longest frame 17 ms, no hitches. With Chrome's cap off, levels 2 and 3 average 133 and 134 fps. See `evidence/m4/perf.txt`. The gull's bill was remodelled after these runs (about 300 more triangles).
- In view: up to 299 draws (level 1) and 1.49 million triangles (limits 300 and 1.5 million).
- Bot: 20 of 20 on every level with no falls, about 92 s on level 2 and 96 s on level 3. Novice bot, 60 rides each: all finish, 2.2 falls a ride on level 2, 1.8 on level 3, 1.3 on level 1.
- Sound: level 2 -22.4 LUFS, level 3 -20.8 LUFS, nothing clips. The gull's call is 3 to 8 dB above the wind and music. Nobody has judged it by ear yet.
- Controls: 38 of 38. One check failed once, while several other Chrome windows were busy, and passed twice alone.
- Whole build: 23.6 MB (limit 25 MB).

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
- On an upright phone, the road 18 m ahead (about 4 s) is off the screen for up to 4% of a ride. It was 15 to 21% before the wider view.
- About 400 m into both new levels is where novice rides fall most: the last pair of spoons on level 2, the last windy stretch with the gull on level 3.
- In the first 15 seconds, 8 of 60 novice rides fall on level 2 and 4 of 60 on level 3. The spec says nobody should.
- The gull is bluer in shade than photo 14, and its bill less orange than photo 15.
- Never run on: the Intel laptop, a real phone, a real gamepad.
