import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { testTrack } from '../src/sim/tracks.ts';

describe('bot on the test track, keys only, 0.2 s delay, classic', () => {
  const track = testTrack();
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('finishes, run %d of 20', (seed) => {
    const run = new Run(track);
    const bot = new Bot(seed);
    while (run.phase !== 'finished' && run.time < 150) run.step(bot.next(run));
    expect(run.phase).toBe('finished');
  });
  it('nobody who rides sensibly falls in the first 15 s', () => {
    const run = new Run(testTrack());
    const bot = new Bot(99);
    while (run.time < 15) run.step(bot.next(run));
    expect(run.falls.length).toBe(0);
  });
});

