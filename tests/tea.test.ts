import { describe, expect, it } from 'vitest';
import { pourAt } from '../src/sim/hazards.ts';
import { NO_INPUT, spawnRider } from '../src/sim/rider.ts';
import { Run } from '../src/sim/run.ts';
import { Track } from '../src/sim/track.ts';
import type { Piece } from '../src/sim/track.ts';
import { teaTrack } from '../src/sim/tracks.ts';
import { DT, tuning } from '../src/sim/tuning.ts';

const h = tuning.hazard;
const road = (...pieces: Piece[]): Track => new Track('test', [{ length: 8, lantern: true }, ...pieces, { length: 60, name: 'finish' }], { width: 5, surface: 'waffle' });
const until = (run: Run, s: number, input = NO_INPUT): void => { while (run.rider.s < s && run.time < 20 && !run.falls.length) run.step(input); };
const level = teaTrack();

describe('spinning saucers', () => {
  it('turn the biscuit the way they turn, and tip the mouse the other way', () => {
    for (const way of [-1, 1]) {
      const run = new Run(road({ saucer: { spin: way } }));
      const plate = run.track.saucers[0]!;
      until(run, plate.s - plate.r - 0.1);
      const psi = run.rider.psi;
      until(run, plate.s);
      expect(Math.sign(run.hazards.push(run.rider, run.hazards.clock))).toBe(-way);
      // Carried to one side on the way to the middle...
      expect(Math.sign(run.rider.e)).toBe(-way);
      until(run, plate.s + plate.r);
      // ...and left pointing a little off line, never by more than 15 degrees.
      expect(Math.abs(run.rider.psi - psi)).toBeLessThan(0.26);
    }
  });
  it('never throw off a mouse that rolls on in the middle and lets go, at any spin on the level', () => {
    for (const { spin } of level.saucers) {
      const run = new Run(road({ saucer: { spin } }));
      until(run, run.track.saucers[0]!.s + 5);
      expect(run.falls).toEqual([]);
      expect(Math.abs(run.rider.e)).toBeLessThan(1.5);
    }
  });
  it('push less than the mouse can hold against, even flat out', () => {
    const most = Math.max(...level.saucers.map((q) => Math.abs(q.spin))) * tuning.speed.top * h.saucer.tip;
    expect(most).toBeLessThan(tuning.balance.maxTorque * 0.4);
  });
  it('are round, and leave no hole in the road', () => {
    for (const q of level.saucers) for (let s = q.s - q.r - 1; s < q.s + q.r + 1; s += 0.1) {
      expect(level.solidAt(s)).toBe(true);
      expect(level.at(s).width).toBeGreaterThan(3.2);
    }
  });
});

describe('tea', () => {
  it('pools only wet what rolls through them, and there is a dry way round each one', () => {
    for (const p of level.puddles) {
      expect(level.wet(p.s, p.e)).toBe(true);
      const half = level.at(p.s).width / 2 - 0.45;
      expect([-half, half].some((e) => !level.wet(p.s, e))).toBe(true);
    }
    expect(level.wet(level.puddles[0]!.s - 3, 0)).toBe(false);
  });
  it('the pot tips for at least 0.8 s before it pours, and stays dry long enough to pass', () => {
    for (const p of level.pours) {
      let tipping = 0;
      let warned = Infinity;
      let dry = 0;
      let longest = 0;
      for (let t = 0; t < p.period * 2; t += DT) {
        const { tip, flow } = pourAt(p, t);
        if (flow > 0) {
          if (tipping > 0 && t > p.period) warned = Math.min(warned, tipping);
          tipping = 0;
          dry = 0;
        } else {
          tipping = tip > 0.01 ? tipping + DT : 0;
          dry += DT;
          longest = Math.max(longest, dry);
        }
      }
      expect(warned).toBeGreaterThan(0.8);
      expect(longest).toBeGreaterThan(2.5);
    }
  });
  it('being poured on soaks the biscuit and slows it, but a steady mouse stays on', () => {
    const track = road({ length: 14, pours: [{ at: 7, e: 0.2 }] });
    for (let k = 0; k < 16; k++) {
      const run = new Run(track);
      run.hazards.clock = (k / 16) * track.pours[0]!.period;
      while (run.rider.s < 25 && run.time < 12 && !run.falls.length) {
        const { phi, w } = run.rider;
        run.step({ ...NO_INPUT, lean: Math.abs(phi) > 0.1 ? -Math.sign(phi + 0.15 * w) : 0 });
      }
      expect(run.falls).toEqual([]);
    }
    const r = spawnRider(track, track.pours[0]!.s, 5);
    const p = track.pours[0]!;
    const world = new Run(track).hazards;
    expect(world.poured(r, p.period * 0.6)).not.toBeNull();
    expect(world.poured(r, p.period * 0.1)).toBeNull();
    expect(world.poured({ ...r, e: 1.2 }, p.period * 0.6)).toBeNull();
  });
  it('nothing pours on a saucer or beside a gap', () => {
    for (const p of level.pours) {
      for (const q of level.saucers) expect(Math.abs(p.s - q.s)).toBeGreaterThan(q.r + 1);
      for (const g of level.gaps) expect(p.s < g.from - 4 || p.s > g.to + 4).toBe(true);
    }
  });
});
