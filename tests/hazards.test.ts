import { describe, expect, it } from 'vitest';
import { Hazards, biteSag, gustAt, spoonAt } from '../src/sim/hazards.ts';
import { NO_INPUT, spawnRider, stepRider } from '../src/sim/rider.ts';
import { Run } from '../src/sim/run.ts';
import { Track } from '../src/sim/track.ts';
import type { Piece } from '../src/sim/track.ts';
import { chimneysTrack, linesTrack } from '../src/sim/tracks.ts';
import { DT, tuning } from '../src/sim/tuning.ts';

const h = tuning.hazard;
const road = (...pieces: Piece[]): Track => new Track('test', [{ length: 5, lantern: true }, ...pieces, { length: 60, name: 'finish' }], { width: 4, surface: 'waffle' });
const go = (run: Run, seconds: number, input = NO_INPUT, each?: (t: number) => Partial<typeof NO_INPUT> | void): void => {
  for (let i = 0; i < seconds / DT; i++) run.step({ ...input, ...(each?.(i * DT) ?? {}) });
};

describe('bites', () => {
  it('a flat spot lowers the biscuit by the real shape of a cut circle, once per turn', () => {
    const half = (h.gull.biteDeg * Math.PI) / 180;
    const bites = [{ at: 1, half }];
    expect(biteSag(bites, 1)).toBeCloseTo(0.5 * (1 - Math.cos(half)), 6);
    expect(biteSag(bites, 1 + Math.PI * 4)).toBeCloseTo(biteSag(bites, 1), 6);
    expect(biteSag(bites, 1 + half * 1.01)).toBe(0);
  });
  it('thumps exactly once per turn, and never when the biscuit is whole', () => {
    const track = road({ length: 60 });
    for (const bites of [[], [{ at: 1, half: 0.45 }]]) {
      const r = { ...spawnRider(track, 1, 5), bites };
      const from = r.wheelAngle;
      for (let i = 0; i < 15 / DT && r.s < 45; i++) stepRider(r, NO_INPUT, track, 'classic', DT);
      const turns = (r.wheelAngle - from) / (Math.PI * 2);
      expect(Math.abs(r.thumps - (bites.length ? turns : 0))).toBeLessThanOrEqual(1);
    }
  });
  it('three bites never knock a balanced mouse off by themselves', () => {
    const track = road({ length: 120 });
    const r = { ...spawnRider(track, 1, 5), phi: 0.05, bites: [0, 2, 4].map((at) => ({ at, half: 0.45 })) };
    for (let i = 0; i < 20 / DT && r.s < 118; i++) expect(stepRider(r, NO_INPUT, track, 'classic', DT)).not.toBe('balance');
  });
});

describe('the gull', () => {
  const track = road({ length: 50, width: 5, gull: { at: 1, side: 1 } });
  it('shows itself at least 2 s before it strikes, and stops following in time to dodge', () => {
    expect(h.gull.strike).toBeGreaterThan(2);
    expect(h.gull.lock).toBeGreaterThanOrEqual(0.9);
  });
  it('bites a mouse that does nothing, but does not knock it off', () => {
    const run = new Run(track);
    go(run, 6);
    expect(run.hazards.gull.bites).toBe(1);
    expect(run.rider.bites.length).toBe(1);
    expect(run.falls).toEqual([]);
  });
  it('misses a mouse that hops as it strikes', () => {
    const run = new Run(track);
    go(run, 6, NO_INPUT, () => ({ hop: run.hazards.gull.phase === 'coming' && Math.abs(run.hazards.gull.t - (h.gull.strike - 0.4)) < DT / 2 }));
    expect([run.hazards.gull.visits, run.hazards.gull.bites]).toEqual([1, 0]);
  });
  it('misses a mouse that steps aside after it has chosen its spot', () => {
    const run = new Run(track);
    // Seen, then 0.2 s to react, then lean.
    go(run, 4, NO_INPUT, () => {
      const g = run.hazards.gull;
      return { lean: g.phase === 'coming' && g.t > h.gull.strike - h.gull.lock + 0.2 ? 1 : 0 };
    });
    expect([run.hazards.gull.visits, run.hazards.gull.bites]).toEqual([1, 0]);
  });
  it('a fresh biscuit waits at the next lantern and after a fall', () => {
    const far = new Run(new Track('t', [{ length: 40, lantern: true, gull: { at: 3, side: 1 } }, { length: 60, lantern: true }], { width: 5, surface: 'waffle' }));
    go(far, 4);
    expect(far.rider.bites.length).toBe(1);
    // Straighten up after the shove, then roll on to the lantern.
    Object.assign(far.rider, { phi: 0, w: 0, psi: 0, e: 0, z: 0 });
    go(far, 6);
    expect(far.lantern).toBeGreaterThan(40);
    expect([far.rider.bites.length, far.fresh]).toEqual([0, 1]);
    far.rider.bites = [{ at: 0, half: 0.4 }];
    far.respawn();
    expect(far.rider.bites).toEqual([]);
  });
});

describe('wafer planks', () => {
  const track = road({ length: 12, surface: 'wafer', planks: { count: 4, fuse: 1.7 } });
  it('hold anyone who keeps rolling', () => {
    const run = new Run(track);
    go(run, 5);
    expect(run.falls).toEqual([]);
    expect(run.hazards.snapped).toBeGreaterThan(0);
  });
  it('drop anyone who stops, after at least 0.5 s of fear, and are whole again afterwards', () => {
    const run = new Run(track);
    while (run.rider.s < 8 && run.time < 10) run.step(NO_INPUT);
    while (!run.falls.length && run.time < 20) run.step({ lean: 0, throttle: -1, hop: false });
    expect(run.falls[0]!.cause).toBe('plank');
    expect(run.falls[0]!.warning).toBeGreaterThan(0.5);
    run.respawn();
    expect(run.hazards.broken(8, run.hazards.clock + 5)).toBe(false);
  });
});

describe('spoons and wind', () => {
  it('a spoon shoves the mouse the way it is swinging, and only when it touches', () => {
    const track = road({ length: 20, spoons: [{ at: 5, period: 4 }] });
    const world = new Hazards(track);
    const r = spawnRider(track, track.spoons[0]!.s, 5);
    expect(spoonAt(track.spoons[0]!, 0).e).toBeCloseTo(0);
    expect(world.push(r, 0)).toBeGreaterThan(1);
    expect(world.push(r, 2)).toBeLessThan(-1);
    expect(world.push(r, 1)).toBe(0);
    expect(world.push({ ...r, s: r.s - 2 }, 0)).toBe(0);
  });
  it('one spoon hit at cruise can be ridden out by letting go or steering back', () => {
    const track = road({ length: 40, width: 4.8, spoons: [{ at: 8, period: 4 }] });
    for (let k = 0; k < 24; k++) {
      const run = new Run(track);
      run.hazards.clock = (k / 24) * 4;
      go(run, 6, NO_INPUT, () => ({ lean: Math.abs(run.rider.phi) > 0.1 ? -Math.sign(run.rider.phi + 0.15 * run.rider.w) : 0 }));
      expect(run.falls.filter((f) => f.cause === 'balance')).toEqual([]);
    }
  });
  it('gusts start from calm and never jump', () => {
    const w = { from: 0, to: 10, push: 2, period: 5, phase: 0 };
    expect(gustAt(w, 0)).toBe(0);
    for (let t = 0; t < 10; t += DT) expect(Math.abs(gustAt(w, t + DT) - gustAt(w, t))).toBeLessThan(0.03);
  });
  it('wind pushes less than the mouse can hold against', () => {
    const strongest = Math.max(...chimneysTrack().winds.map((w) => Math.abs(w.push)));
    expect(strongest).toBeLessThan(tuning.balance.maxTorque * 0.4);
  });
});

it('tea soaks the biscuit: it rolls slower and grips better until it is swapped', () => {
  const speeds = [false, true].map((tea) => {
    const run = new Run(road({ length: 40, tea }));
    go(run, 5);
    return [run.rider.v, run.rider.soggy] as const;
  });
  expect(speeds[1]![1]).toBe(1);
  expect(speeds[1]![0]).toBeLessThan(speeds[0]![0] - 0.4);
});

it('nothing hangs or blows across a gap, and every plank lasts long enough to cross at walking pace', () => {
  for (const track of [linesTrack(), chimneysTrack()]) {
    for (const p of track.spoons) for (const g of track.gaps) expect(p.s < g.from - 4 || p.s > g.to + 3).toBe(true);
    for (const w of track.winds) for (const g of track.gaps) expect(w.to < g.from - 3 || w.from > g.to + 3).toBe(true);
    for (const p of track.planks) expect((p.to - p.from) / p.fuse).toBeLessThan(2.5);
  }
});
