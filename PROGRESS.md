# Progress

## Now
**M1 Feel is built and waiting for a person to play it.** No art has been started.

## Next
M2 Beauty corner, but only once M1 is fun and its numbers are locked.

## Run it
| Command | What it does |
|---|---|
| `npm run dev` | Play at http://localhost:5173 |
| `npm run dev:phone` | The same, also open to phones on your Wi-Fi |
| `npm test` | Simulation tests |
| `npm run bot` | 20 bot runs of the test track |
| `node tools/playcheck.ts` | Real key, touch and gamepad events in Chrome (needs `npm run dev`) |
| `node tools/capture.ts m1` | Saves every fixed view and motion strip to `evidence/m1` |
| `node tools/perf.ts` | Frame times for a whole level |
| `node tools/clumsy.ts` | A key-masher, to check falls are always shown first |

Page options: `?track=surfaces`, `?mode=cosy` or `pure`, `?bot=1`, `?webgl`, `?shot=bend`, `?sheet=falling`.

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

## Known limits
- In key-mashing tests about 0.4% of `classic` falls give less than 0.5 s of warning. The shortest is 0.40 s.
- S-bends of radius 6 at 6 to 7 m/s and radius 8 at 7 m/s are left out of the 1.1 m test. They sit at or past the tightest turn possible.
- The gap looks like a thin line until about 5 m away.
- On an upright phone, sharp bends run off the side of the screen.
- Wafer does not crack yet. That belongs with the washing lines in level 2.
- No sound yet. It arrives in M3, so the squeak and rolling warnings are missing.
- Never run on: the Intel laptop, a real phone, a real gamepad.
