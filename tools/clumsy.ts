/** A clumsy player mashing keys at random: does every fall still get at least 0.5 s of warning? */
import { makeRng } from '../src/sim/math.ts';
import { Run } from '../src/sim/run.ts';
import { testTrack } from '../src/sim/tracks.ts';
import { DT } from '../src/sim/tuning.ts';
import type { AssistMode } from '../src/sim/tuning.ts';

const track = testTrack();
for (const mode of ['cosy', 'classic', 'pure'] as AssistMode[]) {
  const all: { cause: string; warning: number; at: number }[] = [];
  for (let seed = 1; seed <= 40; seed++) {
    const rng = makeRng(seed);
    const run = new Run(track, mode);
    let lean = 0, throttle = 0, next = 0;
    while (run.time < 60 && run.phase !== 'finished') {
      let hop = false;
      if (run.time >= next) {
        next = run.time + 0.1 + rng() * 0.6;
        lean = Math.floor(rng() * 3) - 1;
        throttle = rng() < 0.25 ? -1 : rng() < 0.3 ? 1 : 0;
        hop = rng() < 0.15;
      }
      run.step({ lean, throttle, hop });
      if (![run.rider.x, run.rider.y, run.rider.phi, run.rider.v].every(Number.isFinite)) throw new Error(`broken numbers, seed ${seed}, step ${run.time / DT}`);
    }
    all.push(...run.falls);
  }
  const w = all.map((f) => f.warning).sort((a, b) => a - b);
  const causes = Object.entries(Object.groupBy(all, (f) => f.cause)).map(([c, l]) => `${c} ${l!.length} (shortest ${Math.min(...l!.map((f) => f.warning)).toFixed(2)}s)`);
  console.log(`${mode}: ${all.length} falls, ${w.filter((x) => x < 0.5).length} with under 0.5 s warning, median ${w[w.length >> 1]?.toFixed(2)}s; ${causes.join(', ')}`);
}
