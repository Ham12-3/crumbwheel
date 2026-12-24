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

export const TRACKS = { corner: cornerTrack, m1: testTrack, surfaces: surfaceTrack };
export type TrackId = keyof typeof TRACKS;
