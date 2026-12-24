import { describe, expect, it } from 'vitest';
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { sillTrack } from '../src/sim/tracks.ts';

const track = sillTrack();
const ride = (seed: number, options: ConstructorParameters<typeof Bot>[1] = {}, until = 180): Run => {
  const run = new Run(track, 'classic');
  const bot = new Bot(seed, options);
  let spawns = 0;
  while (run.phase !== 'finished' && run.time < until) {
    run.step(bot.next(run));
    if (run.spawns !== spawns) {
      spawns = run.spawns;
      bot.reset();
    }
  }
  return run;
};

describe('bot on level 1, keys only, 0.2 s delay, classic', () => {
  it.each(Array.from({ length: 20 }, (_, i) => i + 1))('finishes in 60 to 120 s, run %d of 20', (seed) => {
    const run = ride(seed);
    expect(run.phase).toBe('finished');
    expect(run.time).toBeGreaterThan(60);
    expect(run.time).toBeLessThan(120);
  });
});

it('someone with slow reactions (0.35 s) does not fall in the first 15 s', () => {
  for (let seed = 1; seed <= 20; seed++) expect(ride(seed, { delay: 0.35 }, 15).falls.length).toBe(0);
});

it('has 50 crystals, and every one of them can be reached', () => {
  expect(track.crystals.length).toBe(50);
  const got = new Set<number>();
  for (let seed = 1; seed <= 20; seed++) {
    const run = ride(seed, { greedy: true });
    expect(run.crystals.size).toBeGreaterThan(42);
    run.crystals.forEach((c) => got.add(c));
  }
  expect([...track.crystals.keys()].filter((i) => !got.has(i))).toEqual([]);
});

it('crystals lie on the track, not over a gap or an edge', () => {
  for (const c of track.crystals) {
    expect(track.solidAt(c.s - 0.3) && track.solidAt(c.s + 0.3)).toBe(true);
    expect(Math.abs(c.e)).toBeLessThan(track.at(c.s).width / 2 - 0.5);
  }
});

it('the first crack can be rolled over, but the later gaps have to be hopped', () => {
  const roll = (gap: number): string => {
    const run = new Run(track, 'classic');
    const g = track.gaps[gap]!;
    Object.assign(run.rider, { ...track.point(g.from - 2, 0), s: g.from - 2, psi: track.at(g.from).heading, v: 5 });
    while (run.phase === 'riding' && run.rider.s < g.to + 2) run.step({ lean: 0, throttle: 0, hop: false });
    return run.phase;
  };
  expect([roll(0), roll(1), roll(2)]).toEqual(['riding', 'down', 'down']);
});

it('crystals stay collected after a fall and come back on a fresh start', () => {
  const run = ride(1, {}, 20);
  const had = run.crystals.size;
  expect(had).toBeGreaterThan(0);
  run.respawn();
  expect(run.crystals.size).toBe(had);
  run.restart();
  expect(run.crystals.size).toBe(0);
});
