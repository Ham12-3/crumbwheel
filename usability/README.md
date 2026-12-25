# Usability test

**Link for testers:** https://crumbwheel.vercel.app/?test

## What we want to find out
| Question | Passes if |
|---|---|
| Can someone start without being told anything? | They steer within 10 s and hop the first real gap without help |
| Is the start safe? | Nobody falls in the first 15 s of level 1 |
| Are falls fair? | At least 4 in 5 say "Yes" or "Sometimes" to "did you know why?" |
| Is it playable to the end? | At least 4 in 5 finish level 1 on their first try |
| Does tilt work on real phones? | At least 4 in 5 tilt testers say steering was "Easy" or "OK" |
| Is it fun? | At least 3 in 5 want another go |

## Who
Five people who have never seen the game: at least two on iPhone, one on Android, one on a computer, and one who rarely plays games. Five is enough to find most of the big problems.

## How to run one (about 8 minutes)
1. Send the link and say only: "Try this game and tell me what you think." Do not explain the controls.
2. If you are with them, watch and say nothing, even when they get stuck. Note where they frown, laugh or stop.
3. They play level 1, answer three taps and one question, and can carry on to level 2.
4. They press **Send my results** and send you the text.
5. Ask one thing: "What would you change first?"

## What is noted
Times, falls and where they happened, hops, retries, pauses, crystals, frame rate, type of device, screen size and their answers. No name, address or location. It stays on their device until they press send.

## Adding it up
Save each message as a text file in `usability/results/` (kept out of git), then run `node tools/usability.ts`.

## Round 1, 25 December 2026: simulated beginners and a walk through every screen
No people yet. 100 simulated beginners rode each level with keys, a thumb and tilt (`node tools/hands.ts <level>`). They react in 0.3 s, hop clumsily and lose attention now and then. They can show where slow hands get punished. They cannot say whether it is fun or clear.

| Found | Fixed by | Before | After |
|---|---|---|---|
| Beginners fell in the first 15 s of level 1 | The waffle's edge is rolled up along the first stretch, so the biscuit bumps back | 10 (keys), 8 (thumb), 27 (tilt) in 100 | 0, 0, 0 |
| The same on level 2 | The same | 12, 17, 27 | 5, 4, 2 |
| The same on level 3 | The same | 8, 15, 18 | 2, 3, 0 |
| Tilt was twitchy, and pulled to one side unless the phone was held level | Full lean at 26 degrees, not 20. However you hold it at the start is level, and again after a pause | 2.2, 2.4 and 1.9 falls a ride | 1.3, 1.4 and 1.1 |
| On a computer nothing said which keys to press | "Lean with ← →" and "Space to hop", each shown when needed, once | nothing | shown |
| The pause button on phones was almost invisible | A clear button | 35% opacity | 85% on a cream plate |
| Balance help could only be changed in the web address | A setting in the pause panel | hidden | More, Normal, None |

The tilt numbers come from a model of a hand, and the model for "after" assumes the phone starts level, because the game now makes it so. Only real phones can confirm them.

**Still open:** beginners fall most between 80 and 100 m on level 1, and around 300 and 400 m on level 3.

**Level 4, added after round 1:** 60 simulated beginners each with keys, a thumb and tilt all finished it. None fell in the first 15 s, and they fell 1.7, 1.6 and 1.3 times a ride.
