/** Frozen views (?shot=name) and 12-frame motion strips (?sheet=name) for checking the picture. */
import { Bot } from '../sim/bot.ts';
import { NO_INPUT } from '../sim/rider.ts';
import type { RiderInput } from '../sim/rider.ts';
import type { StageKit } from './main.ts';

const keys = (p: Partial<RiderInput>): RiderInput => ({ ...NO_INPUT, ...p });
const mark = (k: StageKit, name: string, plus = 0): number => (k.track.marks[name]?.from ?? 5) + plus;

/** Ride with the bot from a place, so the pose is a real one. */
function rideFrom(k: StageKit, s: number, seconds: number): void {
  k.stage(s);
  const bot = new Bot(3);
  for (let i = 0; i < Math.round(seconds * 60); i++) {
    k.tick(bot.next(k.run));
    k.tick(bot.next(k.run));
    k.present(1, 1 / 60);
  }
}

export const SCENES: Record<string, (k: StageKit) => void> = {
  start: (k) => rideFrom(k, 3, 0.6),
  bend: (k) => rideFrom(k, mark(k, 'sBend', -6), 2.4),
  gap: (k) => rideFrom(k, mark(k, 'gap', -10), 2.15),
  gapAhead: (k) => rideFrom(k, mark(k, 'gap', -14), 1.1),
  climb: (k) => rideFrom(k, mark(k, 'climb', -4), 2),
  plank: (k) => rideFrom(k, mark(k, 'plank', -7), 1.8),
  tight: (k) => rideFrom(k, mark(k, 'tightBends', -6), 2.2),
  wobble: (k) => {
    k.stage(mark(k, 'start', 4), { v: 0.5, phi: k.rad(6) });
    k.run.mode = 'pure';
    k.advance(0.72, () => keys({ throttle: -1 }));
  },
  fall: (k) => {
    k.stage(mark(k, 'start', 4), { phi: k.rad(33), w: 2 });
    k.advance(0.45);
  },
};

const STRIPS: Record<string, { every: number; setup: (k: StageKit) => (t: number) => RiderInput }> = {
  rolling: { every: 1 / 60, setup: (k) => (rideFrom(k, 6, 1), () => NO_INPUT) },
  wobble: {
    every: 0.12,
    setup: (k) => {
      k.stage(mark(k, 'start', 4), { v: 0.3, phi: k.rad(3) });
      k.run.mode = 'pure';
      return () => keys({ throttle: -1 });
    },
  },
  falling: {
    every: 0.05,
    setup: (k) => {
      k.stage(mark(k, 'start', 6), { phi: k.rad(26), w: 1.6, v: 4 });
      return () => keys({ throttle: -0.01 });
    },
  },
  landing: {
    every: 0.05,
    setup: (k) => {
      k.stage(mark(k, 'start', 6), { phi: k.rad(8) });
      k.advance(0.6, (t) => keys({ hop: t === 0 }));
      return () => NO_INPUT;
    },
  },
};

export async function contactSheet(name: string, k: StageKit): Promise<void> {
  const strip = STRIPS[name] ?? STRIPS.rolling!;
  const next = strip.setup(k);
  const cols = 4;
  const w = 480;
  const h = 300;
  const out = document.createElement('canvas');
  out.id = 'sheet';
  out.width = w * cols;
  out.height = h * 3;
  const g = out.getContext('2d')!;
  g.font = '16px ui-monospace, monospace';
  let t = 0;
  for (let i = 0; i < 12; i++) {
    // Shadows refresh once per browser frame, so wait for a real one.
    await new Promise((r) => requestAnimationFrame(r));
    await k.render();
    const src = k.canvas;
    const crop = Math.min(src.width / w, src.height / h);
    const cw = w * crop * 0.6;
    const ch = h * crop * 0.6;
    g.drawImage(src, (src.width - cw) / 2, (src.height - ch) * 0.62, cw, ch, (i % cols) * w, Math.floor(i / cols) * h, w - 2, h - 2);
    g.fillStyle = '#111';
    g.fillText(`${(t * 1000).toFixed(0)} ms  lean ${((k.run.rider.phi * 57.3) | 0)}`, (i % cols) * w + 10, Math.floor(i / cols) * h + 22);
    k.advance(strip.every, next);
    t += strip.every;
  }
  document.body.append(out);
}
