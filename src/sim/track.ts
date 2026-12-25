/** A track is a centre line sampled every 10 cm, built from straights and eased bends. */
import { clamp, lerp, rad, smoothstep } from './math.ts';
import { tuning } from './tuning.ts';
import type { SurfaceName } from './tuning.ts';

export interface Piece {
  length?: number;
  /** Bend radius in metres and angle in degrees. Positive angle turns right. */
  radius?: number;
  angle?: number;
  /** Metres used to ease into and out of the bend. */
  ease?: number;
  width?: number;
  /** Rise over run. 0.1 climbs 1 m every 10 m. */
  grade?: number;
  surface?: SurfaceName;
  gap?: boolean;
  /** Splits the piece into wafer planks that snap `fuse` seconds after you first touch them. */
  planks?: { count: number; fuse: number };
  /** Spoons hanging over this piece. `at` is metres from its start, `phase` is 0 to 1. */
  spoons?: { at: number; reach?: number; period?: number; phase?: number }[];
  /** Gusts along this piece, in rad/s². Positive blows to the right. */
  wind?: { push: number; period?: number; phase?: number };
  /** The gull sets off when you get this far into the piece. */
  gull?: { at: number; side: -1 | 1 };
  /** A spinning saucer takes the place of the road. `spin` is in rad/s, positive to the right. The piece is as long as the saucer is wide. */
  saucer?: { spin: number };
  /** Pools of tea: metres from the start of the piece, metres right of the middle, and how big. */
  puddles?: { at: number; e?: number; r?: number }[];
  /** A teapot that pours on to the road, over and over, with a pool under it. */
  pours?: { at: number; e?: number; period?: number; phase?: number }[];
  /** A clock hand spans a break in the road, held in its middle. Now and then it turns half a circle, and for that long there is no road. */
  hand?: { period?: number; phase?: number };
  /** Tea all over the road. */
  tea?: boolean;
  lantern?: boolean;
  /** The waffle's edge is rolled up along here, so the biscuit bumps along it instead of going over. */
  kerb?: boolean;
  /** Fastest speed this piece is meant to be ridden at. */
  speed?: number;
  name?: string;
  /** Sugar crystals laid along this piece: how many, and how far right of centre the line starts and ends. */
  /** `span` keeps the line to part of the piece, as fractions of its length. */
  crystals?: { count: number; from: number; to?: number; span?: [number, number] };
}

export interface Plank { from: number; to: number; fuse: number }
export interface Spoon { s: number; reach: number; period: number; phase: number }
export interface Saucer { s: number; spin: number; r: number }
export interface Puddle { s: number; e: number; r: number }
export interface Pour { s: number; e: number; period: number; phase: number }
/** `r` is half its length. */
export interface Hand { s: number; r: number; period: number; phase: number }
export interface Wind { from: number; to: number; push: number; period: number; phase: number }

export interface TrackSample {
  s: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  curvature: number;
  grade: number;
  width: number;
  surface: SurfaceName;
  solid: boolean;
  speed: number;
  tea: boolean;
}

export interface Located {
  s: number;
  /** Distance right of the centre line. */
  e: number;
}

export interface Crystal extends Located {
  x: number;
  y: number;
  z: number;
}

export const DS = 0.1;

export class Track {
  readonly name: string;
  readonly samples: TrackSample[] = [];
  readonly lanterns: number[] = [];
  readonly gaps: { from: number; to: number }[] = [];
  readonly crystals: Crystal[] = [];
  readonly planks: Plank[] = [];
  readonly spoons: Spoon[] = [];
  readonly winds: Wind[] = [];
  readonly saucers: Saucer[] = [];
  readonly puddles: Puddle[] = [];
  readonly pours: Pour[] = [];
  readonly hands: Hand[] = [];
  readonly kerbs: { from: number; to: number }[] = [];
  readonly gulls: { s: number; side: -1 | 1 }[] = [];
  readonly marks: Record<string, { from: number; to: number }> = {};
  readonly length: number;
  readonly finish: number;

  constructor(name: string, pieces: Piece[], defaults: { width: number; surface: SurfaceName }) {
    this.name = name;
    const curvature: number[] = [];
    const grade: number[] = [];
    const width: number[] = [];
    const surface: SurfaceName[] = [];
    const solid: boolean[] = [];
    const speed: number[] = [];
    const tea: boolean[] = [];
    const sweets: Located[] = [];
    for (const p of pieces) {
      const from = curvature.length;
      const k = p.radius ? Math.sign(p.angle ?? 0) / p.radius : 0;
      const ease = p.ease ?? 4;
      const length = p.radius ? p.radius * rad(Math.abs(p.angle ?? 0)) + ease : p.saucer ? tuning.hazard.saucer.radius * 2 : (p.length ?? 0);
      if (p.radius && length < 2 * ease) throw new Error(`${name}: bend too short for its ease`);
      const n = Math.round(length / DS);
      for (let i = 0; i < n; i++) {
        const at = (i + 0.5) * DS;
        const t = p.radius ? clamp(Math.min(at, length - at) / ease, 0, 1) : 0;
        curvature.push(k * t * t * (3 - 2 * t));
        grade.push(p.grade ?? 0);
        const across = tuning.hazard.saucer.radius;
        // A round plate is narrower where you roll on and off, but its neighbours overlap the corners.
        width.push(p.saucer ? clamp(2 * Math.sqrt(across ** 2 - (at - across) ** 2), across * 1.3, across * 1.8) : (p.width ?? defaults.width));
        surface.push(p.saucer ? 'china' : (p.surface ?? defaults.surface));
        solid.push(!p.gap && !p.hand);
        speed.push(p.speed ?? tuning.speed.cruise);
        tea.push(p.tea ?? false);
      }
      const to = curvature.length;
      if (p.gap) this.gaps.push({ from: from * DS, to: to * DS });
      if (p.planks) {
        const each = ((to - from) * DS) / p.planks.count;
        for (let i = 0; i < p.planks.count; i++) this.planks.push({ from: from * DS + i * each, to: from * DS + (i + 1) * each, fuse: p.planks.fuse });
      }
      for (const q of p.spoons ?? []) this.spoons.push({ s: from * DS + q.at, reach: q.reach ?? 1.7, period: q.period ?? 3.4, phase: q.phase ?? 0 });
      if (p.saucer) this.saucers.push({ s: ((from + to) / 2) * DS, spin: p.saucer.spin, r: tuning.hazard.saucer.radius });
      for (const q of p.puddles ?? []) this.puddles.push({ s: from * DS + q.at, e: q.e ?? 0, r: q.r ?? 0.9 });
      for (const q of p.pours ?? []) {
        this.pours.push({ s: from * DS + q.at, e: q.e ?? 0, period: q.period ?? 4.6, phase: q.phase ?? 0 });
        this.puddles.push({ s: from * DS + q.at, e: q.e ?? 0, r: tuning.hazard.pour.pool });
      }
      if (p.hand) this.hands.push({ s: ((from + to) / 2) * DS, r: ((to - from) / 2) * DS, period: p.hand.period ?? 6.6, phase: p.hand.phase ?? 0 });
      if (p.wind) this.winds.push({ from: from * DS, to: to * DS, push: p.wind.push, period: p.wind.period ?? 4.5, phase: p.wind.phase ?? 0 });
      if (p.gull) this.gulls.push({ s: from * DS + p.gull.at, side: p.gull.side });
      if (p.kerb) {
        const last = this.kerbs.at(-1);
        if (last && Math.abs(last.to - from * DS) < DS / 2) last.to = to * DS;
        else this.kerbs.push({ from: from * DS, to: to * DS });
      }
      if (p.lantern) this.lanterns.push(from * DS + 1);
      if (p.crystals) {
        const { count, from: a, to: b = a, span: [start, end] = [0, 1] } = p.crystals;
        // They sit where two ridges cross, so they never sink into a pocket.
        const pitch = tuning.track.wafflePitch;
        const snap = (u: number): number => Math.round(u / pitch) * pitch;
        for (let i = 0; i < count; i++) {
          const t = (i + 0.5) / count;
          sweets.push({ s: snap((from + (to - from) * lerp(start, end, t)) * DS), e: snap(lerp(a, b, t)) });
        }
      }
      if (p.name) this.marks[p.name] = { from: from * DS, to: to * DS };
    }
    const g = blur(grade, 20);
    const w = blur(width, 10);
    let x = 0;
    let y = 0;
    let z = 0;
    let heading = 0;
    for (let i = 0; i < curvature.length; i++) {
      this.samples.push({
        s: i * DS, x, y, z, heading,
        curvature: curvature[i]!, grade: g[i]!, width: w[i]!,
        surface: surface[i]!, solid: solid[i]!, speed: speed[i]!, tea: tea[i]!,
      });
      const mid = heading + (curvature[i]! * DS) / 2;
      x += Math.cos(mid) * DS;
      z += Math.sin(mid) * DS;
      y += g[i]! * DS;
      heading += curvature[i]! * DS;
    }
    for (const c of sweets) this.crystals.push({ ...c, ...this.point(c.s, c.e) });
    this.length = this.samples.length * DS;
    this.finish = this.marks.finish?.from ?? this.length - 6;
  }

  /** Interpolated centre line. Past either end it carries on straight. */
  at(s: number): TrackSample {
    const last = this.samples.length - 1;
    const f = clamp(s / DS, 0, last);
    const i = Math.min(Math.floor(f), last - 1);
    const t = f - i;
    const a = this.samples[i]!;
    const b = this.samples[i + 1]!;
    const near = t < 0.5 ? a : b;
    return {
      s,
      x: lerp(a.x, b.x, t), y: lerp(a.y, b.y, t), z: lerp(a.z, b.z, t),
      heading: lerp(a.heading, b.heading, t),
      curvature: lerp(a.curvature, b.curvature, t),
      grade: lerp(a.grade, b.grade, t),
      width: lerp(a.width, b.width, t),
      surface: near.surface, solid: this.solidAt(s), speed: near.speed, tea: near.tea,
    };
  }

  solidAt(s: number): boolean {
    if (s < 0 || s > this.length) return false;
    for (const g of this.gaps) if (s >= g.from && s < g.to) return false;
    return !this.handOver(s);
  }

  /** Whether there is tea underfoot. */
  wet(s: number, e: number): boolean {
    return this.at(s).tea || this.puddles.some((p) => (s - p.s) ** 2 + (e - p.e) ** 2 < p.r ** 2);
  }

  /** The clock hand that carries the road at `s`, if one does. */
  handOver(s: number): Hand | undefined {
    return this.hands.find((h) => s >= h.s - h.r && s < h.s + h.r);
  }

  /** The saucer at `s`, if there is one. */
  saucerAt(s: number): Saucer | undefined {
    return this.saucers.find((q) => Math.abs(s - q.s) < q.r);
  }

  /** How far the edge is rolled up here: 1 along a kerb, easing to 0 over its last metre and a half. */
  kerbAt(s: number): number {
    for (const k of this.kerbs) if (s >= k.from && s < k.to) return smoothstep(0, 1.5, k.to - s);
    return 0;
  }

  /** Nearest point on the centre line, searching only near `hint` so crossing tracks never confuse it. */
  locate(x: number, z: number, hint: number): Located {
    let i = clamp(Math.round(hint / DS), 0, this.samples.length - 1);
    const d2 = (j: number): number => {
      const q = this.samples[j]!;
      return (q.x - x) ** 2 + (q.z - z) ** 2;
    };
    let best = d2(i);
    for (;;) {
      if (i + 1 < this.samples.length && d2(i + 1) < best) best = d2(++i);
      else if (i > 0 && d2(i - 1) < best) best = d2(--i);
      else break;
    }
    const q = this.samples[i]!;
    const dx = x - q.x;
    const dz = z - q.z;
    const c = Math.cos(q.heading);
    const n = Math.sin(q.heading);
    const e = -dx * n + dz * c;
    const along = (dx * c + dz * n) / Math.max(0.2, 1 - q.curvature * e);
    return { s: q.s + clamp(along, -DS, DS), e };
  }

  /** World position of a point `e` metres right of the centre line. */
  point(s: number, e: number): { x: number; y: number; z: number } {
    const q = this.at(s);
    return { x: q.x - Math.sin(q.heading) * e, y: q.y, z: q.z + Math.cos(q.heading) * e };
  }
}

function blur(values: number[], half: number): number[] {
  const n = values.length;
  const sum = [0];
  for (const v of values) sum.push(sum[sum.length - 1]! + v);
  return values.map((_, i) => {
    const a = Math.max(0, i - half);
    const b = Math.min(n, i + half + 1);
    return (sum[b]! - sum[a]!) / (b - a);
  });
}

/**
 * How far one side of the biscuit sinks into the waffle, from the real pocket shape:
 * a round rim resting across the ridges either side of a pocket.
 */
export function pocketSink(s: number, e: number, depth: number): number {
  if (depth <= 0) return 0;
  const { waffleRidge: ridge, wafflePitch: pitch } = tuning.track;
  const toRidge = (u: number): number => Math.max(0, Math.abs(u - Math.round(u / pitch) * pitch) - ridge / 2);
  const r = tuning.wheel.radius;
  const half = (pitch - ridge) / 2;
  const along = toRidge(s);
  // The rim pivots over the nearer ridge edge, so it is lowest in the middle of the pocket.
  const sink = Math.min(depth, r - Math.sqrt(r * r - Math.min(along, half) ** 2));
  // Ridges running along the track hold the rim up, with a 4 cm rounded shoulder.
  return sink * clamp(toRidge(e) / 0.04, 0, 1);
}
