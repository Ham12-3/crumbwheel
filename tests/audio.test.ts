import { describe, expect, it } from 'vitest';
import { LAYERS, barNotes, ending } from '../src/audio/score.ts';
import { COUNTS, NAMES, RATE, makeSound } from '../src/audio/synth.ts';
import { makeRng } from '../src/sim/math.ts';
import { TRACKS } from '../src/sim/tracks.ts';

const LOOPS = ['rumble', 'crunch', 'windL', 'windR', 'city', 'china', 'pour'];

describe('sounds', () => {
  it.each(NAMES)('%s is clean: no broken values, no clipping, no silence', (name) => {
    const x = makeSound(name);
    let peak = 0;
    let broken = 0;
    for (const v of x) {
      if (!Number.isFinite(v)) broken++;
      peak = Math.max(peak, Math.abs(v));
    }
    expect(broken).toBe(0);
    expect(peak).toBeGreaterThan(0.2);
    expect(peak).toBeLessThanOrEqual(0.81);
  });

  it.each(NAMES.filter((n) => !LOOPS.includes(n)))('%s starts and ends in silence, so it never clicks', (name) => {
    const x = makeSound(name);
    expect(Math.abs(x[0]!)).toBeLessThan(0.02);
    expect(Math.abs(x.at(-1)!)).toBeLessThan(0.02);
  });

  it.each(LOOPS)('%s loops without a jump at the seam', (name) => {
    const x = makeSound(name);
    let biggest = 0;
    for (let i = 1; i < x.length; i++) biggest = Math.max(biggest, Math.abs(x[i]! - x[i - 1]!));
    expect(Math.abs(x[0]! - x.at(-1)!)).toBeLessThanOrEqual(biggest);
  });

  it('has several takes of everything heard often', () => {
    for (const [name, n] of Object.entries(COUNTS)) {
      expect(n).toBeGreaterThanOrEqual(3);
      for (let i = 0; i < n; i++) expect(NAMES).toContain(`${name}${i}`);
      expect(makeSound(`${name}0`)).not.toEqual(makeSound(`${name}1`));
    }
  });

  it('the fall is a short squeak, a pause, then a soft landing', () => {
    const x = makeSound('fall0');
    const loud = (a: number, b: number): number => Math.sqrt(x.slice(a * RATE, b * RATE).reduce((s, v) => s + v * v, 0) / ((b - a) * RATE));
    expect(loud(0.05, 0.4)).toBeGreaterThan(20 * loud(0.8, 1.0));
    expect(loud(1.07, 1.2)).toBeGreaterThan(10 * loud(0.8, 1.0));
  });
});

describe('music', () => {
  it('has a new instrument for each of the first six lanterns, and level 1 has them all', () => {
    expect(Object.values(LAYERS).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(TRACKS.sill().lanterns.length).toBeGreaterThanOrEqual(6);
  });

  it('stays in D major, and leaves room between notes', () => {
    const rng = makeRng(1);
    const inKey = new Set([2, 4, 6, 7, 9, 11, 1]);
    for (let bar = 0; bar < 32; bar++) {
      const notes = barNotes(bar, rng);
      for (const n of notes) if (n.instrument !== 'shake') expect(inKey.has(n.midi % 12)).toBe(true);
      expect(notes.filter((n) => n.instrument === 'box').length).toBeLessThanOrEqual(3);
    }
    for (const n of ending()) expect(inKey.has(n.midi % 12)).toBe(true);
  });
});
