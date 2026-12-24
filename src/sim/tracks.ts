import { Track } from './track.ts';

/** The M1 test track: eased bends, a slope up and down, a gap and a narrow plank. */
export const testTrack = (): Track =>
  new Track(
    'M1 test track',
    [
      { length: 24, lantern: true, name: 'start' },
      { radius: 14, angle: 60, ease: 5, name: 'firstBend' },
      { length: 8 },
      { radius: 10, angle: -75, ease: 5, name: 'sBend' },
      { radius: 10, angle: 75, ease: 5 },
      { length: 16, lantern: true, name: 'runUp' },
      { length: 2.5, gap: true, name: 'gap' },
      { length: 16, name: 'landing' },
      { radius: 9, angle: -70, ease: 5 },
      { length: 6, lantern: true },
      { length: 20, grade: 0.13, name: 'climb' },
      { length: 5 },
      { radius: 10, angle: -90, ease: 5, name: 'plateau' },
      { length: 5 },
      { length: 18, grade: -0.13, name: 'descent', width: 4.4, speed: 7 },
      { radius: 16, angle: 80, ease: 7, width: 5, speed: 7, name: 'fastBend' },
      { length: 10, lantern: true },
      { length: 12, width: 1.5, surface: 'wafer', name: 'plank' },
      { length: 9 },
      { radius: 7, angle: 80, ease: 5, name: 'tightBends' },
      { radius: 6.5, angle: -80, ease: 5 },
      { length: 14 },
      { length: 14, name: 'finish' },
    ],
    { width: 3.8, surface: 'waffle' },
  );

/**
 * Level 1, Bakery window sill. Each part teaches one thing alone, then mixes it with something already learnt.
 * Bends come in pairs, so the road keeps close to the ridge that holds it up.
 */
export const sillTrack = (): Track =>
  new Track(
    'Bakery window sill',
    [
      // Rolling and leaning. Extra wide and very gentle, so nobody falls in the first 15 seconds.
      { length: 26, width: 5, lantern: true, name: 'start', crystals: { count: 3, from: 0 } },
      { radius: 20, angle: -28, ease: 6, width: 5.4, name: 'firstBend', crystals: { count: 5, from: -0.5 } },
      { length: 8, width: 5.4 },
      { radius: 20, angle: 28, ease: 6, width: 5.4, crystals: { count: 4, from: 0.5 } },
      // Hopping. The first crack is narrow enough to roll over, so missing it costs only a wobble.
      { length: 14, lantern: true, name: 'crackAhead' },
      { length: 0.7, gap: true, name: 'crack' },
      { length: 4 },
      { length: 7, crystals: { count: 4, from: 0 } },
      { radius: 15, angle: 35, ease: 5, name: 'parapet', crystals: { count: 4, from: 0.5 } },
      { length: 5 },
      { radius: 15, angle: -35, ease: 5 },
      // Speed. Up over the party wall and down the other side into a wide bend.
      { length: 8, lantern: true },
      { length: 16, grade: 0.11, name: 'climb', crystals: { count: 3, from: -0.5, to: 0.5 } },
      { length: 5 },
      { length: 15, grade: -0.13, width: 4.4, speed: 6.5, name: 'descent' },
      { radius: 18, angle: -40, ease: 7, width: 4.8, speed: 6.5, name: 'fastBend', crystals: { count: 5, from: -1 } },
      { length: 5, width: 4.4 },
      { radius: 13, angle: 40, ease: 5, crystals: { count: 4, from: 0.5 } },
      // A hop that has to be made.
      { length: 16, lantern: true, name: 'gapAhead' },
      { length: 1.7, gap: true, name: 'gap' },
      { length: 5, width: 4.4, name: 'landing' },
      { length: 9, width: 4.4, crystals: { count: 4, from: 0 } },
      // Leaning again, tighter.
      { radius: 13, angle: 40, ease: 5, width: 4.4, name: 'sBend', crystals: { count: 3, from: 0.5, to: 1 } },
      { length: 4, width: 4.4 },
      { radius: 13, angle: -40, ease: 5, width: 4.4 },
      // The alley: nothing below but fog.
      { length: 7, lantern: true, name: 'alleyAhead' },
      { length: 24, width: 3.4, name: 'alley', crystals: { count: 3, from: 0 } },
      { length: 8 },
      // Everything together: a bend, a hop, then a downhill S.
      { length: 12, grade: 0.12, lantern: true, name: 'lastClimb' },
      { length: 4 },
      { radius: 14, angle: -26, ease: 5 },
      { length: 11, name: 'lastGapAhead' },
      { length: 2, gap: true, name: 'lastGap' },
      { length: 5, width: 4.4 },
      { length: 7, width: 4.4, crystals: { count: 3, from: 0 } },
      { radius: 14, angle: 52, ease: 5, width: 4.6, lantern: true, grade: -0.05, name: 'lastBends', crystals: { count: 3, from: 0.5 } },
      { length: 3, width: 4.6, grade: -0.05 },
      { radius: 14, angle: -26, ease: 5, width: 4.4, grade: -0.05 },
      { length: 12, name: 'homeStraight', crystals: { count: 2, from: 0 } },
      { length: 16, width: 4.4, name: 'finish' },
    ],
    { width: 3.8, surface: 'waffle' },
  );

/** M2: the beauty corner. A short waffle road leaving a roof ridge at sunrise. */
export const cornerTrack = (): Track =>
  new Track(
    'Sunrise corner',
    [
      { length: 14, lantern: true, name: 'start' },
      { radius: 14, angle: -30, ease: 5, lantern: true, name: 'corner' },
      { length: 7, name: 'overlook' },
      { radius: 14, angle: 30, ease: 5, name: 'back' },
      { length: 10, lantern: true, name: 'runOut' },
      { length: 14, name: 'finish' },
    ],
    { width: 3.8, surface: 'waffle' },
  );

/** Every surface in a row, each with a gentle bend. Open with ?track=surfaces */
export const surfaceTrack = (): Track =>
  new Track(
    'Surface sampler',
    [
      { length: 16, lantern: true, name: 'start' },
      ...(['wafer', 'china', 'butter', 'honey'] as const).flatMap((surface) => [
        { length: 8, surface, name: surface },
        // Butter barely grips, so its bend is much wider.
        surface === 'butter'
          ? { radius: 45, angle: 22, ease: 8, surface }
          : { radius: 16, angle: surface === 'wafer' ? 50 : -50, ease: 5, surface },
        { length: 10, lantern: true },
      ]),
      { length: 14, name: 'finish' },
    ],
    { width: 5, surface: 'waffle' },
  );

export const TRACKS = { sill: sillTrack, corner: cornerTrack, m1: testTrack, surfaces: surfaceTrack };
export type TrackId = keyof typeof TRACKS;
