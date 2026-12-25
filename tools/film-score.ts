/**
 * The film's music: "We Wish You a Merry Christmas" (traditional, out of copyright), played by the game's own instruments.
 * Usage: node tools/film-score.ts <outdir>. Writes dry.f32 and send.f32 (what goes to the echo), plus the echo itself.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { makeRng } from '../src/sim/math.ts';
import { RATE, makeSound } from '../src/audio/synth.ts';
import { BAR } from './film.ts';

const out = process.argv[2] ?? 'video/parts';
mkdirSync(out, { recursive: true });
const BEAT = BAR / 3;
const SECONDS = 60;
const rng = makeRng(25);
const dry = new Float32Array(SECONDS * RATE * 2);
const send = new Float32Array(SECONDS * RATE * 2);
const bank = Object.fromEntries(['box', 'pluck', 'pad', 'bass', 'reed', 'shake'].map((n) => [n, makeSound(n)]));
const root: Record<string, number> = { box: 72, pluck: 60, pad: 60, bass: 48, reed: 72, shake: 60 };

/** Sleigh bells: a handful of small, slightly mistuned bells knocking together. */
const jingle = (): Float32Array => {
  const x = new Float32Array(0.4 * RATE);
  for (let b = 0; b < 16; b++) {
    const [hz, at, gain] = [3100 + rng() * 4600, rng() * 0.035, 0.4 + rng() * 0.6];
    for (let i = Math.round(at * RATE); i < x.length; i++) {
      const t = i / RATE - at;
      x[i]! += (Math.sin(6.2832 * hz * t) + 0.4 * Math.sin(6.2832 * hz * 1.51 * t)) * gain * Math.exp(-t / 0.055) * Math.min(1, t / 0.0015) / 16;
    }
  }
  return x;
};
const jingles = Array.from({ length: 6 }, jingle);

/** `at` in beats from the start. */
function play(sound: Float32Array, at: number, gain: number, rate = 1, pan = 0, echo = 0.25, late = 0.012): void {
  const from = Math.round((at * BEAT + rng() * late) * RATE);
  const [l, r] = [Math.cos(((pan + 1) * Math.PI) / 4), Math.sin(((pan + 1) * Math.PI) / 4)];
  const n = Math.floor(sound.length / rate) - 1;
  for (let i = 0; i < n && (from + i) * 2 + 1 < dry.length; i++) {
    const p = i * rate;
    const k = Math.floor(p);
    const v = (sound[k]! + (sound[k + 1]! - sound[k]!) * (p - k)) * gain;
    dry[(from + i) * 2]! += v * l;
    dry[(from + i) * 2 + 1]! += v * r;
    send[(from + i) * 2]! += v * l * echo;
    send[(from + i) * 2 + 1]! += v * r * echo;
  }
}
const note = (name: string, at: number, midi: number, gain: number, pan = 0, echo = 0.25): void => play(bank[name]!, at, gain * (0.9 + rng() * 0.2), 2 ** ((midi - root[name]!) / 12), pan, echo);

// Melodies: [beat, note] in each bar. D major. The last beat of a phrase carries the pick-up to the next.
type Bars = [number, number][][];
const A4 = 69, B4 = 71, Cs = 73, D = 74, E = 76, Fs = 78, G = 79, A5 = 81;
const WISH: Bars = [
  [[0, D], [1, D], [1.5, E], [2, D], [2.5, Cs]], [[0, B4], [1, B4], [2, B4]],
  [[0, E], [1, E], [1.5, Fs], [2, E], [2.5, D]], [[0, Cs], [1, A4], [2, A4]],
  [[0, Fs], [1, Fs], [1.5, G], [2, Fs], [2.5, E]], [[0, D], [1, B4], [2, A4], [2.5, A4]],
  [[0, B4], [1, E], [2, Cs]], [[0, D], [2, A4]],
];
const TIDINGS: Bars = [
  [[0, D], [1, D], [2, D]], [[0, Cs], [2, Cs]], [[0, D], [1, Cs], [2, B4]], [[0, A4], [2, E]],
  [[0, Fs], [1, E], [2, D]], [[0, A5], [1, A4], [2, A4], [2.5, A4]], [[0, B4], [1, E], [2, Cs]], [[0, D], [2, A4]],
];
// Bass, then the chord above it.
const [d, g, e, a, f, b] = [[38, 62, 66, 69], [43, 62, 67, 71], [40, 64, 68, 71], [45, 61, 64, 69], [42, 61, 66, 70], [35, 62, 66, 71]];
const WISH_CHORDS = [d, g, e, a, f, b, g, d] as number[][];
const TIDINGS_CHORDS = [d, a, e, a, d, d, a, d] as number[][];

interface Part { from: number; bars: Bars; chords: number[][]; level: number }
const part = (from: number, chorus: boolean, level: number, cut = 0): Part => ({ from, bars: (chorus ? TIDINGS : WISH).slice(cut), chords: (chorus ? TIDINGS_CHORDS : WISH_CHORDS).slice(cut), level });
const song = [part(2, false, 1), part(10, true, 2), part(18, false, 3), part(26, true, 3), part(34, false, 4), part(42, false, 4, 4)];

for (let bar = 0; bar < 46; bar++) {
  const loud = bar < 2 ? 0.7 : bar < 42 ? 0.8 : 1;
  for (const [beat, g2] of [[0, 1], [1, 0.55], [1.5, 0.35], [2, 0.65]] as const) play(jingles[Math.floor(rng() * 6)]!, bar * 3 + beat, 0.42 * g2 * loud, 1, 0.25, 0.3);
}
for (const [beat, midi] of [[0, 62], [1, 66], [2, 69], [3, 74], [4, 69]] as const) note('pluck', beat, midi, 0.3, -0.2);
note('bass', 0, 38, 0.5);
note('box', 5, A4 + 12, 0.24);
for (const { from, bars, chords, level } of song) bars.forEach((line, i) => {
  const at = (from + i) * 3;
  const last = from === 42 && i === 3;
  const [low, ...chord] = chords[i]! as [number, ...number[]];
  for (const [beat, midi] of line) {
    if (last && beat > 0) continue;
    // The pick-up into a new part belongs to it, and is as loud as it.
    note('box', at + beat, midi + 12, 0.27 + level * 0.012, 0.1, 0.35);
    if (level >= 2) note('reed', at + beat, midi, 0.1 + level * 0.012, -0.15, 0.3);
    if (level >= 4) note('box', at + beat, midi, 0.15, 0.3, 0.35);
  }
  note('bass', at, low, level >= 2 ? 0.46 : 0.34);
  if (!last) for (const beat of [1, 2]) chord.forEach((m, k) => note('pluck', at + beat + k * 0.03, m, 0.15, -0.35 + k * 0.1));
  if (level >= 3) chord.forEach((m, k) => note('pad', at, m, 0.035, -0.4 + k * 0.4, 0.4));
  if (level >= 4 && !last) for (const beat of [1, 2]) note('shake', at + beat, 60, 0.12, 0.4);
});
// The last chord climbs and is left to ring.
[62, 66, 69, 74, 78, 81, 86].forEach((m, k) => note('box', 46 * 3 - 2 + k * 0.34, m + (k > 3 ? 0 : 12), 0.2, -0.3 + k * 0.1, 0.5));
[50, 62, 66, 69].forEach((m) => note('pad', 46 * 3 - 2.5, m, 0.07, 0, 0.5));
note('bass', 46 * 3, 38, 0.5);
play(jingles[0]!, 46 * 3, 0.5, 1, 0, 0.5);

for (const [name, x] of [['dry', dry], ['send', send]] as const) writeFileSync(`${out}/${name}.f32`, Buffer.from(x.buffer));
const [l, r] = [makeSound('roomL'), makeSound('roomR')];
const room = new Float32Array(l.length * 2);
for (let i = 0; i < l.length; i++) { room[i * 2] = l[i]!; room[i * 2 + 1] = r[i]!; }
writeFileSync(`${out}/room.f32`, Buffer.from(room.buffer));
