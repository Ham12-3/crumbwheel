/**
 * The music: a small waltz in D. It starts as a lone music box and gains an instrument as you climb.
 * Two eight-bar phrases, played A A B A.
 */
export const BAR = (60 / 80) * 3;
const BEAT = BAR / 3;

export type Instrument = 'box' | 'pluck' | 'pad' | 'bass' | 'reed' | 'shake';
export interface Note { at: number; instrument: Instrument; midi: number; gain: number; pan?: number }

/** Bass note, then the chord above it. */
const A = [[38, 62, 66, 69], [35, 62, 66, 71], [43, 62, 67, 71], [45, 61, 64, 69], [42, 62, 66, 69], [43, 62, 67, 71], [40, 64, 67, 71], [45, 61, 64, 67]];
const B = [[43, 62, 67, 71], [42, 62, 66, 69], [40, 64, 67, 71], [35, 62, 66, 71], [43, 62, 67, 71], [45, 64, 69, 73], [38, 62, 66, 69], [45, 61, 64, 69]];
/** Melody: beats from the start of the bar, note. Gaps are on purpose. */
const TUNE_A: [number, number][][] = [[[0, 78], [2, 81]], [[0, 83], [1.5, 81]], [[0, 79]], [[1, 76], [2, 78]], [[0, 81], [2, 86]], [[0, 83]], [[0, 79], [1, 78], [2, 76]], [[0, 73]]];
const TUNE_B: [number, number][][] = [[[0, 86], [2, 83]], [[0, 81]], [[0, 79], [2, 83]], [[0, 78]], [[0, 79], [1, 81], [2, 83]], [[0, 85]], [[0, 86]], [[1, 81], [2, 76]]];
/** A slower second voice for the last stretch. */
const REED: Record<number, [number, number][]> = { 0: [[0, 69]], 2: [[0, 71]], 4: [[0, 74]], 6: [[0, 71]], 7: [[0, 69]] };

/** Which instruments play once this many lanterns are lit. */
export const LAYERS: Record<Instrument, number> = { box: 1, pluck: 2, bass: 3, pad: 4, shake: 5, reed: 6 };

export function barNotes(bar: number, rng: () => number): Note[] {
  const b = bar % 8;
  const second = Math.floor(bar / 8) % 4 === 2;
  const [low, ...chord] = (second ? B : A)[b]! as [number, ...number[]];
  const notes: Note[] = [];
  // Nobody plays exactly on the beat.
  const human = (): number => rng() * 0.018;
  const push = (instrument: Instrument, beat: number, midi: number, gain: number, pan = 0): void => void notes.push({ at: beat * BEAT + human(), instrument, midi, gain: gain * (0.86 + rng() * 0.28), pan });
  for (const [beat, midi] of (second ? TUNE_B : TUNE_A)[b]!) if (beat === 0 || rng() < 0.85) push('box', beat, midi, beat === 0 ? 1 : 0.75, 0.15);
  [0, 1, 2].forEach((i) => push('pluck', i, chord[i]!, i ? 0.55 : 0.75, -0.25));
  if (rng() < 0.4) push('pluck', 2.5, chord[1]!, 0.35, -0.25);
  push('bass', 0, low + 12, 0.9);
  if (b % 2 === 0) chord.forEach((m) => push('pad', 0, m, 0.5));
  push('shake', 1, 60, 0.6, 0.3);
  push('shake', 2, 60, 0.45, 0.3);
  for (const [beat, midi] of REED[b] ?? []) push('reed', beat, midi, 0.8, -0.1);
  return notes;
}
/** A last small flourish at the finish line. */
export const ending = (): Note[] => [62, 66, 69, 74, 78, 81, 86].map((midi, i) => ({ at: i * 0.11, instrument: i < 4 ? 'pluck' : 'box', midi, gain: 0.9, pan: i * 0.08 - 0.25 }));
/** Pitch of each instrument's one recorded note. */
export const ROOT: Record<Instrument, number> = { box: 72, pluck: 60, pad: 60, bass: 48, reed: 72, shake: 60 };
