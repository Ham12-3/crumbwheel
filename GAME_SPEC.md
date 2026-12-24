# CRUMBWHEEL (working title): build spec

## 1. What we are making

A browser 3D balance game. A small mouse stands on top of a rolling sandwich biscuit and steers it by leaning. The route climbs across the rooftops of London at sunrise, above a sea of fog, on tracks made of food: waffles, wafer planks, saucers, spoons.

It is inspired by a short viral clip of a mouse riding a biscuit over waffle tracks in the clouds. Ours must be its own game: own character, own world, own mechanics, own name. Do not copy the clip's title, HUD, level layout or character outfit. No real brands: the biscuit has an original embossed pattern and no brand name.

**The look in one line:** a real macro photograph of a tiny world, as if someone put a camera 10 cm behind a real mouse. Not a cartoon, not a plastic toy, not a "Unity asset store" look.

**The feel in one line:** when I fall, I always know why, it makes me laugh, and I am rolling again in under a second.

## 2. Problems to beat

Paraphrased from player comments on the original clip and its first version. Each one is a requirement for us.

| Player complaint | Our requirement |
|---|---|
| Mouse falls over too easily | Forgiving default, three assist levels, tuned numbers in section 4 |
| I am falling even though nothing hit me | Every fall has a visible cause and at least 0.5 s of warning in the mouse's body |
| Remove the balance meter, it should be pure feel | No balance meter. The mouse's body, sound and camera tell you |
| The wheel keeps rolling but the mouse stops walking | Feet always match wheel surface speed. No foot sliding |
| The mouse seems stuck on, no real physics | Mouse and wheel are two linked bodies. The mouse can separate and fall |
| Too many bugs and glitches | Automated tests and a bot that finishes every level |
| The clanging sound is awful | Layered, soft, material-based sound. No harsh loops |
| It is just a copy | Own setting plus the biscuit and gull mechanics in section 5 |
| I would play this on my phone | Touch controls and a phone quality tier from the start |
| Make more levels | Five levels built from one reusable track kit |

## 3. Tech

- Vite, TypeScript (strict), latest stable three.js with `WebGPURenderer` and TSL node materials, with its WebGL 2 fallback working. Read the current three.js docs for the post-processing API before writing it, because it changed recently. Do not rely on memory.
- Rapier (WASM) for loose props, crumbs, ropes, spoons and the ragdoll. The riding itself uses the custom model in section 4, not a raw rigid body, because a raw rolling cylinder is not controllable.
- Blender (through MCP if it is connected, otherwise Python scripts run with `blender --background`) for the mouse, biscuit, track kit and buildings. Export glTF with meshopt and KTX2 compression.
- Photos in `refs/` are for looking at only. Never use them as textures or ship them in the game. `refs/README.md` says what to take from each one.
- Outside assets: CC0 only (for example Poly Haven or ambientCG). Log each one in `CREDITS.md` with its URL and licence.
- Simulation in `src/sim/` must not import three.js, so it can run in tests without a screen.
- All tuning numbers live in `src/sim/tuning.ts`. Add a debug panel on the backtick key that edits them live and can copy the values out as JSON.

## 4. Riding physics (the most important part)

Fixed step of 120 Hz, rendered with interpolation. Units are gameplay metres, wheel radius 0.5. The world is only *presented* at mouse scale. Real mouse-scale gravity would be far too twitchy.

State: position, heading `psi`, speed `v`, lean `phi`, lean rate `w`.

```ts
// Tested starting values
const g = 9.81, h = 1.1;                 // h = height of the centre of mass
const Kp = 30, Kd = 9, Tmax = 7;         // the mouse's "muscles"
const maxLean = rad(28), fallLean = rad(40), damping = 0.6;
const assist = { cosy: 0.35, classic: 0.12, pure: 0 };

// Self-righting grows with speed: wobbly when slow, stable when fast
const k = 1.25 * smoothstep(0, 6, v);
const yawRate = clamp(k * g * tan(phi) / max(v, 1.5), -2.5, 2.5);

// input is -1..1, positive = lean towards positive phi
let T = abs(input) > 0.02
  ? Kp * (input * maxLean - phi) - Kd * w
  : assist[mode] * (-Kp * phi - Kd * w);
T = clamp(T, -Tmax, Tmax);

const a = (g / h) * sin(phi) - (v * yawRate / h) * cos(phi) + T - damping * w;
w += a * dt;  phi += w * dt;  psi += yawRate * dt;
// if abs(phi) > fallLean, the mouse comes off
```

This model was simulated on flat ground, with eased bends. Your unit tests should reproduce it:

- Hands off after a 2 degree nudge, `pure` mode: falls in about 1.3 s when stopped, 2.3 s at 3 m/s, never falls at 5 m/s or more.
- Same nudge when stopped: `classic` falls in about 2.1 s, `cosy` stays up.
- Full lean input reaches 63% of target in about 0.4 s.
- In `classic`, a sideways shove of about 110 deg/s when stopped, or 170 deg/s at 5 m/s, can still be saved by a player with a 0.2 s reaction time.
- A keyboard-only bot with a 0.2 s delay clears S-bends of radius 6 to 14 at 2 to 7 m/s while staying within 1.1 m of the centre line.

Then build on top of it:

- **Speed:** cruise 5 m/s, top speed 9 m/s, braking is stronger than accelerating. Slopes add or remove speed.
- **Hop:** 0.12 s input buffer and 0.12 s coyote time. Lean carries through the air. Landing while leaning gives a wobble that matches the lean.
- **Surfaces:** waffle (small bumps, grippy), wafer (smooth, cracks under weight), china (slippery, rings), butter (very slippery), honey (slow, sticky). Bumps come from the real surface shape, not random noise.
- **Track rules:** bends must ease in and out, never snap from straight to curved. Minimum centre-line radius is 6 m at cruise speed. Normal track is 3.5 to 4 m wide. Narrow parts (1.5 m) must be straight or slow.
- **Falling:** the mouse separates, flails, and drops as a soft ragdoll while the biscuit rolls on without it. Respawn at the last lantern in under 0.8 s, with no menu and no fade to black.

Do not add hidden forces. If anything pushes the player (wind, gull, spoon), it must be seen and heard first.

## 5. What makes it ours

1. **The biscuit is alive as an object.** It has a condition you can see and feel. A bite leaves a flat spot, so the ride gets a real thump once per turn. Rolling through tea makes it soggy: slower, grippier, sagging. A fresh biscuit waits at checkpoints.
2. **The gull.** A big London seagull wants the biscuit. Its shadow crosses the track first, then its call, then it swoops. Dodge or hop. If it hits, it takes a bite and you feel the flat spot. It never kills you directly.
3. **The mouse talks with its body.** Balanced: small quick steps, ears up. Unsteady: arms out, tail swings to the opposite side as a counterweight, ears flatten. About to fall: windmilling arms and a squeak. This replaces the balance meter.

### Levels

Each lasts 60 to 120 s for a decent player. Teach one idea alone, then combine it with an old one.

1. **Bakery window sill:** wide waffles, gentle bends, first hop. Nobody should fall in the first 15 s.
2. **Washing lines:** swinging spoons, wafer planks that crack.
3. **Chimney row:** the gull arrives, wind you can see in the smoke.
4. **Tea on the roof terrace:** spinning saucers, soggy biscuit, a teapot pouring a stream to time.
5. **Clock tower:** a spiral climb around an original clock tower, moving hands as platforms, the sun fully up at the top.

Each has 50 sugar crystals, a time medal and a saved ghost of your best run.

## 6. Realism: what "photoreal" means here

Work in this order. Light first, then materials, then detail, then effects.

**Light.** Low warm sunrise sun against cool blue fog light. One HDRI for sky light, one sun with tight cascaded shadows, contact shadows under the biscuit and feet. Use a filmic tone map, and keep the biscuit and mouse the most readable shapes on screen in every frame.

**Materials.** All physically based, with real-world roughness values.
- Waffle: deep pockets modelled as real geometry near the camera, darker toasted edges, a sheen of butter, light passing slightly through thin parts.
- Biscuit: crisp embossing, crumbly broken edges, matt dark cocoa surface so it stands out against golden waffles, cream that is slightly squashed and not perfectly even.
- Fur: shell or card fur with a rim of light through ears and whiskers. Pink skin on ears, paws and tail with light passing through.
- London: brick, slate, lead, chimney pots, moss, soot, damp. Nothing perfectly clean or perfectly straight.

**Scale cues.** These sell the tiny world: crumbs, sugar grains, dust in the light, dew, a feather, a ticket stub. Gentle depth of field far away only. Never blur the track the player needs to read.

**Fog sea.** Layered moving fog with soft edges where buildings poke through. It hides the draw distance and gives a sense of height.

**Motion.** The mouse is 80% of the charm. Feet locked to the wheel surface, spine and head react late, tail and ears have spring physics, squash and stretch on hop and landing (subtle, under 12%), blinking, breathing when idle.

**Camera.** Spring arm, low behind the mouse, looks into the bend ahead, widens slightly with speed, never goes through lamp posts or scenery. Fade any object that blocks the view. No roll above 4 degrees. Include a reduced-motion option.

**Avoid:** heavy bloom, purple-orange haze over everything, shiny plastic surfaces, repeated textures you can spot, floating objects with no support, glowing crystals that look like mobile game ads.

## 7. Sound

Rolling sound built from layers driven by speed, surface and bite marks. Tiny footsteps. Crumb ticks. Wind that grows with height. Distant London waking up: bells, a far train, birds. Soft, sparse music that adds instruments as you climb. Falls get a squeak and a comic pause, never a buzzer. Volume sliders and mute. No single sound should be annoying after 50 falls.

## 8. HUD and controls

- HUD: small time and crystal count in the corners, fading when not needed. Nothing else.
- Keyboard: A/D or arrows lean, W/S speed and brake, Space hop, R retry. Gamepad: analogue stick. Touch: drag left thumb to lean, tap right to hop, automatic cruise speed.
- The game starts playable straight away. No long title screen.

## 9. Performance

| Tier | Machine | Target |
|---|---|---|
| High | Mac mini (Apple silicon), 1440p | 60 fps |
| Low | Laptop with Intel i5-1135G7 built-in graphics, 1080p | 45 fps or more |
| Phone | Mid-range phone | 30 fps or more |

First playable load under 25 MB. Under 300 draw calls and 1.5 million triangles in view on High. Instance the repeated track parts. Scale resolution automatically before dropping features.

## 10. Milestones

Stop at the end of each one, show the evidence, and wait for me to play and reply.

- **M1 Feel.** Grey boxes only: one test track with bends, a slope, a gap and a narrow part. Full physics, camera, falling, respawn, debug panel, gamepad and touch. *This must be fun with no art. Do not start art until I say so.*
- **M2 Beauty corner.** 15 metres of level 1 at final quality: finished mouse, biscuit, waffle, lantern, rooftops and fog. This sets the bar for everything else.
- **M3 Level 1 complete.** Start to finish, with sound, at the M2 standard.
- **M4 Biscuit condition and gull,** then levels 2 and 3.
- **M5 Levels 4 and 5,** medals, ghosts, settings.
- **M6 Polish.** Performance on all tiers, bug sweep, deploy.

## 11. How you prove it works

Do not tell me something is done without showing this evidence.

1. **Sim tests** (run without a screen) covering every number listed in section 4.
2. **Bot run:** a bot with a 0.2 s delay that uses the same inputs as a player finishes every level 20 times out of 20 in `classic`. Report time and falls.
3. **Screenshots:** a `?shot=name` URL that freezes the game at fixed camera spots. Capture them in a real browser window with GPU on, open the images yourself, and list the three weakest things in each before fixing them. Put each one next to the matching photo in `refs/` and name the differences.
4. **Motion check:** capture 12 frames in a row of rolling, wobbling, falling and landing. Look for foot sliding, clipping and popping.
5. **Performance log:** average and worst 1% frame time per level, and name the machine it ran on. Never claim a frame rate for a machine you did not test.

You cannot feel the controls, so do not claim the game "feels great". Tell me what to try, and ask me what felt wrong.

## 12. Working rules

- Keep `PROGRESS.md` up to date: what is done, what is next, known bugs, decisions made.
- Commit after each working step with a clear message.
- No placeholder art or `TODO` left in a finished milestone.
- If something in this spec is a bad idea or too costly, say so and offer an alternative. Do not quietly skip it.
- If time is short, cut levels, never feel or quality. One superb level beats five average ones.
