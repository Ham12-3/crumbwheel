import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { LEVELS, TRACKS } from '../src/sim/tracks.ts';
import { tuning } from '../src/sim/tuning.ts';

describe.each(LEVELS)('the rolled-up edge at the start of %s', (id) => {
  const track = TRACKS[id]();
  it('starts with the level and stops before anything new is taught', () => {
    // Only a level that opens with saucers has a second one: it catches you as you leave the very first saucer.
    const first = track.saucers[0];
    expect(track.kerbs).toHaveLength(first ? 2 : 1);
    if (first) {
      expect(track.kerbs[1]!.from).toBeCloseTo(first.s + first.r, 0);
      expect(track.kerbs[1]!.to).toBeLessThanOrEqual(track.saucers[1]!.s - track.saucers[1]!.r + 1e-6);
    }
    const { from, to } = track.kerbs[0]!;
    expect(from).toBe(0);
    expect(to).toBeGreaterThan(50);
    for (const s of [track.gaps[0]?.from, track.planks[0]?.from, track.spoons[0]?.s, track.gulls[0]?.s, track.winds[0]?.from, track.hands[0] && track.hands[0].s - track.hands[0].r, first && first.s - first.r, track.puddles[0]?.s]) if (s !== undefined) expect(to).toBeLessThanOrEqual(s + 1e-6);
  });
  it.each([-1, 0, 1])('nobody falls there with the steering held at %d', (lean) => {
    const run = new Run(track);
    for (let i = 0; i < 120 * 40 && run.rider.s < track.kerbs[0]!.to - 2; i++) run.step({ lean, throttle: 0, hop: false });
    expect(run.falls).toEqual([]);
    expect(run.rider.s).toBeGreaterThan(track.kerbs[0]!.to - 3);
    if (lean) expect(run.rider.bumps).toBeGreaterThan(0);
  });
  it('is out of the way of someone who rides well', () => {
    const run = new Run(track);
    const bot = new Bot(4);
    while (run.rider.s < track.kerbs[0]!.to) run.step(bot.next(run));
    expect(run.rider.bumps).toBe(0);
  });
  it('leaves every crystal beside it within reach', () => {
    for (const c of track.crystals) if (track.kerbAt(c.s)) expect(Math.abs(c.e)).toBeLessThan(track.at(c.s).width / 2 - tuning.hazard.kerb.inset + tuning.crystal.reach);
  });
});
