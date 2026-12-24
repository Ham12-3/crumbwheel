# Start here

1. Unzip this folder and open Claude Code inside it.
2. Open Blender with its MCP connection on, if you have it.
3. Type `/effort xhigh` and press Enter.
4. Paste the first prompt below.
5. Play each milestone yourself before you send the next prompt.

---

## Prompt 1: feel (paste this first)

```
Read @GAME_SPEC.md and @refs/README.md fully, then open every image in refs/ and tell me in one line what you will take from each.

Before writing code, give me a short plan for milestone M1 only, plus anything in the spec you disagree with or think is risky.

After I approve, build M1: grey boxes, full riding physics, camera, falling and instant respawn. Start with the physics numbers in section 4 and prove them with tests.

Do not make any art yet. Stop at the end of M1, show me the evidence listed in section 11, and give me a link to play it.
```

## Prompt 2: beauty corner (only when the grey version is fun)

```
M1 feels good, lock those tuning numbers. Now build M2, the 15 metre beauty corner.

Work in the order in section 6: light first, then materials, then detail, then effects. Show me a screenshot after each of the four steps.

For the mouse, biscuit, waffle, rooftops and fog, put your screenshot next to the matching photo in refs/ and list the three biggest differences. Fix them, then compare again. Do this at least three times for each one.

Stop when you think it is ready and show me the final screenshots and frame rate.
```

## Prompt 3: full level 1

```
M2 is approved and is now the quality bar. Build M3: level 1 from start to finish at that standard, with sound.

Run the bot 20 times and show me the results. Then tell me the three weakest moments in the level and how you would fix them.
```

## Prompt 4: when something feels wrong

```
Something is off: [say what you did, what happened, and what you expected].

Reproduce it first and show me the cause. Then fix it, add a test so it cannot come back, and tell me what to try.
```

For M4 to M6, say "Build M4 from GAME_SPEC.md at the M2 quality bar, then stop and show the evidence", and change the number each time.
