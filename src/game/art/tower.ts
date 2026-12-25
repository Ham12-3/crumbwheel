/** Level 5: the clock tower. Its walls and dials, the brackets that carry the road round it, and the hands and pendulums that move. */
import * as THREE from 'three/webgpu';
import { handAt } from '../../sim/hazards.ts';
import { smoothstep } from '../../sim/math.ts';
import type { Run } from '../../sim/run.ts';
import type { Track } from '../../sim/track.ts';
import type { Assets } from './assets.ts';
import { LINE_HIGH } from './perils.ts';
import type { Place } from './places.ts';
import type { Scatter } from './scatter.ts';
import { THICKNESS } from './waffle.ts';

/** These match art/blender/tower.py: half its width, how far each corner is cut back, and the height of a storey. */
const HALF = 23.5;
const CUT = 8;
const STOREY = 10;
/** Where the gallery starts. The road ends below it. */
export const TOP = 30;
const LOWEST = -60;
/** A hand's middle is this far below the side you ride on. */
const HUB = 0.35;

type At = (x: number, y: number, z: number, turn?: [number, number, number], scale?: number | [number, number, number]) => THREE.Matrix4;
type Between = (a: THREE.Vector3, b: THREE.Vector3, thick?: number) => void;

/** How far a point is outside the walls. Negative inside. */
export function outside(tower: { x: number; z: number }, x: number, z: number, half = HALF): number {
  const [u, v] = [Math.abs(x - tower.x), Math.abs(z - tower.z)];
  return Math.max(u - half, v - half, (u + v - (2 * half - CUT)) / Math.SQRT2);
}

/** Its eight corners, seen from above. */
export function towerPlan(tower: { x: number; z: number }): [number, number][] {
  return [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([a, b], i) => {
    const [p, q]: [number, number][] = [[tower.x + a! * HALF, tower.z + b! * (HALF - CUT)], [tower.x + a! * (HALF - CUT), tower.z + b! * HALF]];
    return i % 2 ? [p!, q!] : [q!, p!];
  });
}

/** The spot on the wall straight across from the road at `s`, or null where the road is not beside the tower. */
export function wallBeside(track: Track, tower: { x: number; z: number }, s: number): THREE.Vector3 | null {
  for (let e = 2; e < 10; e += 0.1) {
    const p = track.point(s, -e);
    if (outside(tower, p.x, p.z) < 0) return new THREE.Vector3(p.x, p.y, p.z);
  }
  return null;
}

/** Whether the tower stands between `eye` and all of a ball. Anything it hides is not worth drawing. */
export function hider(tower: { x: number; z: number }): (eye: THREE.Vector3, ball: THREE.Sphere) => boolean {
  return (eye, { center, radius }) => {
    // Shrunk by the size of the ball, and by how far the camera may be from the mouse.
    const less = Math.max(radius, 6.5);
    const [ax, az, bx, bz] = [eye.x - tower.x, eye.z - tower.z, center.x - tower.x, center.z - tower.z];
    let [from, to] = [0, 1];
    for (let k = 0; k < 8; k++) {
      const [nx, nz] = [Math.cos((k * Math.PI) / 4), Math.sin((k * Math.PI) / 4)];
      const limit = (k % 2 ? (2 * HALF - CUT) / Math.SQRT2 : HALF) - less;
      const [a, b] = [ax * nx + az * nz - limit, bx * nx + bz * nz - limit];
      if (a > 0 && b > 0) return false;
      if (a > 0) from = Math.max(from, a / (a - b));
      else if (b > 0) to = Math.min(to, a / (a - b));
    }
    return from < to;
  };
}

/** The turn that makes a model's +z look straight out from a wall, for each side: south, east, north, west. */
const SIDES = [0, Math.PI / 2, Math.PI, -Math.PI / 2];
const outward = (turn: number): THREE.Vector3 => new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));

export function buildTower(track: Track, place: Place, field: Scatter, at: At, block: (material: string, shape: number[], index: number[], uvs?: number[]) => THREE.Mesh, group: THREE.Group, assets: Assets, named: Record<string, THREE.Material>): void {
  const t = place.tower!;
  // The core behind the bricks. It throws the shadow, so the bricks need not.
  const plan = towerPlan({ x: 0, z: 0 });
  const shape: number[] = [];
  const index: number[] = [];
  const uvs: number[] = [];
  plan.forEach(([x, z], i) => {
    const [x2, z2] = plan[(i + 1) % 8]!;
    const long = Math.hypot(x2 - x, z2 - z) / 7;
    const n = shape.length / 3;
    shape.push(t.x + x, LOWEST, t.z + z, t.x + x2, LOWEST, t.z + z2, t.x + x2, TOP, t.z + z2, t.x + x, TOP, t.z + z);
    uvs.push(0, LOWEST / 7, long, LOWEST / 7, long, TOP / 7, 0, TOP / 7);
    index.push(n, n + 2, n + 1, n, n + 3, n + 2);
  });
  block('mortar', shape, index, uvs);

  const floors = Array.from({ length: (TOP - LOWEST) / STOREY }, (_, k) => LOWEST + k * STOREY).filter((y) => y > -45);
  const dials = track.hands.map((h) => {
    const q = track.at(h.s);
    const wall = wallBeside(track, t, h.s)!;
    return { h, q, wall, turn: Math.atan2(q.x - wall.x, q.z - wall.z) };
  });
  SIDES.forEach((turn, side) => {
    const out = outward(turn);
    const along = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    field.add('towerFace', floors.map((y) => at(t.x + out.x * HALF, y, t.z + out.z * HALF, [0, turn, 0])), { key: `face${side}` });
    const diagonal = turn + Math.PI / 4;
    const far = (2 * HALF - CUT) / Math.SQRT2;
    field.add('towerCorner', floors.map((y) => at(t.x + Math.sin(diagonal) * far, y, t.z + Math.cos(diagonal) * far, [0, diagonal, 0])), { key: `corner${side}` });
    // Windows wherever there is no dial, and never cut by the road.
    const windows: THREE.Matrix4[] = [];
    for (const y of floors) for (const a of [-9.5, 0, 9.5]) {
      const p = new THREE.Vector3(t.x, y + 2.6, t.z).addScaledVector(out, HALF).addScaledVector(along, a);
      if (dials.some((d) => Math.hypot(d.wall.x - p.x, d.q.y - p.y - 3, d.wall.z - p.z) < 9)) continue;
      windows.push(at(p.x, p.y, p.z, [0, turn, 0]));
    }
    field.add('towerWindow', windows, { cast: true, key: `window${side}`, far: null, within: 90 });
  });
  for (const d of dials) field.add('dial', [at(d.wall.x, d.q.y - HUB, d.wall.z, [0, d.turn, 0], [1, 1, 1])], { cast: true, far: null, within: 95 });
  for (const sp of track.spoons) {
    const q = track.at(sp.s);
    const wall = wallBeside(track, t, sp.s)!;
    field.add('arm', [at(wall.x, q.y + LINE_HIGH + 0.3, wall.z, [0, Math.atan2(-(q.z - wall.z), q.x - wall.x), 0], [0.94, 1, 1])], { cast: true, far: null, within: 95 });
  }
  for (const name of ['towerTop', 'towerBrass']) for (const piece of assets.props[name]!) {
    const m = new THREE.Mesh(piece.geometry, named[piece.material]!);
    m.position.set(t.x, TOP, t.z);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
  }
}

/** A beam under the road and a strut below it, let into the wall. */
export function bracket(track: Track, tower: { x: number; z: number }, s: number, between: Between): boolean {
  const wall = wallBeside(track, tower, s);
  if (!wall) return false;
  const q = track.at(s);
  const under = q.y - THICKNESS - 0.02;
  const spot = (e: number, y: number): THREE.Vector3 => {
    const p = track.point(s, e);
    return new THREE.Vector3(p.x, y, p.z);
  };
  const foot = wall.clone().setY(under - 3.6);
  between(wall.clone().setY(under - 0.12), spot(q.width / 2 + 0.35, under - 0.02), 1.7);
  between(foot, spot(q.width * 0.28, under - 0.14), 1.5);
  return true;
}

export interface TowerArt { group: THREE.Group; update: (run: Run) => void }

/** The clock hands, drawn from the simulation's own clock. */
export function makeTower(track: Track, assets: Assets, ware: THREE.Material): TowerArt {
  const group = new THREE.Group();
  const hands = track.hands.map((h) => {
    const q = track.at(h.s);
    const pivot = new THREE.Group();
    pivot.position.set(q.x, q.y - HUB, q.z);
    pivot.rotation.order = 'YXZ';
    pivot.rotation.y = -q.heading;
    const m = new THREE.Mesh(assets.props.clockhand![0]!.geometry, ware);
    // A hair short, so it swings clear of the road.
    m.scale.x = (h.r - 0.06) / 4;
    m.castShadow = m.receiveShadow = true;
    pivot.add(m);
    group.add(pivot);
    return { h, m };
  });
  return {
    group,
    update(run) {
      for (const { h, m } of hands) {
        const { angle, soon, turning } = handAt(h, run.hazards.clock);
        m.rotation.z = -angle;
        // It shivers a little while it winds itself up.
        m.position.y = turning ? 0 : 0.012 * Math.sin(run.hazards.clock * 70) * smoothstep(0, 0.4, soon);
      }
    },
  };
}

/** What hangs on the tower at Christmas: garlands along the bands of stone, wreaths on the corners, trees on the gallery. */
export function trimTower(tower: { x: number; z: number }, track: Track, at: At, into: { garlands: THREE.Matrix4[]; wreaths: THREE.Matrix4[]; trees: THREE.Matrix4[]; strands: THREE.Matrix4[] }): void {
  const dials = track.hands.map((h) => ({ wall: wallBeside(track, tower, h.s)!, y: track.at(h.s).y }));
  SIDES.forEach((turn) => {
    const out = outward(turn);
    const along = new THREE.Vector3(Math.cos(turn), 0, -Math.sin(turn));
    for (const y of [0, 10, 20]) for (let k = 0; k < 5; k++) {
      const p = new THREE.Vector3(tower.x, y, tower.z).addScaledVector(out, HALF + 1).addScaledVector(along, (k - 2) * 6.2);
      if (dials.some((d) => Math.hypot(d.wall.x - p.x, d.y - y, d.wall.z - p.z) < 7.2)) continue;
      // The model starts at one end and looks along -z.
      const start = p.clone().addScaledVector(along, 3.1);
      into.garlands.push(at(start.x, y + 0.7, start.z, [0, turn + Math.PI, 0], [1, 1.2, 1.1]));
    }
    const diagonal = turn + Math.PI / 4;
    const far = (2 * HALF - CUT) / Math.SQRT2 + 0.7;
    for (const y of [5.5, 15.5, 25.5]) into.wreaths.push(at(tower.x + Math.sin(diagonal) * far, y, tower.z + Math.cos(diagonal) * far, [0, diagonal - Math.PI / 2, 0], 1.15));
    for (const a of [-13, 13]) {
      const p = new THREE.Vector3(tower.x, TOP + 4.5, tower.z).addScaledVector(out, 23.6).addScaledVector(along, a);
      into.trees.push(at(p.x, p.y, p.z, [0, a, 0], 0.8));
    }
  });
}
