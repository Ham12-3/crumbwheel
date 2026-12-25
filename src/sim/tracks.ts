import { Track } from './track.ts';
import type { Piece } from './track.ts';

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
      { length: 26, width: 5, lantern: true, name: 'start', crystals: { count: 3, from: 0 }, kerb: true },
      { radius: 20, angle: -28, ease: 6, width: 5.4, name: 'firstBend', crystals: { count: 5, from: -0.5 }, kerb: true },
      { length: 8, width: 5.4, kerb: true },
      { radius: 20, angle: 28, ease: 6, width: 5.4, crystals: { count: 4, from: 0.5 }, kerb: true },
      // Hopping. The first crack is narrow enough to roll over, so missing it costs only a wobble.
      { length: 14, lantern: true, name: 'crackAhead', kerb: true },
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

/**
 * Level 2, Washing lines. The road leaves the roofs and hangs over a courtyard.
 * First the planks alone, then the spoons alone, then both, then both with bends and hops.
 */
export const linesTrack = (): Track =>
  new Track(
    'Washing lines',
    [
      { length: 20, width: 4.6, lantern: true, name: 'start', crystals: { count: 3, from: 0 }, kerb: true },
      { radius: 19, angle: 26, ease: 6, width: 5, crystals: { count: 3, from: 0.5 }, kerb: true },
      { length: 5, width: 5, kerb: true },
      { radius: 19, angle: -26, ease: 6, width: 5, kerb: true },
      // Planks. Wide and slow to snap: roll on and nothing happens, stop and they go.
      { length: 9, lantern: true, name: 'planksAhead', kerb: true },
      { length: 12, width: 4, surface: 'wafer', planks: { count: 4, fuse: 2.2 }, name: 'planks', crystals: { count: 4, from: 0 } },
      { length: 9 },
      { radius: 14, angle: -32, ease: 5, crystals: { count: 3, from: -0.5 } },
      { length: 4 },
      { radius: 14, angle: 32, ease: 5 },
      // Spoons. One slow one on a wide road, then two that take turns.
      { length: 14, width: 4.8, lantern: true, name: 'spoonAhead' },
      { length: 10, width: 4.8, spoons: [{ at: 5, period: 4.2 }], name: 'spoon', crystals: { count: 2, from: 0 } },
      { length: 8, width: 4.4 },
      { length: 14, width: 4.4, spoons: [{ at: 3, period: 3.8, phase: 0.1 }, { at: 11, period: 3.8, phase: 0.6 }], name: 'twoSpoons', crystals: { count: 4, from: -0.5, to: 0.5 } },
      { length: 6 },
      { radius: 13, angle: 36, ease: 5, width: 4.2, crystals: { count: 3, from: 0.5 } },
      { length: 4 },
      { radius: 13, angle: -36, ease: 5, width: 4.2 },
      // A hop on to planks.
      { length: 12, lantern: true, name: 'hopAhead' },
      { length: 1.8, gap: true, name: 'hop' },
      { length: 15, width: 4.2, surface: 'wafer', planks: { count: 5, fuse: 1.7 }, name: 'hopPlanks', crystals: { count: 4, from: 0 } },
      { length: 8 },
      { length: 16, grade: 0.1, name: 'climb', crystals: { count: 3, from: 0.5, to: -0.5 } },
      { length: 5 },
      // The long line: planks on a rope, with spoons between the sheets.
      { length: 8, lantern: true, name: 'lineAhead' },
      { length: 27, width: 4, surface: 'wafer', planks: { count: 9, fuse: 1.7 }, spoons: [{ at: 8, period: 3.8, phase: 0.3 }, { at: 20, period: 3.8, phase: 0.05 }], name: 'line', crystals: { count: 6, from: 0 } },
      { length: 9, width: 4.2 },
      { length: 15, grade: -0.12, width: 4.4, speed: 6.5, lantern: true, name: 'descent' },
      { radius: 18, angle: -40, ease: 7, width: 4.8, speed: 6.5, crystals: { count: 5, from: -1 } },
      { length: 5, width: 4.4 },
      { radius: 14, angle: 40, ease: 5, width: 4.2 },
      // Everything together.
      { length: 12, lantern: true, width: 4.2, name: 'lastAhead', crystals: { count: 2, from: 0 } },
      { length: 9, width: 4.2, surface: 'wafer', planks: { count: 3, fuse: 1.5 } },
      { length: 1.8, gap: true, name: 'lastHop' },
      { length: 9, width: 4.2, surface: 'wafer', planks: { count: 3, fuse: 1.6 }, crystals: { count: 3, from: 0 } },
      { length: 9, width: 4.4 },
      { length: 14, width: 4.6, spoons: [{ at: 4, period: 3.4 }, { at: 11, period: 3.4, phase: 0.45 }], name: 'lastSpoons', crystals: { count: 3, from: 0 } },
      { length: 6, lantern: true },
      { radius: 14, angle: 30, ease: 5, width: 4.2, crystals: { count: 2, from: 0.5 } },
      { length: 3 },
      { radius: 14, angle: -30, ease: 5, width: 4.2 },
      { length: 12, name: 'homeStraight' },
      { length: 16, width: 4.4, name: 'finish' },
    ],
    { width: 3.8, surface: 'waffle' },
  );

/**
 * Level 3, Chimney row. The gull arrives, and wind you can see in the smoke.
 * The gull alone on a wide road, then a wind alone, then each with something already learnt.
 */
export const chimneysTrack = (): Track =>
  new Track(
    'Chimney row',
    [
      { length: 22, width: 4.8, lantern: true, name: 'start', crystals: { count: 3, from: 0 }, kerb: true },
      { radius: 18, angle: -30, ease: 6, width: 5, crystals: { count: 3, from: -0.5 }, kerb: true },
      { length: 5, width: 5, kerb: true },
      { radius: 18, angle: 30, ease: 6, width: 5, kerb: true },
      // Its first visit: a long, wide, straight road with nothing else to think about.
      { length: 34, width: 5.2, lantern: true, gull: { at: 6, side: -1 }, name: 'gull', crystals: { count: 4, from: 0, span: [0.62, 1] } },
      { length: 10, width: 4.6, name: 'afterGull' },
      { radius: 14, angle: 34, ease: 5, width: 4.4, crystals: { count: 3, from: 0.5 } },
      { length: 4, width: 4.4 },
      { radius: 14, angle: -34, ease: 5, width: 4.4 },
      // Wind, between two rows of smoking pots.
      { length: 10, lantern: true, width: 4.4, name: 'windAhead' },
      { length: 32, width: 4.6, wind: { push: 2.2, period: 4.6 }, name: 'wind', crystals: { count: 5, from: 0 } },
      { length: 7, width: 4.4 },
      // A hop with the gull about.
      { length: 16, width: 4.4, grade: 0.11, lantern: true, name: 'climb', crystals: { count: 3, from: -0.5, to: 0.5 } },
      { length: 7, width: 4.4 },
      { length: 28, width: 4.6, gull: { at: 3, side: 1 }, name: 'secondGull', crystals: { count: 4, from: 0.5, to: -0.5, span: [0.66, 1] } },
      { length: 9, width: 4.2, name: 'gapAhead' },
      { length: 1.8, gap: true, name: 'gap' },
      { length: 6, width: 4.4 },
      { radius: 13, angle: -38, ease: 5, width: 4.4, lantern: true, crystals: { count: 4, from: -0.5 } },
      { length: 4 },
      { radius: 13, angle: 38, ease: 5, width: 4.4 },
      // The row: planks between the pots, wind from the other side.
      { length: 9, lantern: true, name: 'rowAhead' },
      { length: 24, width: 4.4, surface: 'wafer', planks: { count: 8, fuse: 1.8 }, wind: { push: -2.2, period: 5, phase: 0.2 }, name: 'row', crystals: { count: 5, from: 0 } },
      { length: 8 },
      { length: 15, grade: -0.12, width: 4.4, speed: 6.5, lantern: true, name: 'descent' },
      { radius: 18, angle: 40, ease: 7, width: 4.8, speed: 6.5, crystals: { count: 5, from: 1 } },
      { length: 5, width: 4.4 },
      { radius: 14, angle: -40, ease: 5, width: 4.4 },
      // Last: the gull in the wind, then a hop for home.
      { length: 8, lantern: true, name: 'lastAhead' },
      { length: 34, width: 5, gull: { at: 4, side: -1 }, wind: { push: 1.6, period: 5 }, name: 'lastGull', crystals: { count: 5, from: 0.5, to: -0.5, span: [0.56, 1] } },
      { length: 11, width: 4.4, lantern: true },
      { length: 1.8, gap: true, name: 'lastGap' },
      { length: 8, width: 4.4, crystals: { count: 3, from: 0 } },
      { radius: 17, angle: -26, ease: 6, width: 4.8, crystals: { count: 3, from: -0.5 } },
      { length: 4, width: 4.8 },
      { radius: 17, angle: 26, ease: 6, width: 4.8, lantern: true },
      { length: 10, name: 'homeStraight' },
      { length: 16, width: 4.4, name: 'finish' },
    ],
    { width: 3.8, surface: 'waffle' },
  );

/**
 * Level 4, Tea on the roof terrace. The road crosses a table somebody has laid for tea.
 * A saucer alone, a pool alone, the teapot alone, then each with something already learnt.
 */
export const teaTrack = (): Track =>
  new Track(
    'Tea on the roof terrace',
    [
      { length: 20, width: 4.8, lantern: true, name: 'start', crystals: { count: 3, from: 0 }, kerb: true },
      { radius: 19, angle: 26, ease: 6, width: 5, crystals: { count: 3, from: 0.5 }, kerb: true },
      { length: 5, width: 5, kerb: true },
      { radius: 19, angle: -26, ease: 6, width: 5, kerb: true },
      // Saucers. A slow one, a quicker one the other way.
      { length: 15, width: 4.6, lantern: true, name: 'saucerAhead', kerb: true },
      { saucer: { spin: 0.7 }, name: 'saucer' },
      { length: 13, width: 4.6, crystals: { count: 4, from: 0 }, kerb: true },
      { saucer: { spin: -1 }, name: 'saucer2' },
      { length: 9, width: 4.6 },
      // Pools of tea. Sugar shows the dry way round.
      { length: 20, width: 5, lantern: true, puddles: [{ at: 7, e: -0.9, r: 1.1 }, { at: 14, e: 0.9, r: 1.1 }], name: 'pools', crystals: { count: 4, from: 0.4, to: -0.4, span: [0.2, 1] } },
      { length: 5, width: 4.4, lantern: true },
      { radius: 14, angle: -34, ease: 5, width: 4.4, crystals: { count: 3, from: -0.5 } },
      { length: 4, width: 4.4 },
      { radius: 14, angle: 34, ease: 5, width: 4.4 },
      // The teapot, on a straight road with room to wait.
      { length: 12, width: 4.6, lantern: true, name: 'pourAhead' },
      { length: 14, width: 5, pours: [{ at: 6, period: 4.8 }], name: 'pour', crystals: { count: 3, from: 0, span: [0.6, 1] } },
      { length: 7, width: 4.6 },
      // Two saucers, one after the other.
      { saucer: { spin: 1.1 }, name: 'pair' },
      { length: 3.5, width: 4.6 },
      { saucer: { spin: -1.1 } },
      { length: 10, width: 4.6, crystals: { count: 3, from: 0 } },
      { length: 15, grade: 0.11, lantern: true, width: 4.4, name: 'climb', crystals: { count: 3, from: -0.5, to: 0.5 } },
      { length: 9, width: 4.4, name: 'gapAhead' },
      { length: 1.8, gap: true, name: 'gap' },
      { length: 9, width: 4.6, crystals: { count: 3, from: 0 } },
      { radius: 14, angle: 36, ease: 5, width: 4.4, lantern: true, crystals: { count: 3, from: 0.5 } },
      { length: 4, width: 4.4 },
      { radius: 14, angle: -36, ease: 5, width: 4.4 },
      // The middle of the table: two pots that take turns, with a saucer between them.
      { length: 9, width: 4.6, lantern: true, name: 'tableAhead' },
      { length: 11, width: 5, pours: [{ at: 6, period: 4.6, e: 0 }], name: 'twoPots' },
      { saucer: { spin: 1.2 }, name: 'middle' },
      { length: 14, width: 5, pours: [{ at: 9, period: 4.6, phase: 0.45 }], crystals: { count: 4, from: 0, span: [0.7, 1] } },
      { length: 7, width: 4.4 },
      { length: 15, grade: -0.12, width: 4.6, speed: 6.5, lantern: true, name: 'descent' },
      { radius: 18, angle: -40, ease: 7, width: 4.8, speed: 6.5, crystals: { count: 5, from: -1 } },
      { length: 5, width: 4.4 },
      { radius: 14, angle: 40, ease: 5, width: 4.4 },
      // Everything together.
      { length: 9, width: 4.6, lantern: true, name: 'lastAhead' },
      { length: 14, width: 5, puddles: [{ at: 5, e: 1, r: 1.1 }, { at: 10, e: -1, r: 1.1 }], crystals: { count: 3, from: -0.4, to: 0.2, span: [0.2, 1] } },
      { length: 6, width: 4.6 },
      { saucer: { spin: -1.2 }, name: 'lastSaucer' },
      { length: 10, width: 4.6 },
      { length: 1.8, gap: true, name: 'lastGap' },
      { length: 9, width: 4.6, lantern: true, crystals: { count: 3, from: 0 } },
      { length: 13, width: 5, pours: [{ at: 7, period: 4.4 }], name: 'lastPour' },
      { radius: 15, angle: 28, ease: 5, width: 4.6, crystals: { count: 3, from: 0.5 } },
      { length: 3, width: 4.6 },
      { radius: 15, angle: -28, ease: 5, width: 4.6 },
      { length: 10, name: 'homeStraight' },
      { length: 16, width: 4.4, name: 'finish' },
    ],
    { width: 3.8, surface: 'waffle' },
  );

/** One corner of the clock tower, always to the left and always climbing. */
const round = (more: Piece = {}): Piece => ({ radius: 13, angle: -90, ease: 5, grade: 0.08, width: 5, ...more });

/**
 * Level 5, The clock tower. Up out of the rooftops, then twice round the tower, one idea to each side.
 * The clock hands alone, a pendulum alone, then each of them with something already learnt.
 */
export const towerTrack = (): Track =>
  new Track(
    'The clock tower',
    [
      { length: 18, width: 4.8, lantern: true, name: 'start', crystals: { count: 3, from: 0 }, kerb: true },
      { radius: 19, angle: 22, ease: 6, width: 5, crystals: { count: 3, from: 0.5 }, kerb: true },
      { radius: 19, angle: -22, ease: 6, width: 5, kerb: true },
      { length: 10, width: 4.8, grade: 0.09, kerb: true, name: 'climb' },
      // First side: a hand, slow, with a long straight to watch it from.
      { length: 12, width: 4.8, lantern: true, name: 'handAhead', crystals: { count: 3, from: 0 }, kerb: true },
      { length: 8, width: 2.8, hand: { period: 8 }, name: 'hand' },
      { length: 6, width: 4.8 },
      round({ lantern: true, crystals: { count: 4, from: -0.6 } }),
      // Second side: a pendulum, on a steady climb.
      { length: 10, width: 4.8, grade: 0.1, lantern: true, name: 'pendulumAhead' },
      { length: 16, width: 5, grade: 0.03, spoons: [{ at: 5, period: 3.8, reach: 1.8 }], name: 'pendulum', crystals: { count: 4, from: 0, span: [0.5, 1] } },
      round({ crystals: { count: 3, from: 0.6 } }),
      // Third side: a hop.
      { length: 10, width: 4.8, lantern: true, name: 'gapAhead' },
      { length: 1.8, gap: true, name: 'gap' },
      { length: 14.2, width: 4.8, grade: 0.07, crystals: { count: 4, from: -0.4, to: 0.4 } },
      round({ lantern: true }),
      // Fourth side: a hand that keeps better time.
      { length: 11, width: 4.8, name: 'hand2Ahead', crystals: { count: 3, from: 0 } },
      { length: 8, width: 2.8, hand: { period: 6.8, phase: 0.4 }, name: 'hand2' },
      { length: 7, width: 4.8, grade: 0.04 },
      round({ lantern: true, crystals: { count: 4, from: -0.6 } }),
      // Round again, higher. Wafers that crack, in the wind.
      { length: 7, width: 4.8, grade: 0.08, name: 'planksAhead' },
      { length: 12, width: 4.8, surface: 'wafer', planks: { count: 6, fuse: 1.5 }, wind: { push: 1.2, period: 5 }, name: 'planks', crystals: { count: 3, from: 0 } },
      { length: 7, width: 4.8 },
      round({ lantern: true, crystals: { count: 3, from: 0.5 } }),
      // Two hands with a landing between them.
      { length: 6, width: 4.8, name: 'pairAhead' },
      { length: 7, width: 2.8, hand: { period: 6.8 }, name: 'pair' },
      { length: 6, width: 5, name: 'landing' },
      { length: 7, width: 2.8, hand: { period: 6.8, phase: -0.3 } },
      round({ lantern: true, crystals: { count: 4, from: -0.6 } }),
      // A hop, then a pendulum.
      { length: 8, width: 4.8, grade: 0.1, name: 'gap2Ahead' },
      { length: 1.8, gap: true, name: 'gap2' },
      { length: 16.2, width: 5, grade: 0.03, spoons: [{ at: 10, period: 3.6, reach: 1.8 }], name: 'pendulum2', crystals: { count: 3, from: 0, span: [0.75, 1] } },
      round({ lantern: true }),
      // The last side in the shade: a gust, then the last hand.
      { length: 11, width: 5, wind: { push: 1.4, period: 5 }, name: 'lastAhead', crystals: { count: 3, from: -0.3 } },
      { length: 8, width: 2.8, hand: { period: 6.6 }, name: 'lastHand' },
      { length: 7, width: 4.8, lantern: true, grade: 0.04 },
      round({ crystals: { count: 3, from: -0.5 } }),
      // Out into the sun.
      { length: 9, name: 'homeStraight' },
      { length: 16, width: 4.4, name: 'finish' },
    ],
    { width: 4.4, surface: 'waffle' },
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

/** The levels in the order they are played. */
export const LEVELS = ['sill', 'lines', 'chimneys', 'tea', 'tower'] as const;
export const TRACKS = { sill: sillTrack, lines: linesTrack, chimneys: chimneysTrack, tea: teaTrack, tower: towerTrack, corner: cornerTrack, m1: testTrack, surfaces: surfaceTrack };
export type TrackId = keyof typeof TRACKS;
