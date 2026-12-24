import { expect, it } from 'vitest';
import { makeRng } from '../src/sim/math.ts';
import { Run } from '../src/sim/run.ts';
import { testTrack } from '../src/sim/tracks.ts';

it('a clumsy player mashing keys still sees nearly every fall coming', () => {
  const track = testTrack();
  const warnings: number[] = [];
  for (let seed = 1; seed <= 20; seed++) {
    const rng = makeRng(seed);
    const run = new Run(track, 'classic');
    let lean = 0;
    let throttle = 0;
    let next = 0;
    while (run.time < 45 && run.phase !== 'finished') {
      let hop = false;
      if (run.time >= next) {
        next = run.time + 0.1 + rng() * 0.6;
        lean = Math.floor(rng() * 3) - 1;
        throttle = rng() < 0.25 ? -1 : rng() < 0.3 ? 1 : 0;
        hop = rng() < 0.15;
      }
      run.step({ lean, throttle, hop });
    }
    warnings.push(...run.falls.map((f) => f.warning));
  }
  expect(warnings.length).toBeGreaterThan(100);
  expect(warnings.filter((w) => w < 0.5).length / warnings.length).toBeLessThan(0.02);
  expect(Math.min(...warnings)).toBeGreaterThan(0.35);
}, 30000);
