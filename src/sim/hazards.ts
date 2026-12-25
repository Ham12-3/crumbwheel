/**
 * Everything on a level that moves or breaks: wafer planks, swinging spoons, wind, the gull, spinning saucers and the teapot.
 * All but the gull depend only on the clock, so the mouse can look ahead and be afraid of them in time.
 */
import { clamp, rad, smoothstep, wrapAngle } from './math.ts';
import type { Rider } from './rider.ts';
import type { Hand, Pour, Spoon, Track, Wind } from './track.ts';
import { tuning } from './tuning.ts';

/** A flat spot. `at` is the wheel angle at which its middle touches the ground, `half` is half its width as an angle. */
export interface Bite { at: number; half: number }

/** How much lower the biscuit's middle sits because a flat spot is underneath it. This is the real shape of a cut circle. */
export function biteSag(bites: readonly Bite[], angle: number): number {
  let sag = 0;
  for (const b of bites) {
    const off = Math.abs(wrapAngle(angle - b.at));
    if (off < b.half) sag = Math.max(sag, tuning.wheel.radius * (1 - Math.cos(b.half - off)));
  }
  return sag;
}

/** How fast the biscuit slaps down as the middle of a flat spot passes underneath, or 0 if none did. */
export function biteThump(bites: readonly Bite[], from: number, to: number, v: number): number {
  let hit = 0;
  for (const b of bites) {
    const [p, q] = [wrapAngle(from - b.at), wrapAngle(to - b.at)];
    if (p < 0 && q >= 0 && q - p < 1) hit = Math.max(hit, 2 * v * Math.sin(b.half));
  }
  return hit;
}

/** Where a spoon hangs at time `t`: metres right of the centre line, and its sideways speed. */
export function spoonAt(sp: Spoon, t: number): { e: number; v: number } {
  const a = ((t / sp.period) + sp.phase) * Math.PI * 2;
  return { e: sp.reach * Math.sin(a), v: ((sp.reach * Math.PI * 2) / sp.period) * Math.cos(a) };
}

/**
 * A teapot at time `t`: how far it has tipped and how hard it pours, each 0 to 1.
 * It tips for the better part of a second before anything comes out.
 */
export function pourAt(p: Pour, t: number): { tip: number; flow: number } {
  const q = (((t / p.period + p.phase) % 1) + 1) % 1;
  return { tip: smoothstep(0.2, 0.42, q) * (1 - smoothstep(0.76, 0.92, q)), flow: smoothstep(0.42, 0.45, q) * (1 - smoothstep(0.74, 0.79, q)) };
}

/**
 * A clock hand at time `t`. `angle` goes from 0, lying level, through half a circle, where it lies level again.
 * It turns the way clocks do: seen from outside, the far end goes down first. `soon` runs from 0 to 1 as it gets ready to turn.
 */
export function handAt(h: Hand, t: number): { angle: number; turning: boolean; soon: number } {
  const { turn, warn, jerk } = tuning.hazard.hand;
  const at = ((((t / h.period + h.phase) % 1) + 1) % 1) * h.period;
  const still = h.period - turn;
  if (at >= still) return { angle: Math.PI * smoothstep(0, 1, (at - still) / turn), turning: true, soon: 1 };
  const soon = clamp((at - still + warn) / warn, 0, 1);
  // Three ticks: a quick jerk each, dying away.
  const beat = (soon * 3) % 1;
  return { angle: soon > 0 ? jerk * Math.sin(beat * 14) * Math.exp(-beat * 5) : 0, turning: false, soon };
}

/** 0 to 1: how hard a gust blows at time `t`. Calm for the first third of each round. */
export function gustAt(w: Wind, t: number): number {
  const p = (((t / w.period + w.phase) % 1) + 1) % 1;
  return smoothstep(0.35, 0.5, p) * (1 - smoothstep(0.78, 0.95, p));
}

/** How hard the wind blows near a place, signed by its direction, a little before the mouse feels it. */
export function windNear(track: Track, s: number, clock: number): number {
  const w = track.winds.find((q) => s > q.from - 45 && s < q.to + 6);
  return w ? Math.sign(w.push) * gustAt(w, clock + tuning.hazard.windWarning) : 0;
}

export type GullPhase = 'away' | 'coming' | 'leaving';
export interface Gull {
  phase: GullPhase;
  /** Seconds since it set off. It strikes at `tuning.hazard.gull.strike`. */
  t: number;
  /** The side it comes from, -1 left or 1 right. */
  side: number;
  /** Where across the road it has chosen to strike. It stops following the mouse `lock` seconds before. */
  aim: number;
  locked: boolean;
  /** Whether the last strike took a bite. */
  hit: boolean;
  visits: number;
  bites: number;
}

export class Hazards {
  clock = 0;
  /** When each plank was first stood on. Infinity while untouched. */
  readonly touched: number[];
  readonly gull: Gull = { phase: 'away', t: 0, side: 1, aim: 0, locked: false, hit: false, visits: 0, bites: 0 };
  /** Counts planks that have snapped, for sound and crumbs. */
  snapped = 0;
  private armed: boolean[];
  private readonly track: Track;

  constructor(track: Track) {
    this.track = track;
    this.touched = track.planks.map(() => Infinity);
    this.armed = track.gulls.map(() => true);
  }

  /** New planks, and the gull forgets what it did past `s`. The clock keeps running, so spoons never jump. */
  reset(s: number): void {
    this.touched.fill(Infinity);
    this.armed = this.track.gulls.map((g) => g.s > s);
    Object.assign(this.gull, { phase: 'away', t: 0, locked: false, hit: false });
  }

  /** Which plank is at `s`, or -1. */
  plankAt(s: number): number {
    const { planks } = this.track;
    for (let i = 0; i < planks.length && planks[i]!.from <= s; i++) if (s < planks[i]!.to) return i;
    return -1;
  }

  broken(s: number, t: number): boolean {
    const i = this.plankAt(s);
    return i >= 0 && t >= this.touched[i]! + this.track.planks[i]!.fuse;
  }

  /** What a clock hand offers at `s`, or null where the road does not run over one. */
  deck(s: number, t: number): { y: number; grade: number; solid: boolean } | null {
    const h = this.track.handOver(s);
    if (!h) return null;
    const { angle } = handAt(h, t);
    // Past upright it is the other end that comes round.
    const lean = angle > Math.PI / 2 ? angle - Math.PI : angle;
    const y = this.track.at(h.s).y;
    const grade = -Math.tan(lean);
    const solid = Math.abs(grade) < tuning.hazard.hand.steep && Math.abs(s - h.s) <= h.r * Math.cos(lean) + 0.02;
    return solid ? { y: y + (s - h.s) * grade, grade, solid } : { y, grade: 0, solid };
  }

  /** 0 untouched, 1 about to snap, above 1 gone. */
  wear(i: number): number {
    return Math.max(0, (this.clock - this.touched[i]!) / this.track.planks[i]!.fuse);
  }

  /** Sideways push on the mouse at time `t`, in rad/s². Positive tips it right. */
  push(r: Rider, t: number): number {
    const h = tuning.hazard;
    let total = 0;
    for (const w of this.track.winds) {
      if (r.s < w.from - 2 || r.s > w.to + 2) continue;
      const inside = smoothstep(w.from - 2, w.from + 1, r.s) * (1 - smoothstep(w.to - 1, w.to + 2, r.s));
      if (inside > 0) total += w.push * gustAt(w, t) * inside;
    }
    for (const sp of this.track.spoons) {
      if (Math.abs(sp.s - r.s) > h.spoon.length) continue;
      const bowl = spoonAt(sp, t);
      const off = r.e + tuning.balance.comHeight * Math.sin(r.phi) - bowl.e;
      // It only pushes what is in front of it, never pulls.
      if (Math.abs(off) < h.spoon.width && off * bowl.v > -0.2) total += clamp(bowl.v * h.spoon.push, -h.spoon.most, h.spoon.most);
    }
    // A saucer turning under the biscuit tips the mouse the other way.
    if (r.grounded) {
      const plate = this.track.saucerAt(r.s);
      if (plate) total -= plate.spin * r.v * h.saucer.tip * smoothstep(0, 0.6, plate.r - Math.abs(r.s - plate.s));
    }
    const wet = this.poured(r, t);
    if (wet) total += Math.sign(r.e + tuning.balance.comHeight * Math.sin(r.phi) - wet.e || 1) * h.pour.shove * wet.flow;
    return total;
  }

  /** The stream of tea that is landing on the mouse, if one is. */
  poured(r: Rider, t: number): { e: number; flow: number } | null {
    const { reach } = tuning.hazard.pour;
    for (const p of this.track.pours) {
      if (Math.abs(p.s - r.s) > reach || Math.abs(p.e - r.e) > reach) continue;
      const { flow } = pourAt(p, t);
      if (flow > 0.05) return { e: p.e, flow };
    }
    return null;
  }

  /** Moves the clock on and lets planks and the gull react to the rider. Returns a bite if the gull got one. */
  step(r: Rider, riding: boolean, dt: number): Bite | null {
    this.clock += dt;
    if (riding && r.grounded) {
      const i = this.plankAt(r.s);
      if (i >= 0 && this.touched[i] === Infinity) this.touched[i] = this.clock;
    }
    this.snapped = 0;
    for (let i = 0; i < this.touched.length; i++) if (this.clock >= this.touched[i]! + this.track.planks[i]!.fuse) this.snapped++;
    return this.fly(r, riding, dt);
  }

  private fly(r: Rider, riding: boolean, dt: number): Bite | null {
    const g = this.gull;
    const h = tuning.hazard.gull;
    if (g.phase === 'away') {
      const i = this.track.gulls.findIndex((q, k) => this.armed[k] && r.s >= q.s && r.s < q.s + 3);
      if (!riding || i < 0) return null;
      this.armed[i] = false;
      Object.assign(g, { phase: 'coming', t: 0, side: this.track.gulls[i]!.side, aim: r.e, locked: false, hit: false });
      g.visits++;
      return null;
    }
    g.t += dt;
    if (g.phase === 'leaving') {
      if (g.t > h.strike + h.leave) g.phase = 'away';
      return null;
    }
    if (g.t < h.strike - h.lock) g.aim = r.e;
    else g.locked = true;
    if (g.t < h.strike) return null;
    g.phase = 'leaving';
    const low = r.y - this.track.at(r.s).y < h.clear;
    g.hit = riding && low && Math.abs(r.e - g.aim) < h.reach;
    if (!g.hit) return null;
    g.bites++;
    // It snaps at the front of the rim, a quarter turn from the ground.
    return { at: r.wheelAngle + Math.PI / 2, half: rad(h.biteDeg) };
  }
}
