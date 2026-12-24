import { describe, expect, it } from 'vitest';
import { tightestRadius } from '../src/sim/balance.ts';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { Track } from '../src/sim/track.ts';
import type { Piece } from '../src/sim/track.ts';

const make = (pieces: Piece[], width: number): Track => new Track('test', pieces, { width, surface: 'wafer' });

describe('bot with a 0.2 s delay, keys only', () => {
  const cases = [6, 8, 10, 14].flatMap((radius) => [2, 3, 4, 5, 6, 7].map((v) => ({ radius, v })));
  it.each(cases.filter((c) => c.radius > tightestRadius(c.v) * 1.3))(
    'S-bends of radius $radius at $v m/s stay within 1.1 m',
    ({ radius, v }) => {
      const bend = { radius, ease: 5 };
      const track = make([{ length: 12 }, ...[60, -60, 60, -60].map((angle) => ({ ...bend, angle: Math.max(60, (7 * 57.3) / radius + 5) * Math.sign(angle) })), { length: 12 }], 12);
      const run = new Run(track);
      const bot = new Bot(3);
      let worst = 0;
      while (run.phase === 'riding') {
        run.rider.v = v;
        run.step({ ...bot.next(run), throttle: 0 });
        worst = Math.max(worst, Math.abs(run.rider.e));
      }
      expect(run.phase).toBe('finished');
      expect(worst).toBeLessThan(1.1);
    },
  );
});
