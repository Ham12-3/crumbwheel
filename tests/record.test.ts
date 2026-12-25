import { expect, it } from 'vitest';
import { Recorder, report } from '../src/game/record.ts';
import { Bot } from '../src/sim/bot.ts';
import { NO_INPUT } from '../src/sim/rider.ts';
import { Run } from '../src/sim/run.ts';
import { sillTrack } from '../src/sim/tracks.ts';

const track = sillTrack();
it('writes down a whole ride, and matches what the game counted', () => {
  const run = new Run(track);
  const rec = new Recorder('sill', run);
  const bot = new Bot(3, { novice: true, delay: 0.3 });
  while (run.phase !== 'finished') {
    const keys = bot.next(run);
    run.step(keys);
    rec.follow(run, keys, false, 1000 / 120);
  }
  expect(rec.rides).toHaveLength(1);
  const r = rec.rides[0]!;
  expect([r.finished, r.falls.length, r.crystals, r.retries, r.fps]).toEqual([true, run.falls.length, run.crystals.size, 0, 120]);
  expect(r.seconds).toBeCloseTo(run.time, 0);
  expect(r.steered).not.toBeNull();
  expect(r.hopped).not.toBeNull();
});
it('counts retries, pauses and starting again, and keeps falls apart from retries', () => {
  const run = new Run(track);
  const rec = new Recorder('sill', run);
  const go = (seconds: number, lean = 0, paused = false): void => {
    for (let i = 0; i < seconds * 120; i++) {
      const keys = { ...NO_INPUT, lean };
      if (!paused) run.step(keys);
      rec.follow(run, keys, paused, 8);
    }
  };
  go(2);
  run.respawn();
  go(1);
  go(1, 0, true);
  // Past the rolled-up edge, where holding one way does end in a fall.
  run.lantern = track.lanterns[2]!;
  run.respawn();
  go(4, 1);
  expect(run.falls.length).toBeGreaterThan(0);
  run.restart();
  go(3);
  rec.close();
  expect(rec.rides).toHaveLength(2);
  expect(rec.rides[0]).toMatchObject({ finished: false, retries: 2, pauses: 1 });
  expect(rec.rides[1]).toMatchObject({ retries: 0, pauses: 0, falls: [] });
});
it('sends text that people can read and the tool can read back', () => {
  const text = report({ version: 1, device: 'Mac', screen: '1x1', steer: 'keys', rides: [], answers: { sill: { easy: 'OK', why: 'Yes', again: 'Yes', words: 'the "gull"\nis rude' } } });
  expect(JSON.parse(text.split('DATA ')[1]!).answers.sill.words).toBe('the "gull"\nis rude');
});
