/** Every sound in the game, made from scratch. Plain arrays in, plain arrays out, so it runs in a worker and in tests. */
import { clamp, lerp, makeRng, smoothstep } from '../sim/math.ts';

export const RATE = 44100;
const TAU = Math.PI * 2;
type Wave = Float32Array<ArrayBuffer>;
const wave = (seconds: number): Wave => new Float32Array(Math.round(seconds * RATE));

/** Two-pole filter, run in place. */
function filter(x: Wave, kind: 'low' | 'high' | 'band', hz: number | ((t: number) => number), q = 0.707): Wave {
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  let b0 = 0, b1 = 0, b2 = 0, a1 = 0, a2 = 0;
  for (let i = 0; i < x.length; i++) {
    if (i % 64 === 0 && (i === 0 || typeof hz === 'function')) {
      const w = (TAU * clamp(typeof hz === 'function' ? hz(i / RATE) : hz, 10, RATE * 0.45)) / RATE;
      const alpha = Math.sin(w) / (2 * q);
      const c = Math.cos(w);
      const a0 = 1 + alpha;
      if (kind === 'low') [b0, b1, b2] = [(1 - c) / 2, 1 - c, (1 - c) / 2];
      else if (kind === 'high') [b0, b1, b2] = [(1 + c) / 2, -(1 + c), (1 + c) / 2];
      else [b0, b1, b2] = [alpha, 0, -alpha];
      b0 /= a0; b1 /= a0; b2 /= a0;
      a1 = (-2 * c) / a0;
      a2 = (1 - alpha) / a0;
    }
    const v = x[i]!;
    const y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
    x2 = x1; x1 = v; y2 = y1; y1 = y;
    x[i] = y;
  }
  return x;
}
const noise = (seconds: number, seed: number): Wave => {
  const rng = makeRng(seed);
  return wave(seconds).map(() => rng() * 2 - 1);
};
/** Scales the loudest sample to `peak`, removes any offset and tidies both ends so nothing clicks. */
function finish(x: Wave, peak: number, fadeIn = 0.001, fadeOut = 0.01): Wave {
  let mean = 0;
  for (const v of x) mean += v / x.length;
  let top = 1e-9;
  for (let i = 0; i < x.length; i++) {
    const t = i / RATE;
    x[i] = (x[i]! - mean) * Math.min(1, t / fadeIn) * Math.min(1, (x.length - 1 - i) / RATE / fadeOut);
    top = Math.max(top, Math.abs(x[i]!));
  }
  return x.map((v) => (v * peak) / top);
}
/** Folds the tail over the start, so the end runs into the beginning without a seam. */
function loop(x: Wave, overlap: number, peak: number): Wave {
  const n = Math.round(overlap * RATE);
  const out = x.slice(0, x.length - n);
  let top = 1e-9;
  for (let i = 0; i < out.length; i++) {
    if (i < n) {
      const t = i / n;
      out[i] = x[i]! * Math.sqrt(t) + x[x.length - n + i]! * Math.sqrt(1 - t);
    }
    top = Math.max(top, Math.abs(out[i]!));
  }
  return out.map((v) => (v * peak) / top);
}
const mixIn = (into: Wave, x: Wave, at: number, gain = 1): void => {
  const from = Math.round(at * RATE);
  for (let i = 0; i < x.length && from + i < into.length; i++) into[from + i]! += x[i]! * gain;
};
/** A struck object: a handful of ringing tones, each dying away at its own speed. */
function struck(seconds: number, tones: [hz: number, gain: number, decay: number][], attack = 0.001): Wave {
  const out = wave(seconds);
  for (const [hz, gain, decay] of tones) for (let i = 0; i < out.length; i++) {
    const t = i / RATE;
    out[i]! += Math.sin(TAU * hz * t) * gain * Math.exp(-t / decay) * Math.min(1, t / attack);
  }
  return out;
}
/** A voice that follows a pitch line. `body` is how strong its second and third harmonics are. */
function voice(seconds: number, hz: (t: number) => number, loud: (t: number) => number, body: [number, number], seed: number): Wave {
  const rng = makeRng(seed);
  let phase = 0;
  let drift = 0;
  return wave(seconds).map((_, i) => {
    const t = i / RATE;
    drift += (rng() * 2 - 1 - drift) * 0.004;
    phase += (TAU * hz(t) * (1 + drift * 0.12)) / RATE;
    return (Math.sin(phase) + body[0] * Math.sin(2 * phase + 0.4) + body[1] * Math.sin(3 * phase + 1.1)) * loud(t);
  });
}
const swell = (t: number, up: number, hold: number, down: number): number => smoothstep(0, up, t) * (1 - smoothstep(up + hold, up + hold + down, t));

/** Lots of tiny snaps, like something dry and porous giving way. */
function crumble(seconds: number, perSecond: (t: number) => number, seed: number, low: number, high: number): Wave {
  const rng = makeRng(seed);
  const out = wave(seconds);
  for (let t = 0; t < seconds; t += -Math.log(1 - rng() * 0.999) / Math.max(1, perSecond(t))) {
    const length = Math.round(lerp(0.0008, 0.005, rng()) * RATE);
    const hz = low * (high / low) ** rng();
    const gain = rng() ** 3;
    const from = Math.round(t * RATE);
    const start = rng() * TAU;
    for (let i = 0; i < length && from + i < out.length; i++) {
      out[from + i]! += (Math.sin(start + (TAU * hz * i) / RATE) * 0.6 + (rng() * 2 - 1) * 0.4) * gain * (1 - i / length) ** 2;
    }
  }
  return out;
}

const sounds: Record<string, () => Wave> = {
  // --- The biscuit on waffle.
  rumble: () => loop(filter(filter(noise(5, 1), 'low', 170, 0.6), 'high', 38), 1, 0.7),
  crunch: () => loop(filter(crumble(5, () => 260, 2, 900, 4200), 'low', 4200), 1, 0.6),
};
const many = (name: string, count: number, make: (rng: () => number, i: number) => Wave): void => {
  for (let i = 0; i < count; i++) sounds[`${name}${i}`] = () => make(makeRng(name.length * 991 + i * 37 + name.charCodeAt(0)), i);
};
export const COUNTS = { tap: 6, step: 6, crumb: 6, land: 3, squeak: 5, fall: 3, song: 5, chirp: 4, wafer: 5, crack: 4, snap: 3, thump: 3, gull: 3, flap: 3, ting: 3, lid: 4, splash: 3, tick: 4, clunk: 3 } as const;

// Rolling over a ridge: a soft, bready knock.
many('tap', COUNTS.tap, (rng) => {
  const hz = lerp(175, 250, rng());
  const x = struck(0.12, [[hz, 1, 0.022], [hz * 1.83, 0.35, 0.012], [hz * 2.9, 0.12, 0.007]], 0.0025);
  mixIn(x, filter(noise(0.03, 40 + hz), 'low', 700).map((v, i) => v * Math.exp(-i / RATE / 0.006)), 0, 0.5);
  return finish(x, 0.6, 0.002, 0.04);
});
// Little feet: a pad, then claws just after.
many('step', COUNTS.step, (rng) => {
  const x = struck(0.05, [[lerp(480, 720, rng()), 0.5, 0.006]], 0.001);
  mixIn(x, filter(noise(0.02, 60 + rng() * 99), 'band', lerp(2600, 3900, rng()), 1.6).map((v, i) => v * Math.exp(-i / RATE / 0.0028)), 0.002 + rng() * 0.004, 1.6);
  return finish(x, 0.5, 0.0008, 0.02);
});
many('crumb', COUNTS.crumb, (rng) => {
  const x = wave(0.09);
  for (let k = 0, t = 0; k < 1 + Math.floor(rng() * 3); k++, t += lerp(0.012, 0.03, rng())) {
    const hz = lerp(1900, 3800, rng());
    mixIn(x, struck(0.03, [[hz, 1, 0.003], [hz * 1.6, 0.4, 0.002]], 0.0004), t, 1 - k * 0.3);
  }
  return finish(x, 0.5, 0.0005, 0.02);
});
many('land', COUNTS.land, (rng, i) => {
  const x = wave(0.34);
  let phase = 0;
  for (let k = 0; k < x.length; k++) {
    const t = k / RATE;
    phase += (TAU * (62 + 58 * Math.exp(-t / 0.03))) / RATE;
    x[k] = Math.sin(phase) * Math.exp(-t / 0.055) * Math.min(1, t / 0.003);
  }
  mixIn(x, filter(crumble(0.25, (t) => 900 * Math.exp(-t / 0.07) + 1, 80 + i, 700, 3400), 'low', 3600), 0.004, 0.55 + rng() * 0.2);
  return finish(x, 0.8, 0.002, 0.08);
});

// --- Things that break, bite and swing.
// Rolling on wafer: lighter and drier than waffle, a tick with no bread under it.
many('wafer', COUNTS.wafer, (rng) => {
  const hz = lerp(520, 760, rng());
  const x = struck(0.06, [[hz, 1, 0.008], [hz * 2.3, 0.5, 0.005], [hz * 4.1, 0.2, 0.003]], 0.0008);
  mixIn(x, crumble(0.04, () => 500, 700 + hz, 1800, 5200), 0, 0.5);
  return finish(x, 0.5, 0.0008, 0.02);
});
many('crack', COUNTS.crack, (rng, i) => {
  const x = crumble(0.3, (t) => 1100 * Math.exp(-t / 0.05) + 40 * Math.exp(-t / 0.2) + 1, 720 + i, 900, 5000);
  mixIn(x, struck(0.05, [[lerp(700, 1100, rng()), 1, 0.006], [lerp(1900, 2600, rng()), 0.7, 0.004]], 0.0004), 0.002, 1.2);
  return finish(filter(x, 'low', 6500), 0.6, 0.0005, 0.05);
});
many('snap', COUNTS.snap, (rng, i) => {
  const x = crumble(0.8, (t) => 2600 * Math.exp(-t / 0.05) + 160 * Math.exp(-t / 0.25) + 1, 740 + i, 600, 4600);
  mixIn(x, struck(0.2, [[lerp(210, 270, rng()), 1, 0.035], [lerp(480, 620, rng()), 0.8, 0.018], [1450, 0.6, 0.008]], 0.0006), 0, 1.8);
  return finish(filter(x, 'low', 5600), 0.8, 0.0006, 0.15);
});
// A flat spot slapping down: a dull knock, once a turn.
many('thump', COUNTS.thump, (rng, i) => {
  const x = struck(0.2, [[lerp(92, 112, rng()), 1, 0.045], [lerp(180, 215, rng()), 0.5, 0.022], [430, 0.16, 0.01]], 0.0018);
  mixIn(x, filter(crumble(0.05, () => 700, 760 + i, 700, 2600), 'low', 2600), 0.002, 0.4);
  return finish(x, 0.8, 0.0015, 0.05);
});
sounds.chomp = () => {
  const x = crumble(0.42, (t) => 2400 * Math.exp(-t / 0.035) + 1500 * Math.exp(-(((t - 0.13) / 0.035) ** 2)) + 60 * Math.exp(-t / 0.2) + 1, 770, 700, 4200);
  // The two halves of the bill clapping shut.
  for (const [t, g] of [[0, 1], [0.012, 0.6]] as const) mixIn(x, struck(0.08, [[880, 1, 0.012], [1720, 0.6, 0.008], [310, 0.9, 0.022]], 0.0005), t, 1.4 * g);
  return finish(filter(x, 'low', 5200), 0.8, 0.0006, 0.08);
};
// A herring gull: each cry leaps up, breaks, and falls away hoarse. Three or four, each a little shorter.
many('gull', COUNTS.gull, (rng, i) => {
  const x = wave(2.1);
  const top = lerp(1080, 1240, rng());
  for (let k = 0, at = 0; k < 3 + (i % 2); k++) {
    const long = lerp(0.42, 0.3, k / 3) * lerp(0.92, 1.08, rng());
    const high = top * (1 - k * 0.025);
    const pitch = (t: number): number => {
      const u = t / long;
      return u < 0.22 ? lerp(high * 0.62, high, smoothstep(0, 0.22, u)) : lerp(high, high * 0.66, smoothstep(0.3, 1, u) ** 1.2);
    };
    // Hoarseness: the throat flutters quickly, and breath comes through.
    const cry = voice(long, pitch, (t) => swell(t, 0.025, long * 0.4, long * 0.55) * (0.72 + 0.28 * Math.sin(TAU * 74 * t + k)), [0.75, 0.55], 800 + i * 10 + k);
    const breath = filter(noise(long, 830 + i * 10 + k), 'band', (t) => pitch(t) * 2.1, 2.2);
    for (let n = 0; n < cry.length; n++) cry[n] = Math.tanh(cry[n]! * 1.6) + breath[n]! * 0.32 * swell(n / RATE, 0.03, long * 0.4, long * 0.5);
    mixIn(x, cry, at, 1 - k * 0.12);
    at += long + lerp(0.05, 0.09, rng());
  }
  return finish(filter(filter(x, 'high', 420), 'low', 5200), 0.6, 0.006, 0.08);
});
// A big wing pushing down: air, with a little rattle of feathers.
many('flap', COUNTS.flap, (rng, i) => {
  const x = filter(noise(0.34, 860 + i), 'band', (t) => 260 + 520 * swell(t, 0.1, 0.02, 0.2), 0.9).map((v, n) => v * swell(n / RATE, 0.09, 0.02, 0.2));
  mixIn(x, crumble(0.18, () => 260, 870 + i, 900, 2400), 0.05, 0.12 + rng() * 0.05);
  return finish(filter(x, 'low', 2400), 0.6, 0.01, 0.05);
});
sounds.swoop = () => finish(filter(noise(1.3, 880), 'band', (t) => 300 + 1500 * swell(t, 0.62, 0.05, 0.6), 0.9).map((v, i) => v * swell(i / RATE, 0.62, 0.05, 0.6) ** 1.6), 0.6, 0.02, 0.1);
// Old silver plate: a thin ring, not a bell.
many('ting', COUNTS.ting, (rng) => {
  const hz = lerp(2050, 2350, rng());
  return finish(struck(1.1, [[hz, 1, 0.24], [hz * 2.63, 0.42, 0.11], [hz * 0.41, 0.3, 0.06], [hz * 5.1, 0.14, 0.03]], 0.0007), 0.5, 0.0008, 0.25);
});
// --- Tea. Glazed china hums as something rolls over it; a lid chatters on its pot; tea falls into tea.
sounds.china = () => {
  const x = filter(noise(4, 900), 'band', 1150, 5).map((v) => v * 0.5);
  const ring = filter(noise(4, 901), 'band', 2430, 14);
  const grit = crumble(4, () => 60, 902, 1800, 4200);
  return loop(x.map((v, i) => v + ring[i]! * 0.5 + grit[i]! * 0.12), 1, 0.6);
};
many('lid', COUNTS.lid, (rng) => {
  const hz = lerp(1350, 1720, rng());
  const x = struck(0.4, [[hz, 1, 0.045], [hz * 1.72, 0.55, 0.03], [hz * 2.9, 0.25, 0.014]], 0.0006);
  mixIn(x, x.slice(), lerp(0.045, 0.075, rng()), 0.45);
  return finish(x, 0.5, 0.0008, 0.12);
});
sounds.pour = () => {
  // A steady rush with bubbles in it: each one is a short note that slides up as it closes.
  const x = filter(filter(noise(5, 910), 'low', 1700, 0.6), 'high', 260).map((v) => v * 0.4);
  const rng = makeRng(911);
  for (let t = 0; t < 4.9; t += -Math.log(1 - rng() * 0.999) / 42) {
    const hz = lerp(330, 1050, rng() ** 1.6);
    const long = lerp(0.018, 0.05, rng());
    mixIn(x, voice(long, (u) => hz * (1 + (0.5 * u) / long), (u) => swell(u, long * 0.15, 0, long * 0.8), [0, 0], 912), t, lerp(0.1, 0.5, rng()));
  }
  return loop(x, 1, 0.6);
};
many('splash', COUNTS.splash, (rng, i) => {
  const x = filter(noise(0.5, 930 + i), 'band', (t) => lerp(1500, 520, clamp(t / 0.3, 0, 1)), 0.9).map((v, k) => v * swell(k / RATE, 0.008, 0.02, 0.24));
  for (let k = 0; k < 6; k++) {
    const hz = lerp(380, 900, rng());
    mixIn(x, voice(0.05, (u) => hz * (1 + 9 * u), (u) => swell(u, 0.006, 0.004, 0.04), [0, 0], 940 + k), 0.04 + rng() * 0.28, 0.35);
  }
  return finish(x, 0.5, 0.003, 0.08);
});
sounds.swish = () => finish(filter(noise(0.6, 890), 'band', (t) => 500 + 1100 * swell(t, 0.26, 0.04, 0.28), 1.3).map((v, i) => v * swell(i / RATE, 0.26, 0.04, 0.28)), 0.5, 0.02, 0.06);

// --- The clock. A tick you feel in the wood; the hand's gears running; the hand landing home; a peal for whoever gets to the top.
many('tick', COUNTS.tick, (rng, i) => {
  const hz = lerp(860, 1020, rng()) * (i % 2 ? 0.8 : 1);
  const x = struck(0.32, [[hz, 1, 0.022], [hz * 2.41, 0.45, 0.01], [hz * 0.31, 0.7, 0.05]], 0.0005);
  mixIn(x, x.slice(), 0.021, 0.35);
  return finish(filter(x, 'low', 5200), 0.55, 0.0006, 0.08);
});
sounds.gears = () => {
  // Two seconds, as long as the hand takes to turn, busiest half way round.
  const x = filter(noise(2, 960), 'band', (t) => 240 + 420 * Math.sin((Math.PI * t) / 2), 1.2).map((v, i) => v * 0.5 * Math.sin((Math.PI * i) / RATE / 2));
  const rng = makeRng(961);
  for (let t = 0.1, n = 0; t < 1.85; t += lerp(0.16, 0.045, Math.sin((Math.PI * t) / 2)), n++) {
    const hz = lerp(1150, 1420, rng());
    mixIn(x, struck(0.06, [[hz, 1, 0.009], [hz * 1.9, 0.5, 0.005], [hz * 0.36, 0.5, 0.014]], 0.0005), t, 0.3 + 0.25 * Math.sin((Math.PI * t) / 2));
  }
  return finish(x, 0.6, 0.02, 0.05);
};
many('clunk', COUNTS.clunk, (rng) => {
  const hz = lerp(118, 142, rng());
  const x = struck(0.8, [[hz, 1, 0.09], [hz * 2.7, 0.5, 0.06], [hz * 7.3, 0.3, 0.13], [hz * 11.9, 0.16, 0.07]], 0.0015);
  mixIn(x, x.slice(0, Math.round(0.2 * RATE)), 0.07, 0.35);
  return finish(filter(x, 'low', 3600), 0.65, 0.001, 0.2);
});
sounds.peal = () => finish(filter(struck(5, [[262, 0.4, 2.4], [524, 0.9, 1.7], [623, 0.5, 1.2], [786, 0.4, 0.9], [1048, 0.7, 0.8], [1572, 0.2, 0.35], [2110, 0.1, 0.18]], 0.004), 'low', 3400), 0.5, 0.003, 0.8);

// --- The mouse.
sounds.hop = () => {
  const x = filter(noise(0.2, 7), 'band', (t) => 420 + 2600 * t, 1.1).map((v, i) => v * swell(i / RATE, 0.03, 0.02, 0.14));
  mixIn(x, voice(0.1, (t) => 1050 + 3400 * t, (t) => swell(t, 0.012, 0.015, 0.06), [0.2, 0.04], 8), 0.005, 0.12);
  return finish(x, 0.45, 0.004, 0.04);
};
many('squeak', COUNTS.squeak, (rng, i) => {
  const base = lerp(1500, 1850, rng());
  const rise = lerp(250, 620, rng());
  const seconds = lerp(0.1, 0.17, rng());
  const call = (delay: number): ((t: number) => number) => (t) => base + rise * Math.sin(clamp((t - delay) / seconds, 0, 1) * Math.PI) ** 0.8;
  const x = wave(0.42);
  mixIn(x, voice(seconds + 0.05, call(0), (t) => swell(t, 0.014, seconds - 0.05, 0.05), [0.28, 0.07], 90 + i), 0);
  if (i % 2) mixIn(x, voice(seconds, (t) => call(0)(t) * 1.09, (t) => swell(t, 0.012, seconds - 0.06, 0.045), [0.24, 0.06], 95 + i), seconds + 0.05, 0.7);
  return finish(filter(x, 'low', 5200), 0.5, 0.004, 0.03);
});
// A falling squeak that shrinks away, a pause, then a soft puff far below.
many('fall', COUNTS.fall, (rng, i) => {
  const top = lerp(1750, 2050, rng());
  const seconds = lerp(0.5, 0.62, rng());
  const x = wave(1.5);
  mixIn(x, voice(seconds, (t) => lerp(top, 560, (t / seconds) ** 1.3) * (1 + 0.05 * (t / seconds) * Math.sin(TAU * 9.5 * t)), (t) => swell(t, 0.02, 0.1, seconds - 0.14) , [0.3, 0.08], 110 + i), 0);
  mixIn(x, filter(noise(0.4, 120 + i), 'low', 520).map((v, k) => v * swell(k / RATE, 0.02, 0.02, 0.3)), 1.05, 1.1);
  return finish(filter(x, 'low', 4800), 0.5, 0.004, 0.05);
});

// --- Sugar and lanterns.
sounds.clink = () => finish(struck(0.9, [[1568, 1, 0.2], [1568 * 2.76, 0.32, 0.075], [1568 * 5.4, 0.1, 0.025], [1572, 0.4, 0.26]], 0.0012), 0.5, 0.001, 0.2);
sounds.match = () => {
  const x = filter(noise(0.7, 130), 'band', (t) => 2600 - 1700 * Math.min(1, t * 3), 0.7).map((v, i) => v * (smoothstep(0, 0.05, i / RATE) * Math.exp(-i / RATE / 0.13)));
  mixIn(x, crumble(0.5, (t) => 90 * Math.exp(-t / 0.15) + 8, 131, 1500, 4000), 0.03, 0.4);
  return finish(filter(x, 'low', 5000), 0.4, 0.01, 0.2);
};

// --- The air and the city waking up.
const gusts = (seed: number): Wave => {
  const rng = makeRng(seed);
  const [a, b, c] = [rng() * TAU, rng() * TAU, rng() * TAU];
  const slow = (t: number): number => 0.5 + 0.22 * Math.sin((TAU * t) / 12 * 2 + a) + 0.16 * Math.sin((TAU * t) / 12 * 5 + b) + 0.08 * Math.sin((TAU * t) / 12 * 11 + c);
  const low = filter(noise(13.5, seed + 1), 'band', (t) => 210 + 330 * slow(t), 0.8);
  const high = filter(noise(13.5, seed + 2), 'band', (t) => 700 + 900 * slow(t + 0.4), 1.4);
  return loop(low.map((v, i) => (v + high[i]! * 0.22 * slow(i / RATE)) * (0.35 + slow(i / RATE))), 1.5, 0.7);
};
sounds.windL = () => gusts(200);
sounds.windR = () => gusts(300);
sounds.city = () => loop(filter(filter(noise(9, 210), 'low', 240, 0.5), 'high', 45), 1.5, 0.7);
sounds.bell = () => finish(filter(struck(6, [[98, 0.35, 3.2], [196, 0.75, 2.1], [233, 0.5, 1.5], [294, 0.32, 1.1], [392, 0.7, 0.95], [494, 0.16, 0.5], [588, 0.2, 0.42], [784, 0.12, 0.28]], 0.012), 'low', 900), 0.5, 0.01, 1);
sounds.train = () => {
  const x = filter(noise(11, 220), 'low', 330, 0.6).map((v) => v * 0.35);
  const thud = filter(noise(0.16, 221), 'low', 210).map((v, i) => v * Math.exp(-i / RATE / 0.045));
  for (let t = 0.3; t < 10.6; t += 0.86) for (const d of [0, 0.15, 0.36, 0.51]) mixIn(x, thud, t + d, 1.5);
  return finish(filter(x.map((v, i) => v * swell(i / RATE, 4.4, 1, 5)), 'low', 520), 0.5, 0.2, 0.5);
};
// Blackbird: slow, flutey notes that slide, then a little scribble at the end.
many('song', COUNTS.song, (rng, i) => {
  const x = wave(2.4);
  let at = 0;
  let hz = lerp(1700, 2200, rng());
  const notes = 3 + Math.floor(rng() * 3);
  for (let k = 0; k < notes; k++) {
    const long = lerp(0.13, 0.32, rng());
    const to = clamp(hz * lerp(0.76, 1.3, rng()), 1450, 2900);
    const [from, bend] = [hz, lerp(-0.05, 0.08, rng())];
    mixIn(x, voice(long, (t) => lerp(from, to, smoothstep(0.1, 0.9, t / long)) * (1 + bend * Math.sin((t / long) * Math.PI)), (t) => swell(t, 0.03, long * 0.4, long * 0.6 - 0.04), [0.08, 0.015], 230 + i * 9 + k), at);
    hz = to;
    at += long + lerp(0.02, 0.1, rng());
  }
  for (let k = 0; k < 4; k++, at += 0.055) mixIn(x, voice(0.045, (t) => lerp(3300, 2700, t / 0.045) + k * 120, (t) => swell(t, 0.008, 0.01, 0.025), [0.1, 0], 280 + k), at, 0.3);
  return finish(x, 0.5, 0.005, 0.1);
});
// Sparrows on a gutter.
many('chirp', COUNTS.chirp, (rng, i) => {
  const x = wave(0.8);
  for (let k = 0, t = 0; k < 2 + Math.floor(rng() * 3); k++, t += lerp(0.12, 0.24, rng())) {
    const hz = lerp(2900, 3500, rng());
    mixIn(x, voice(0.07, (u) => hz * (1 + 0.16 * Math.sin((u / 0.07) * Math.PI)), (u) => swell(u, 0.012, 0.015, 0.04), [0.12, 0.03], 300 + i * 7 + k), t, lerp(0.6, 1, rng()));
  }
  return finish(x, 0.5, 0.004, 0.05);
});
sounds.coo = () => {
  const x = wave(2.2);
  for (const [t, long, hz, gain] of [[0, 0.32, 395, 0.6], [0.42, 0.72, 452, 1], [1.26, 0.4, 388, 0.7]] as const) {
    mixIn(x, voice(long, (u) => hz * (1 + 0.07 * Math.sin((u / long) * Math.PI)), (u) => swell(u, 0.09, long * 0.3, long * 0.7 - 0.1) * (0.78 + 0.22 * Math.sin(TAU * 23 * u)), [0.2, 0.05], 340), t, gain);
  }
  return finish(filter(x, 'low', 900), 0.5, 0.02, 0.1);
};

// --- Instruments. Each is one note; the score changes its pitch.
sounds.box = () => finish(struck(2.6, [[523.25, 1, 0.62], [524.1, 0.45, 0.8], [523.25 * 3.01, 0.2, 0.2], [523.25 * 6.2, 0.07, 0.05]], 0.0015), 0.5, 0.001, 0.4);
sounds.pluck = () => {
  // A nylon string: a burst of noise going round and round, losing its edge each time.
  const hz = 261.63;
  const n = RATE / hz;
  const line = new Float32Array(Math.ceil(n) + 2);
  const start = filter(noise(0.02, 400), 'low', 1900);
  line.set(start.subarray(0, line.length));
  let read = 0;
  let last = 0;
  const x = wave(2.4).map(() => {
    const at = read % n;
    const i = Math.floor(at);
    const v = lerp(line[i]!, line[(i + 1) % line.length]!, at - i);
    last = lerp(v, last, 0.42);
    line[i] = last * 0.9955;
    read += 1;
    return v;
  });
  return finish(filter(x, 'low', 2600), 0.5, 0.002, 0.5);
};
sounds.pad = () => {
  const x = wave(5);
  for (const [k, gain] of [[1, 1], [2, 0.32], [3, 0.14], [4, 0.05]] as const) for (const [detune, side] of [[0.9975, 1], [1, 0.8], [1.0028, 1]] as const) {
    for (let i = 0; i < x.length; i++) x[i]! += Math.sin((TAU * 261.63 * k * detune * i) / RATE + side * k) * gain * side;
  }
  return finish(filter(x.map((v, i) => v * swell(i / RATE, 1.1, 1.6, 2.2)), 'low', 1300), 0.5, 0.05, 0.3);
};
sounds.bass = () => finish(filter(struck(1.8, [[130.81, 1, 0.5], [261.6, 0.4, 0.28], [392.4, 0.12, 0.12]], 0.008), 'low', 700), 0.5, 0.004, 0.4);
sounds.reed = () => finish(filter(voice(1.5, (t) => 523.25 * (1 + 0.004 * smoothstep(0.3, 0.7, t) * Math.sin(TAU * 5.1 * t)), (t) => swell(t, 0.09, 0.5, 0.85), [0.06, 0.3], 410), 'low', 2100), 0.5, 0.02, 0.2);
sounds.shake = () => finish(filter(crumble(0.13, (t) => 1500 * Math.exp(-(((t - 0.035) / 0.03) ** 2)) + 1, 420, 2400, 5200), 'low', 5600), 0.4, 0.004, 0.03);

/** The echo of a street of roofs: soft, dark and not too long. */
const room = (seed: number): Wave => {
  const x = filter(noise(2.3, seed), 'low', (t) => 5200 * Math.exp(-t / 0.7) + 500, 0.6).map((v, i) => v * Math.exp(-i / RATE / 0.42) * smoothstep(0, 0.012, i / RATE));
  return finish(x, 0.5, 0.002, 0.3);
};
sounds.roomL = () => room(500);
sounds.roomR = () => room(600);

export const NAMES = Object.keys(sounds);
export const makeSound = (name: string): Wave => sounds[name]!();
