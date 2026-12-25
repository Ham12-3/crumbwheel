import { describe, expect, it } from 'vitest';
import { leanFromTilt, tiltDegrees } from '../src/game/tilt.ts';

const rad = Math.PI / 180;
/** What the browser reports for a phone turned `turned`, leant back `back` degrees from flat, then steered `roll` degrees to the right. */
function held(turned: number, back: number, roll: number): [number, number] {
  // Up, in screen directions: right, top, out of the glass. Steering turns it about the line you look along.
  const up = [-Math.sin(roll * rad), Math.sin(back * rad) * Math.cos(roll * rad), Math.cos(back * rad) * Math.cos(roll * rad)];
  // The same in the phone's own directions.
  const [sx, sy, z] = up as [number, number, number];
  const [x, y] = ({ 0: [sx, sy], 90: [sy, -sx], 180: [-sx, -sy], 270: [-sy, sx] } as Record<number, [number, number]>)[turned]!;
  // Undoes up = (-cos b sin g, sin b, cos b cos g). The glass always faces up a little here, so there is one answer.
  return [Math.asin(y) / rad, Math.atan2(-x, z) / rad];
}

describe.each([0, 90, 180, 270])('phone turned %i degrees', (turned) => {
  it.each([0, 30, 60, 85])('steers the same leant back %i degrees', (back) => {
    const at = (roll: number): number => leanFromTilt(tiltDegrees(...held(turned, back, roll), turned));
    expect(at(0)).toBeCloseTo(0, 6);
    expect(at(1)).toBeCloseTo(0, 6);
    expect(at(10)).toBeCloseTo(8.5 / 24.5, 3);
    expect(at(-10)).toBeCloseTo(-8.5 / 24.5, 3);
    expect(at(27)).toBe(1);
    expect(at(-27)).toBe(-1);
  });
});
