/** Section 4 of GAME_SPEC.md, number by number. */
import { describe, expect, it } from 'vitest';
import { stepLean, tightestRadius, yawRateFor } from '../src/sim/balance.ts';
import type { Lean } from '../src/sim/balance.ts';
import { deg, rad } from '../src/sim/math.ts';
import { DT, tuning } from '../src/sim/tuning.ts';
import type { AssistMode } from '../src/sim/tuning.ts';

const fall = rad(tuning.balance.fallLeanDeg);
const step = (l: Lean, v: number, input: number, mode: AssistMode): void =>
  stepLean(l, v, input, tuning.assist[mode], v * yawRateFor(l.phi, v), DT);

/** Seconds until falling with no input after a 2 degree nudge. */
function handsOff(v: number, mode: AssistMode): number {
  const l: Lean = { phi: rad(2), w: 0 };
  for (let t = DT; t < 60; t += DT) {
    step(l, v, 0, mode);
    if (Math.abs(l.phi) > fall) return t;
  }
  return Infinity;
}

/** A player who sees everything 0.2 s late and presses the opposite key. */
function savesShove(v: number, shove: number): boolean {
  const l: Lean = { phi: 0, w: rad(shove) };
  const seen: Lean[] = [];
  for (let i = 0; i < 6 / DT; i++) {
    seen.push({ ...l });
    const old = seen[i - 24];
    const p = old ? old.phi + 0.25 * old.w : 0;
    step(l, v, Math.abs(p) > rad(3) ? -Math.sign(p) : 0, 'classic');
    if (Math.abs(l.phi) > fall) return false;
  }
  return true;
}
const biggestShove = (v: number): number => {
  let s = 0;
  while (s < 400 && savesShove(v, s + 2)) s += 2;
  return s;
};

describe('hands off after a 2 degree nudge', () => {
  it('pure falls in about 1.3 s when stopped', () => expect(handsOff(0, 'pure')).toBeCloseTo(1.3, 1));
  it('pure falls in about 2.3 s at 3 m/s', () => expect(handsOff(3, 'pure')).toBeCloseTo(2.3, 1));
  it.each([5, 6, 7, 8, 9])('pure never falls at %d m/s', (v) => expect(handsOff(v, 'pure')).toBe(Infinity));
  it('classic falls in about 2.1 s when stopped', () => expect(handsOff(0, 'classic')).toBeCloseTo(2.1, 1));
  it('cosy stays up when stopped', () => expect(handsOff(0, 'cosy')).toBe(Infinity));
});

describe('leaning', () => {
  it.each([3, 5, 9])('reaches 63% of full lean in about 0.4 s at %d m/s', (v) => {
    const l: Lean = { phi: 0, w: 0 };
    let t = 0;
    while (l.phi < 0.632 * rad(tuning.balance.maxLeanDeg)) {
      step(l, v, 1, 'classic');
      t += DT;
    }
    expect(t).toBeGreaterThan(0.33);
    expect(t).toBeLessThan(0.45);
  });
  it('holding full lean when stopped stays well clear of the fall angle', () => {
    const l: Lean = { phi: 0, w: 0 };
    for (let i = 0; i < 1200; i++) step(l, 0, 1, 'classic');
    expect(deg(l.phi)).toBeGreaterThan(28);
    expect(deg(l.phi)).toBeLessThan(33);
  });
  it('turns tighter when slow, and tells us the bend limits', () => {
    expect(tightestRadius(5)).toBeCloseTo(4.4, 0);
    expect(tightestRadius(7)).toBeCloseTo(8.1, 0);
    expect(tightestRadius(9)).toBeCloseTo(13.5, 0);
  });
});

describe('saving a sideways shove with 0.2 s reactions, classic', () => {
  it('about 110 deg/s when stopped', () => {
    expect(biggestShove(0)).toBeGreaterThanOrEqual(105);
    expect(biggestShove(0)).toBeLessThan(125);
  });
  it('about 170 deg/s at 5 m/s', () => {
    expect(biggestShove(5)).toBeGreaterThanOrEqual(165);
    expect(biggestShove(5)).toBeLessThan(185);
  });
});
