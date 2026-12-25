import { describe, expect, it } from 'vitest';
import { GhostWriter, ghostAt, keepBest, loadBest, medalFor, nextMedal, roadMark } from '../src/game/records.ts';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { LEVELS, TRACKS } from '../src/sim/tracks.ts';
import type { TrackId } from '../src/sim/tracks.ts';

const ride = (id: TrackId, options: ConstructorParameters<typeof Bot>[1], seed = 1): { run: Run; writer: GhostWriter; seen: { t: number; s: number; e: number; down: boolean }[] } => {
  const run = new Run(TRACKS[id]());
  const writer = new GhostWriter();
  const bot = new Bot(seed, options);
  const seen: { t: number; s: number; e: number; down: boolean }[] = [];
  let spawns = 0;
  while (run.phase !== 'finished' && run.time < 200) {
    // The writer sees each step's end, so its first mark is one step in.
    run.step(bot.next(run));
    writer.step(run);
    seen.push({ t: run.time, s: run.rider.s, e: run.rider.e, down: run.phase === 'down' });
    if (run.spawns !== spawns) {
      spawns = run.spawns;
      bot.reset();
    }
  }
  return { run, writer, seen };
};
const shelf = (): Pick<Storage, 'getItem' | 'setItem'> => {
  const m = new Map<string, string>();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => void m.set(k, v) };
};

describe.each(LEVELS)('medals on %s', (id) => {
  it('a clean, easy ride is silver with keys and gold on a phone', () => {
    const t = ride(id, {}).run.time;
    expect([medalFor(id, t, false), medalFor(id, t, true)]).toEqual(['silver', 'gold']);
  });
  it('gold with keys can be done, in a hurry', () => {
    const times = [1, 2, 3, 4, 5, 6].map((seed) => ride(id, { pace: 1.7 }, seed).run.time);
    expect(medalFor(id, Math.min(...times), false)).toBe('gold');
  });
  it('says what to aim for next', () => {
    expect(nextMedal(id, 999, false)?.medal).toBe('bronze');
    expect(nextMedal(id, 1, false)).toBeNull();
  });
});

describe('ghost', () => {
  it('retraces the ride to within a few centimetres, and hides while the mouse is off the road', () => {
    const { run, writer, seen } = ride('sill', { novice: true, delay: 0.3 }, 5);
    const marks = writer.ghost!;
    expect(run.falls.length).toBeGreaterThan(0);
    let hidden = 0;
    for (let i = 60; i < seen.length - 60; i += 7) {
      const g = ghostAt(marks, seen[i]!.t);
      if (!g) { hidden++; continue; }
      if (seen[i]!.down || seen[i - 13]!.down || seen[i + 13]!.down) continue;
      expect(Math.abs(g.s - seen[i]!.s)).toBeLessThan(0.12);
      expect(Math.abs(g.e - seen[i]!.e)).toBeLessThan(0.05);
    }
    expect(hidden).toBeGreaterThan(5);
    expect(ghostAt(marks, 999)).toBeNull();
    expect(JSON.stringify(marks).length).toBeLessThan(30000);
  });
  it('starts afresh when the level does', () => {
    const run = new Run(TRACKS.sill());
    const writer = new GhostWriter();
    const go = (n: number): void => { for (let i = 0; i < n; i++) { run.step({ lean: 0, throttle: 0, hop: false }); writer.step(run); } };
    go(600);
    run.restart();
    go(120);
    expect(writer.ghost!.length).toBe(40);
  });
});

it('keeps only the best, and forgets it if the road changes', () => {
  const store = shelf();
  const road = roadMark(TRACKS.sill());
  expect(road).toBe(roadMark(TRACKS.sill()));
  expect(road).not.toBe(roadMark(TRACKS.lines()));
  expect(keepBest(store, 'sill', road, 90, [1])).toBeNull();
  expect(keepBest(store, 'sill', road, 95, [2])?.seconds).toBe(90);
  expect(loadBest(store, 'sill', road)).toEqual({ seconds: 90, road, ghost: [1] });
  keepBest(store, 'sill', road, 80, [3]);
  expect(loadBest(store, 'sill', road)?.seconds).toBe(80);
  expect(loadBest(store, 'sill', 'another road')).toBeNull();
  expect(loadBest({ getItem: () => '{broken', setItem: () => {} }, 'sill')).toBeNull();
});
