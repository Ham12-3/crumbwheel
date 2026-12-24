import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { tightestRadius } from '../src/sim/balance.ts';
import { FOOT_SWEEP, footAt } from '../src/sim/gait.ts';
import { rad } from '../src/sim/math.ts';
import { NO_INPUT, spawnRider, stepRider } from '../src/sim/rider.ts';
import type { FallCause, Rider, RiderInput } from '../src/sim/rider.ts';
import { Run } from '../src/sim/run.ts';
import { Track } from '../src/sim/track.ts';
import type { Piece } from '../src/sim/track.ts';
import { surfaceTrack, testTrack } from '../src/sim/tracks.ts';
import { DT, tuning } from '../src/sim/tuning.ts';

const make = (pieces: Piece[], width = 4, surface: 'wafer' | 'waffle' = 'wafer'): Track =>
  new Track('test', pieces, { width, surface });
const input = (p: Partial<RiderInput>): RiderInput => ({ ...NO_INPUT, ...p });

function ride(track: Track, r: Rider, seconds: number, act: (t: number, r: Rider) => RiderInput = () => NO_INPUT): FallCause | null {
  for (let t = 0; t < seconds; t += DT) {
    const cause = stepRider(r, act(t, r), track, 'classic', DT);
    if (cause) return cause;
  }
  return null;
}

describe('speed', () => {
  const flat = make([{ length: 400 }]);
  it('settles at cruise with no keys and at top speed with W', () => {
    const r = spawnRider(flat, 1, 0);
    ride(flat, r, 6);
    expect(r.v).toBeCloseTo(5, 1);
    ride(flat, r, 6, () => input({ throttle: 1 }));
    expect(r.v).toBeCloseTo(9, 1);
  });
  it('brakes harder than it accelerates, and stops without rolling back', () => {
    expect(tuning.speed.brake).toBeGreaterThan(tuning.speed.accel);
    const r = spawnRider(flat, 1, 9);
    ride(flat, r, 1.5, () => input({ throttle: -1 }));
    expect(r.v).toBe(0);
  });
  it('slopes add and remove speed', () => {
    const speedOn = (grade: number): number => {
      const t = make([{ length: 100, grade }]);
      const r = spawnRider(t, 1, 5);
      ride(t, r, 5);
      return r.v;
    };
    expect(speedOn(0.13)).toBeLessThan(4.6);
    expect(speedOn(-0.13)).toBeGreaterThan(5);
  });
});

describe('hop', () => {
  const flat = make([{ length: 100 }]);
  const gap = make([{ length: 20 }, { length: 2.5, gap: true }, { length: 40 }]);
  const cross = (pressAt: number): FallCause | null => {
    const r = spawnRider(gap, 5, 5);
    let pressed = false;
    return ride(gap, r, 5, (_, q) => {
      const hop: boolean = !pressed && q.s >= pressAt;
      if (hop) pressed = true;
      return input({ hop });
    });
  };
  it('reaches the tuned height', () => {
    const r = spawnRider(flat, 5, 5);
    let top = 0;
    ride(flat, r, 1, (t) => ((top = Math.max(top, r.y)), input({ hop: t === 0 })));
    expect(top).toBeCloseTo(tuning.hop.height, 1);
    expect(r.grounded).toBe(true);
  });
  it('rolling into the gap without a hop falls', () => expect(cross(999)).not.toBeNull());
  it('a normal hop clears the gap', () => expect(cross(18.5)).toBeNull());
  it('coyote time: a hop pressed 0.1 s after the edge still works', () => expect(cross(20 + 5 * 0.1)).toBeNull());
  it('a hop pressed 0.2 s after the edge is too late', () => expect(cross(20 + 5 * 0.2)).not.toBeNull());
  it('buffer: a hop pressed just before landing fires on landing', () => {
    const landings = (gapBefore: number): number => {
      const r = spawnRider(flat, 5, 5);
      const air = 2 * Math.sqrt((2 * tuning.hop.height) / tuning.balance.gravity);
      const again = Math.round((air - gapBefore) / DT);
      for (let i = 0; i < (air + 0.3) / DT; i++) stepRider(r, input({ hop: i === 0 || i === again }), flat, 'classic', DT);
      return r.grounded ? 0 : 1;
    };
    expect(landings(0.08)).toBe(1);
    expect(landings(0.25)).toBe(0);
  });
  it('lean carries through the air and wobbles the landing in the same direction', () => {
    const land = (phi: number): number => {
      const r = spawnRider(flat, 5, 5);
      r.phi = phi;
      let w = 0;
      ride(flat, r, 1.2, (t) => {
        if (r.landings === 1 && w === 0) w = r.w;
        return input({ hop: t === 0 });
      });
      return w;
    };
    expect(land(rad(15))).toBeGreaterThan(0.2);
    expect(land(rad(-15))).toBeCloseTo(-land(rad(15)), 5);
    expect(land(rad(20))).toBeGreaterThan(land(rad(8)));
  });
});

describe('surfaces', () => {
  it('waffle bumps come from the pocket shape and never knock a straight rider over', () => {
    const t = make([{ length: 200 }], 4, 'waffle');
    for (const e of [0, 0.1, 0.25, 0.4]) {
      const r = spawnRider(t, 2, 5);
      const p = t.point(2, e);
      r.x = p.x; r.z = p.z; r.e = e;
      let sink = 0;
      expect(ride(t, r, 6, () => ((sink = Math.max(sink, r.sink)), NO_INPUT))).toBeNull();
      expect(sink).toBeLessThanOrEqual(tuning.surfaces.waffle.pocketDepth);
    }
  });
  it('butter slides, wafer does not', () => {
    const slide = (surface: 'butter' | 'wafer'): number => {
      const t = new Track('t', [{ length: 200 }], { width: 60, surface });
      const r = spawnRider(t, 2, 5);
      let worst = 0;
      ride(t, r, 1, () => ((worst = Math.max(worst, Math.abs(r.slip))), input({ lean: 0.6 })));
      return worst;
    };
    expect(slide('wafer')).toBeLessThan(0.05);
    expect(slide('butter')).toBeGreaterThan(0.3);
  });
  it('honey is slow', () => {
    const t = new Track('t', [{ length: 200 }], { width: 4, surface: 'honey' });
    const r = spawnRider(t, 2, 5);
    ride(t, r, 5);
    expect(r.v).toBeLessThan(3);
  });
});

describe('falling', () => {
  const causes: [string, Track, RiderInput, number][] = [
    ['steering off the edge', make([{ length: 200 }]), input({ lean: 1 }), 5],
    ['steering gently off the edge', make([{ length: 200 }]), input({ lean: 0.25 }), 5],
    ['running off a bend', make([{ length: 10 }, { radius: 8, angle: 90 }, { length: 40 }]), NO_INPUT, 7],
    ['rolling into a gap', make([{ length: 20 }, { length: 4, gap: true }, { length: 40 }]), NO_INPUT, 5],
    ['rolling into a gap at top speed', make([{ length: 40 }, { length: 7, gap: true }, { length: 40 }]), input({ throttle: 1 }), 9],
  ];
  it.each(causes)('%s: the mouse shows it at least 0.5 s before', (_, track, held, speed) => {
    const run = new Run(track);
    run.rider = spawnRider(track, 2, speed);
    for (let i = 0; i < 20 / DT && !run.falls.length; i++) run.step(held);
    expect(run.falls.length).toBe(1);
    expect(run.falls[0]!.warning).toBeGreaterThanOrEqual(0.5);
  });
  it('losing balance when stopped is shown at least 0.5 s before, even in pure', () => {
    const track = make([{ length: 100 }]);
    const run = new Run(track, 'pure');
    run.rider = spawnRider(track, 5, 0);
    run.rider.phi = rad(2);
    for (let i = 0; i < 20 / DT && !run.falls.length; i++) run.step(input({ throttle: -1 }));
    expect(run.falls[0]!.cause).toBe('balance');
    expect(run.falls[0]!.warning).toBeGreaterThanOrEqual(0.5);
  });
  it('rolls again from the last lantern in under 0.8 s', () => {
    const track = make([{ length: 10, lantern: true }, { length: 10, lantern: true }, { length: 3, gap: true }, { length: 20 }]);
    const run = new Run(track);
    while (!run.falls.length) run.step(NO_INPUT);
    let t = 0;
    while (run.phase === 'down') {
      run.step(NO_INPUT);
      t += DT;
    }
    expect(t).toBeLessThan(0.8);
    expect(run.rider.s).toBeCloseTo(track.lanterns[1]!, 5);
    expect(run.rider.v).toBeGreaterThan(0);
  });
});

describe('feet', () => {
  it('a planted foot moves exactly with the biscuit surface', () => {
    const d = 0.001;
    for (const side of [0, 1] as const) {
      for (let a = 0; a < 20; a += 0.013) {
        const p = footAt(a, side);
        const q = footAt(a + d, side);
        if (p.planted && q.planted && Math.abs(q.angle - p.angle) < FOOT_SWEEP) expect(q.angle - p.angle).toBeCloseTo(d, 9);
      }
    }
  });
  it('at least one foot is always down', () => {
    for (let a = 0; a < 20; a += 0.01) expect(footAt(a, 0).planted || footAt(a, 1).planted).toBe(true);
  });
});

describe('track rules', () => {
  it.each([['test track', testTrack()], ['surface sampler', surfaceTrack()]])('%s', (_, track) => {
    let jump = 0;
    track.samples.forEach((q, i) => {
      const next = track.samples[i + 1];
      if (next) jump = Math.max(jump, Math.abs(next.curvature - q.curvature));
      if (q.curvature) {
        const radius = 1 / Math.abs(q.curvature);
        expect(radius).toBeGreaterThanOrEqual(6 - 1e-6);
        expect(radius).toBeGreaterThan(tightestRadius(q.speed) * 1.2);
        // The bend must also be possible with the grip there.
        expect(q.speed ** 2 / radius).toBeLessThan(tuning.surfaces[q.surface].grip * tuning.balance.gravity);
      }
      if (q.width < 2) expect(Math.abs(q.curvature)).toBeLessThan(1e-6);
    });
    // Bends ease in: the curve never changes by more than 1/m per 10 cm step of this size.
    expect(jump).toBeLessThan(0.006);
  });
  it('never crosses close to itself', () => {
    const q = testTrack().samples;
    for (let i = 0; i < q.length; i += 5)
      for (let j = i + 150; j < q.length; j += 5) expect(Math.hypot(q[i]!.x - q[j]!.x, q[i]!.z - q[j]!.z)).toBeGreaterThan(6);
  });
});

it('the simulation never imports three.js', () => {
  for (const f of readdirSync('src/sim')) expect(readFileSync(`src/sim/${f}`, 'utf8')).not.toMatch(/from ['"]three/);
});
