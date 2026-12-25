/** In a file of its own because twenty greedy rides take a while, and test files run side by side. */
import { expect, it } from 'vitest';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { sillTrack } from '../src/sim/tracks.ts';

const track = sillTrack();
const ride = (seed: number, options: ConstructorParameters<typeof Bot>[1]): Run => {
  const run = new Run(track, 'classic');
  const bot = new Bot(seed, options);
  let spawns = 0;
  while (run.phase !== 'finished' && run.time < 180) {
    run.step(bot.next(run));
    if (run.spawns !== spawns) {
      spawns = run.spawns;
      bot.reset();
    }
  }
  return run;
};

it('has 50 crystals, and every one of them can be reached', () => {
  expect(track.crystals.length).toBe(50);
  const got = new Set<number>();
  for (let seed = 1; seed <= 20; seed++) {
    const run = ride(seed, { greedy: true });
    expect(run.crystals.size).toBeGreaterThan(42);
    run.crystals.forEach((c) => got.add(c));
  }
  expect([...track.crystals.keys()].filter((i) => !got.has(i))).toEqual([]);
}, 20_000);
