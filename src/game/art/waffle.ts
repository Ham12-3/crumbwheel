/** Waffle road, built as real pockets from the same pitch and ridges the simulation rides on. */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, makeRng, smoothstep } from '../../sim/math.ts';
import type { Track } from '../../sim/track.ts';
import { tuning } from '../../sim/tuning.ts';
import type { Scatter } from './scatter.ts';

export const SLAB_LENGTH = 4;
const RUN = 4;
export const THICKNESS = 0.44;
/** Deeper than the 8 cm the wheel can feel. A round rim cannot reach the bottom, so the ride is the same. */
const DEPTH = 0.21;

const hash2 = (x: number, y: number, seed: number): number => {
  let n = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed, 1274126177)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
};
export function noise2(x: number, y: number, seed = 0): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const u = smoothstep(0, 1, x - xi);
  const v = smoothstep(0, 1, y - yi);
  const a = hash2(xi, yi, seed) * (1 - u) + hash2(xi + 1, yi, seed) * u;
  const b = hash2(xi, yi + 1, seed) * (1 - u) + hash2(xi + 1, yi + 1, seed) * u;
  return (a * (1 - v) + b * v) * 2 - 1;
}

/** 1 on a ridge, 0 on a pocket floor. */
function ridgeAt(u: number): number {
  const { wafflePitch: p, waffleRidge: r } = tuning.track;
  const d = Math.abs(u - Math.round(u / p) * p);
  return 1 - smoothstep(r / 2 - 0.012, r / 2 + 0.062, d);
}
/** Where the surface is sampled across one pocket: every curve close up, only the shape further off, then ridge and floor. */
const STOPS = [[0, 0.045, 0.072, 0.12, 0.25, 0.38, 0.4, 0.428, 0.455], [0.05, 0.13, 0.37, 0.45], [0, 0.25]] as const;

function slab(track: Track, from: number, to: number, seed: number, detail: 0 | 1 | 2, broken: [boolean, boolean]): THREE.BufferGeometry {
  const pitch = tuning.track.wafflePitch;
  const rng = makeRng(seed + 11);
  const baked = 0.25 + rng() * 0.45;
  // Rows along the road: a rounded lip and a cut face at each end.
  const rows: [number, number][] = [[from + 0.012, THICKNESS], [from + 0.012, 0.075], [from + 0.022, 0.03], [from + 0.042, 0.008]];
  for (let k = Math.round(from / pitch); k * pitch < to - 1e-6; k++) for (const o of STOPS[detail]) {
    const s = k * pitch + o;
    if (s > from + 0.05 && s < to - 0.05) rows.push([s, 0]);
  }
  // The torn face needs more rows than a clean cut, to be rough all the way down.
  if (broken[0] && !detail) rows.splice(1, 0, [from + 0.012, 0.33], [from + 0.012, 0.23], [from + 0.012, 0.14]);
  rows.push([to - 0.042, 0.008], [to - 0.022, 0.03], [to - 0.012, 0.075], ...(broken[1] && !detail ? [[to - 0.012, 0.14], [to - 0.012, 0.23], [to - 0.012, 0.33]] as [number, number][] : []), [to - 0.012, THICKNESS]);

  // Where the road has snapped off, the end is a bitten, uneven line instead of a clean cut.
  const bite = (s: number, e: number): number => {
    const jag = 0.06 + 0.11 * noise2(e * 1.7, seed, 21) + 0.07 * noise2(e * 5.3, seed, 22) + 0.035 * noise2(e * 15, seed, 23);
    const near = (d: number): number => Math.max(0, jag) * smoothstep(0.4, 0.02, d);
    return (broken[0] ? near(s - from) : 0) - (broken[1] ? near(to - s) : 0);
  };
  const position: number[] = [];
  const color: number[] = [];
  const st: number[] = [];
  let columns = 0;
  const half = track.at((from + to) / 2).width / 2;
  const inner: number[] = [];
  const reach = half - 0.17;
  const kerbed = track.kerbAt(from) > 0 || track.kerbAt(to) > 0;
  for (let k = -Math.ceil(half / pitch); k <= half / pitch; k++) for (const o of STOPS[detail]) {
    const e = k * pitch + o;
    if (Math.abs(e) < reach) inner.push(e);
  }
  // A rolled edge needs its own points to be round.
  if (kerbed) for (const o of detail ? [0.44, 0.26] : [0.46, 0.42, 0.36, 0.3, 0.24]) inner.push(half - o, o - half);
  inner.sort((a, b) => a - b);
  for (const [s, drop] of rows) {
    const q = track.at(s);
    const rolled = track.kerbAt(s);
    const ragged = (side: number): number =>
      noise2(s * 1.3, side * 9, 1) * 0.045 + noise2(s * 4.7, side * 9, 2) * 0.03 + noise2(s * 13, side * 9, 3) * 0.014 - Math.max(0, noise2(s * 0.9, side * 5, 4) - 0.55) * 0.3;
    // [side offset, height below the top, 1 = pale edge, distance walked round the edge]
    const line: [number, number, number, number][] = [];
    const rim = (side: number): [number, number, number, number][] => {
      const w = half + ragged(side);
      return ([[-0.15, 0.004, 0.25, 0], [-0.1, 0.0, 0.5, 0], [-0.055, 0.012, 0.75, 0], [-0.02, 0.04, 0.95, 0.03], [0, 0.1, 1, 0.09], [0.006, 0.19, 1, 0.18], [-0.012, 0.3, 0.9, 0.29], [-0.05, 0.39, 0.7, 0.39], [-0.12, THICKNESS, 0.5, 0.48]] as const)
        .filter((_, i) => !detail || i % 2 === 0)
        .map(([o, y, p, a]) => [side * (w + o), y, p, side * a]);
    };
    const left = rim(-1).reverse();
    line.push(...left, ...inner.map((e): [number, number, number, number] => [e, -1, 0, 0]), ...rim(1));
    columns = line.length;
    for (const [e, y, pale, walked] of line) {
      let down = y;
      let h = 1;
      const edge = half - Math.abs(e);
      if (y < 0) {
        h = Math.max(ridgeAt(s), ridgeAt(e));
        // Pockets cut off by the edge are shallower, as batter runs out there.
        const depth = DEPTH * (0.45 + 0.55 * smoothstep(0.3, 0.55, edge)) * (1 + 0.1 * noise2(s * 0.7, e * 0.7, 5));
        down = depth * (1 - h);
      }
      const roll = rolled * Math.sin(Math.PI * clamp((0.47 - edge) / 0.52, 0, 1)) ** 0.7;
      if (roll > 0 && y < 0) {
        down *= 1 - Math.min(1, roll * 1.6);
        h = Math.max(h, roll);
      }
      const lift = roll * tuning.hazard.kerb.height * (1 + 0.12 * noise2(s * 1.9, e, 9));
      const lump = 0.009 * noise2(s * 3.1, e * 3.1, 6) + 0.006 * noise2(s * 8.3, e * 8.3, 7) - 0.011;
      const cell = hash2(Math.floor(s / pitch), Math.floor(e / pitch) + 40, 8);
      down = drop === THICKNESS ? THICKNESS : Math.max(down, drop) - lump * (y > 0.1 ? 1.6 : 1);
      const x = -Math.sin(q.heading) * e;
      const z = Math.cos(q.heading) * e;
      const torn = drop > 0 && broken[s < (from + to) / 2 ? 0 : 1];
      const along = bite(s, e) + (torn && drop > 0.05 ? Math.sign((from + to) / 2 - s) * 0.05 * noise2(e * 6, down * 9 + seed, 24) : 0);
      position.push(q.x + x + Math.cos(q.heading) * along, q.y - down + (drop < 0.3 ? lift : 0), q.z + z + Math.sin(q.heading) * along);
      color.push(torn ? 0.4 : h, Math.max(pale, torn ? 1 : 0, 0.75 * roll, 0.35 * smoothstep(0.34, 0.16, edge)), clamp(baked + (cell - 0.5) * 0.34, 0, 1));
      // Pocket walls use up texture too, or it would smear down them.
      // Each axis counts only its own walls. Sharing the depth between both ran the texture down at a slant.
      const wall = (u: number): number => (y < 0 ? DEPTH * (1 - ridgeAt(u)) : 0);
      st.push(s + (drop > 0.05 ? drop : 0) + wall(s), e + walked + wall(e));
    }
  }
  const index: number[] = [];
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < columns; j++) {
    const k = (j + 1) % columns;
    const a = i * columns + j;
    const b = i * columns + k;
    index.push(a, b, a + columns, b, b + columns, a + columns);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(color, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

/** Builds the road and returns where its slabs meet, which is where it needs holding up. */
export function buildWaffle(track: Track, material: THREE.Material, scatter: Scatter): number[] {
  const end = Math.floor(track.length / 0.5) * 0.5;
  // Joints fall at every gap, saucer and clock hand as well as every SLAB_LENGTH.
  // Wafer is laid separately, so waffle stops where it starts.
  const beds = track.planks.filter((p) => track.at(p.from - 0.1).surface !== 'wafer' || !track.solidAt(p.from - 0.1)).map((p) => p.from);
  const ends = track.planks.filter((p) => track.at(p.to + 0.1).surface !== 'wafer' || !track.solidAt(p.to + 0.1)).map((p) => p.to);
  const cuts = [...new Set([0, end, ...track.gaps.flatMap((g) => [g.from, g.to]), ...[...track.saucers, ...track.hands].flatMap((q) => [q.s - q.r, q.s + q.r]), ...beds, ...ends].map((s) => Math.round(s * 1000) / 1000))].sort((a, b) => a - b);
  const joints: number[] = [];
  let i = 0;
  for (let c = 0; c + 1 < cuts.length; c++) {
    const [from, to] = [cuts[c]!, cuts[c + 1]!];
    if (!track.solidAt((from + to) / 2) || ['wafer', 'china'].includes(track.at((from + to) / 2).surface)) continue;
    const snapped: [boolean, boolean] = [from > 0 && !track.solidAt(from - 0.1), to < end && !track.solidAt(to + 0.1)];
    const parts = Math.max(1, Math.round((to - from) / SLAB_LENGTH));
    const cut = (k: number): number => (k === parts ? to : k ? Math.round((from + (k * (to - from)) / parts) / 0.5) * 0.5 : from);
    joints.push(from + 0.2, ...Array.from({ length: parts - 1 }, (_, k) => cut(k + 1)), to - 0.2);
    // Four slabs to a mesh: fewer things to draw, and still small enough to swap by distance.
    for (let k = 0; k < parts; i += RUN, k += RUN) {
      const make = (detail: 0 | 1 | 2): THREE.Mesh => {
        const run = Array.from({ length: Math.min(RUN, parts - k) }, (_, n) => slab(track, cut(k + n), cut(k + n + 1), i + n, detail, [k + n === 0 && snapped[0], k + n === parts - 1 && snapped[1]]));
        const mesh = new THREE.Mesh(mergeGeometries(run), material);
        mesh.castShadow = detail < 2;
        mesh.receiveShadow = true;
        scatter.group.add(mesh);
        return mesh;
      };
      const [full, plain, faint] = [make(0), make(1), make(2)];
      scatter.levels([full, plain, faint], [26, 90]);
    }
  }
  return joints;
}
