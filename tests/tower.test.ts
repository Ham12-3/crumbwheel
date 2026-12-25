import { describe, expect, it } from 'vitest';
import { handAt } from '../src/sim/hazards.ts';
import { NO_INPUT } from '../src/sim/rider.ts';
import { Run } from '../src/sim/run.ts';
import { Track } from '../src/sim/track.ts';
import { towerTrack } from '../src/sim/tracks.ts';
import { DT, tuning } from '../src/sim/tuning.ts';

const h = tuning.hazard.hand;
const level = towerTrack();
const track = new Track('test', [{ length: 12, lantern: true }, { length: 8, width: 2.8, hand: { period: 7 } }, { length: 20 }, { length: 20, name: 'finish' }], { width: 4.8, surface: 'waffle' });
const hand = track.hands[0]!;
/** Rolls on to the hand `into` seconds after it came to rest. */
const ride = (into: number): Run => {
  const run = new Run(track);
  run.rider.s = 11;
  run.rider.x = 11;
  run.rider.v = 5;
  run.hazards.clock = into - 0.2 + hand.period * 3;
  for (let i = 0; i < 8 / DT && run.rider.s < 26 && !run.falls.length; i++) run.step(NO_INPUT);
  return run;
};

describe('clock hands', () => {
  it('lie still, tick for a second, then make one half turn', () => {
    let ticked = 0;
    let before = 0;
    for (let t = 0; t < hand.period - DT; t += DT) {
      const { angle, turning, soon } = handAt(hand, t);
      if (turning) expect(angle).toBeGreaterThanOrEqual(before - 1e-9);
      else expect(Math.abs(angle)).toBeLessThanOrEqual(h.jerk);
      if (!turning && soon > 0) ticked += DT;
      before = turning ? angle : 0;
    }
    expect(before).toBeCloseTo(Math.PI, 1);
    expect(ticked).toBeGreaterThan(1);
  });
  it('carry a mouse that crosses while they lie still', () => {
    for (const into of [0.1, 1, 2, 3]) expect(ride(into).falls, `${into} s`).toEqual([]);
  });
  it('drop one that is on them in the middle of a turn', () => {
    expect(ride(hand.period - h.turn - 0.4).falls).toHaveLength(1);
    expect(ride(hand.period - h.turn + 0.7).falls).toHaveLength(1);
  });
  it('are no road at all while upright, and level road again afterwards', () => {
    const { hazards } = new Run(track);
    const middle = hand.period - h.turn / 2;
    expect(hazards.deck(hand.s + 1, middle)!.solid).toBe(false);
    for (const u of [-3, 0, 3]) expect(hazards.deck(hand.s + u, hand.period + 0.5)).toMatchObject({ y: track.at(hand.s).y, solid: true });
    expect(hazards.deck(hand.s - hand.r - 1, middle)).toBeNull();
  });
  it('drop at the far end first, as a clock seen from outside does', () => {
    const { hazards } = new Run(track);
    const t = hand.period - h.turn + 0.3;
    expect(hazards.deck(hand.s + 2, t)!.y).toBeLessThan(hazards.deck(hand.s - 2, t)!.y);
  });
  it('on the level, lie on flat road, with a straight run up and long enough to cross at the usual speed', () => {
    for (const q of level.hands) {
      const y = level.at(q.s).y;
      for (let s = q.s - q.r; s <= q.s + q.r; s += 0.5) {
        expect(Math.abs(level.at(s).y - y)).toBeLessThan(0.05);
        expect(Math.abs(level.at(s).curvature)).toBeLessThan(1e-3);
      }
      expect(Math.abs(level.at(q.s - q.r - 4).curvature)).toBeLessThan(1e-3);
      expect(q.period - h.turn).toBeGreaterThan((q.r * 2) / tuning.speed.cruise + 2);
    }
  });
});

it('the road never comes near its own upper turns', () => {
  const list = level.samples.filter((_, i) => i % 5 === 0);
  for (const a of list) for (const b of list) if (b.s > a.s + 40 && Math.hypot(a.x - b.x, a.z - b.z) < 5) expect(b.y - a.y, `${a.s.toFixed(0)} m under ${b.s.toFixed(0)} m`).toBeGreaterThan(9);
});
