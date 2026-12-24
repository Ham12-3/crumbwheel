import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { cornerTrack } from '../src/sim/tracks.ts';

describe('bot on the beauty corner, keys only, 0.2 s delay, classic', () => {
  const track = cornerTrack();
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('finishes without falling, run %d of 20', (seed) => {
    const run = new Run(track);
    const bot = new Bot(seed);
    while (run.phase !== 'finished' && run.time < 60) run.step(bot.next(run));
    expect(run.phase).toBe('finished');
    expect(run.falls.length).toBe(0);
  });
});
