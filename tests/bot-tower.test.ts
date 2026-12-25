import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bot.ts';
import { phoneThrottle } from '../src/sim/pace.ts';
import { Run } from '../src/sim/run.ts';
import { towerTrack } from '../src/sim/tracks.ts';

const seeds = Array.from({ length: 20 }, (_, i) => i + 1);
const track = towerTrack();
describe('The clock tower', () => {
  const ride = (seed: number, options: ConstructorParameters<typeof Bot>[1] = {}): Run => {
    const run = new Run(track, 'classic');
    const bot = new Bot(seed, options);
    let spawns = 0;
    while (run.phase !== 'finished' && run.time < 240) {
      run.step(bot.next(run));
      if (run.spawns !== spawns) {
        spawns = run.spawns;
        bot.reset();
      }
    }
    return run;
  };
  it('bot with keys only and a 0.2 s delay finishes 20 of 20 in 60 to 120 s', () => {
    for (const seed of seeds) {
      const run = ride(seed);
      expect(run.phase).toBe('finished');
      expect(run.time).toBeGreaterThan(60);
      expect(run.time).toBeLessThan(120);
    }
  }, 60000);
  it('beginners all finish, fall now and then, and no one spot stops them', () => {
    const rides = Array.from({ length: 40 }, (_, i) => ride(i + 1, { delay: 0.3, novice: true }));
    for (const r of rides) expect(r.phase).toBe('finished');
    const falls = rides.flatMap((r) => r.falls);
    expect(falls.length / rides.length).toBeLessThan(3);
    for (let s = 0; s < track.length; s += 10) expect(falls.filter((f) => f.s >= s && f.s < s + 20).length / falls.length, `around ${s} m`).toBeLessThan(0.25);
  }, 60000);
  it('on a phone, which has no brake, the mouse waits for the clock hands by itself', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const run = new Run(track, 'classic');
      const bot = new Bot(seed, { delay: 0.2 });
      let spawns = 0;
      while (run.phase !== 'finished' && run.time < 240) {
        run.step({ ...bot.next(run), throttle: phoneThrottle(track, run.hazards.clock, run.rider) });
        if (run.spawns !== spawns) { spawns = run.spawns; bot.reset(); }
      }
      expect(run.phase).toBe('finished');
      const onHands = run.falls.filter((f) => track.hands.some((h) => Math.abs(f.s - h.s) < h.r + 1));
      expect(onHands, `ride ${seed}`).toEqual([]);
    }
  }, 60000);
  it('has 50 crystals, all on solid road, and all within reach', () => {
    expect(track.crystals.length).toBe(50);
    for (const c of track.crystals) {
      expect(track.solidAt(c.s - 0.3) && track.solidAt(c.s + 0.3)).toBe(true);
      expect(Math.abs(c.e)).toBeLessThan(track.at(c.s).width / 2 - 0.5);
    }
    const got = new Set<number>();
    for (const seed of seeds) ride(seed, { greedy: true }).crystals.forEach((c) => got.add(c));
    expect([...track.crystals.keys()].filter((i) => !got.has(i))).toEqual([]);
  }, 60000);
});
