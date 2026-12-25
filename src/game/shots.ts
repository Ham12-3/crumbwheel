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

/** Looks at the mouse from anywhere, in the mouse's own directions: forward, up, right. */
function portrait(k: StageKit, from: [number, number, number], to: [number, number, number], fov: number): void {
  const cam = k.view.camera;
  const { x, y, z, psi } = k.run.rider;
  const at = (p: [number, number, number]): [number, number, number] => [x + Math.cos(psi) * p[0] - Math.sin(psi) * p[2], y + p[1], z + Math.sin(psi) * p[0] + Math.cos(psi) * p[2]];
  cam.position.set(...at(from));
  cam.up.set(0, 1, 0);
  cam.lookAt(...at(to));
  cam.fov = fov;
  cam.updateProjectionMatrix();
}

/** These views belong to the M2 corner, not level 1. */
export const CORNER_VIEWS = new Set(['corner', 'cornerBend', 'overlook', 'mouseBack', 'mouseSide', 'mouseFront', 'biscuit', 'waffle', 'waffleEdge', 'roofs', 'fog', 'slates', 'lantern', 'furClose', 'potBase', 'mossClose']);

export const SCENES: Record<string, (k: StageKit) => void> = {
  // The beauty corner.
  corner: (k) => rideFrom(k, 4, 0.9),
  cornerBend: (k) => rideFrom(k, 10, 2),
  overlook: (k) => rideFrom(k, 22, 1),
  mouseBack: (k) => (rideFrom(k, 9, 1), portrait(k, [-2.1, 1.75, 0.15], [0, 1.35, 0], 40)),
  mouseSide: (k) => (rideFrom(k, 9, 1), portrait(k, [0.35, 1.5, 2.5], [0.05, 1.3, 0], 40)),
  mouseFront: (k) => (rideFrom(k, 9, 1), portrait(k, [2.0, 1.55, -0.9], [0, 1.35, 0], 40)),
  biscuit: (k) => (rideFrom(k, 7, 0.8), portrait(k, [0.55, 0.75, 1.75], [0, 0.48, 0], 38)),
  waffle: (k) => (rideFrom(k, 6, 0.3), portrait(k, [1.2, 1.6, 0.9], [3.4, 0, -0.4], 42)),
  waffleEdge: (k) => (rideFrom(k, 6, 0.3), portrait(k, [2.6, 0.5, -3.4], [4.2, -0.15, -1.6], 40)),
  roofs: (k) => (rideFrom(k, 14, 0.3), portrait(k, [-6, 5.5, -3], [30, -4, 11], 50)),
  fog: (k) => (rideFrom(k, 24, 0.3), portrait(k, [0, 3, -3], [40, -9, -42], 46)),
  slates: (k) => (rideFrom(k, 12, 0.3), portrait(k, [2, 2.5, -2.5], [9, -5, -7], 44)),
  lantern: (k) => (rideFrom(k, 12.5, 0.8), portrait(k, [1.2, 2.1, 0.3], [-1.6, 1.75, -1.9], 46)),
  // Close-ups of things that are easy to get wrong.
  furClose: (k) => (rideFrom(k, 9, 1), portrait(k, [-1.15, 1.75, 0.75], [0, 1.4, 0], 34)),
  potBase: (k) => (rideFrom(k, 12, 0.3), portrait(k, [3, 4.5, 1], [16, 0.5, 13], 34)),
  mossClose: (k) => (rideFrom(k, 14, 1), portrait(k, [0.5, 2.4, 1.2], [4, -2.6, 5.5], 40)),
  // Level 1, in riding order.
  spawn: (k) => k.advance(0.1),
  sillStart: (k) => rideFrom(k, 3, 1),
  sillWindow: (k) => rideFrom(k, 10, 1.2),
  firstBend: (k) => rideFrom(k, mark(k, 'firstBend', -4), 1.6),
  crack: (k) => rideFrom(k, mark(k, 'crack', -11), 1.2),
  parapet: (k) => rideFrom(k, mark(k, 'parapet', -2), 1.6),
  climbUp: (k) => rideFrom(k, mark(k, 'climb', -3), 2),
  descent: (k) => rideFrom(k, mark(k, 'descent', -4), 1.2),
  fastBend: (k) => rideFrom(k, mark(k, 'fastBend', -3), 1.6),
  bigGap: (k) => rideFrom(k, mark(k, 'gap', -12), 1.3),
  overGap: (k) => rideFrom(k, mark(k, 'gap', -8), 1.75),
  sWay: (k) => rideFrom(k, mark(k, 'sBend', -3), 1.8),
  alleyIn: (k) => rideFrom(k, mark(k, 'alley', -8), 1.2),
  alley: (k) => rideFrom(k, mark(k, 'alley', 2), 1.4),
  lastClimb: (k) => rideFrom(k, mark(k, 'lastClimb', -4), 1.8),
  lastGap: (k) => rideFrom(k, mark(k, 'lastGap', -11), 1.2),
  lastBends: (k) => rideFrom(k, mark(k, 'lastBends', -3), 2),
  finishAhead: (k) => rideFrom(k, mark(k, 'homeStraight', -1), 1.2),
  sugarClose: (k) => {
    const c = k.track.crystals[1]!;
    k.stage(c.s - 3);
    portrait(k, [1.4, 0.75, c.e + 0.75], [3, 0.1, c.e], 34);
  },
  tornEdge: (k) => {
    k.stage(mark(k, 'gap', -3));
    portrait(k, [3.2, 1.9, 3.2], [3.6, -0.3, 0], 46);
  },
  theEnd: (k) => rideFrom(k, mark(k, 'finish', 1), 1),
  // Christmas things, close to.
  waving: (k) => (k.stage(mark(k, 'parapet')), portrait(k, [32, 6, 14], [52, 3.5, 27], 34)),
  hatClose: (k) => (rideFrom(k, 34, 0.5), portrait(k, [-0.75, 2.15, 0.95], [0.08, 1.92, 0], 32)),
  bootsUp: (k) => (k.stage(mark(k, 'gap')), portrait(k, [20, 12, 14], [45, 18, 29], 34)),
  swagClose: (k) => (rideFrom(k, 34, 0.5), portrait(k, [-1.5, 1.7, 0.4], [3.5, 0.7, -2.6], 44)),
  bakery: (k) => (k.stage(8), portrait(k, [-2, 3.4, -1.6], [9, 4.5, 9], 50)),
  // The grey M1 track.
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
