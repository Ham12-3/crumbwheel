/** Repeated scenery, split into blocks so the camera only pays for what is near. Far blocks use lighter models. */
import * as THREE from 'three/webgpu';
import type { Prop } from './assets.ts';

/** How far behind the rider a crowd still shows: past the camera, with room for shadows. */
const BEHIND = 26;

interface Block { ball: THREE.Sphere; reach: number[]; sets: THREE.Object3D[][]; shown: number }
const BALL = new THREE.Sphere();
const SPOT = new THREE.Sphere();
const NEAR = new THREE.Vector3();
/** How far a crowd shows round a tower. */
const AROUND = 90;
interface Crowd { list: { m: THREE.Matrix4; seed: number }[]; sets: THREE.InstancedMesh[]; within: number; last: THREE.Vector3 }
export interface ScatterOptions {
  cast?: boolean;
  material?: THREE.Material;
  /** Lighter model for the distance. `null` leaves the thing out once it is far away. */
  far?: string | null;
  /** Whether the lighter model still throws a shadow. */
  castFar?: boolean;
  /** Distance at which the lighter model takes over. */
  within?: number;
  layer?: number;
  /** Keep all of these in one block. */
  key?: string;
}

/** Materials read colour, uv and a seed from every model, so make sure each has them. */
export function complete(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const n = g.getAttribute('position').count;
  if (!g.getAttribute('color')) g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n * 3).fill(1), 3));
  if (!g.getAttribute('uv')) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (!g.getAttribute('seed')) g.setAttribute('seed', new THREE.Float32BufferAttribute(new Float32Array(n), 1));
  return g;
}

/** The same model with its own list of seeds. The big buffers are shared, not copied. */
export function seeded(g: THREE.BufferGeometry, seeds: Float32Array): THREE.BufferGeometry {
  const out = new THREE.BufferGeometry();
  out.index = g.index;
  for (const [name, a] of Object.entries(g.attributes)) if (name !== 'seed') out.setAttribute(name, a);
  out.setAttribute('seed', new THREE.InstancedBufferAttribute(seeds, 1));
  out.boundingSphere = g.boundingSphere;
  return out;
}

export class Scatter {
  readonly group = new THREE.Group();
  private readonly blocks = new Array<Block>();
  private readonly crowds = new Array<Crowd>();
  private readonly props: Record<string, Prop>;
  private readonly named: Record<string, THREE.Material>;
  private count = 0;
  /** Block size in units. */
  cell = 48;
  /** Set where the road winds round something big: says what that hides. Things are then left out by distance, not for being behind. */
  hides: ((eye: THREE.Vector3, ball: THREE.Sphere) => boolean) | null = null;

  constructor(props: Record<string, Prop>, named: Record<string, THREE.Material>) {
    this.props = props;
    this.named = named;
  }

  /** Adds a model made in code. */
  give(name: string, prop: Prop): void {
    this.props[name] = prop;
  }

  /** `options.far` items swap by block. `names` may give several models, picked per item. */
  add(name: string | string[], items: THREE.Matrix4[], options: ScatterOptions = {}): void {
    const names = Array.isArray(name) ? name : [name];
    const swaps = options.far !== undefined;
    const cells = new Map<string, { m: THREE.Matrix4; pick: number; seed: number }[]>();
    items.forEach((m, i) => {
      const [x, , z] = m.elements.slice(12, 15) as [number, number, number];
      // Things without a far version are only split up when there are plenty of them.
      const key = options.key ?? (swaps || items.length > 200 ? `${Math.floor(x / this.cell)},${z < 0 ? 0 : 1}` : 'all');
      if (!cells.has(key)) cells.set(key, []);
      cells.get(key)!.push({ m, pick: i % names.length, seed: this.count++ % 60000 });
    });
    for (const list of cells.values()) {
      const near = names.flatMap((n, k) => this.meshes(this.props[n]!, list.filter((q) => q.pick === k), options));
      const far = options.far ? this.meshes(this.props[options.far]!, list, { ...options, cast: options.castFar ?? false }) : [];
      this.group.add(...near, ...far);
      if (swaps) this.levels([near, far], [options.within ?? 45]);
    }
  }

  /** Shows the first set within `reach[0]` of the rider, the second within `reach[1]`, and so on. */
  levels(sets: (THREE.Object3D | THREE.Object3D[])[], reach: number[]): void {
    const ball = new THREE.Sphere().makeEmpty();
    const lists = sets.map((q) => (Array.isArray(q) ? q : [q]));
    for (const o of lists[0]!) {
      const m = o as THREE.InstancedMesh;
      if (!m.isInstancedMesh) m.geometry.computeBoundingSphere();
      ball.union(m.isInstancedMesh ? m.boundingSphere! : m.geometry.boundingSphere!);
    }
    this.blocks.push({ ball, reach, sets: lists, shown: -1 });
  }

  /**
   * For things strung along the whole level. Each one is near or far by itself, and whatever is well behind the rider is left out,
   * so a kind never costs more than two draws however many there are. `at` runs along x, as the road does.
   */
  crowd(name: string, far: string, items: THREE.Matrix4[], options: { cast?: boolean; within: number }): void {
    if (!items.length) return;
    const list = items.map((m) => ({ m, seed: this.count++ % 60000 }));
    const make = (n: string): THREE.InstancedMesh => {
      const made = this.meshes(this.props[n]!, list, { cast: options.cast ?? false });
      if (made.length !== 1) throw new Error(`a crowd model needs exactly one material, and ${n} has ${made.length}`);
      return made[0]!;
    };
    const sets: [THREE.InstancedMesh, THREE.InstancedMesh] = [make(name), make(far)];
    this.group.add(...sets);
    this.crowds.push({ list, sets, within: options.within, last: new THREE.Vector3(Infinity) });
  }

  private sort(c: Crowd, at: THREE.Vector3): void {
    if (c.last.distanceToSquared(at) < 4) return;
    c.last.copy(at);
    const n = [0, 0];
    for (const mesh of c.sets) mesh.boundingSphere!.makeEmpty();
    for (const { m, seed } of c.list) {
      const [x, y, z] = [m.elements[12]!, m.elements[13]!, m.elements[14]!];
      const away = Math.hypot(x - at.x, y - at.y, z - at.z);
      if (this.hides ? away > AROUND || this.hides(at, SPOT.set(NEAR.set(x, y, z), 2)) : x < at.x - BEHIND) continue;
      const k = away < c.within ? 0 : 1;
      c.sets[k]!.setMatrixAt(n[k]!, m);
      // So that a set with nothing on screen costs nothing.
      c.sets[k]!.boundingSphere!.union(BALL.copy(c.sets[k]!.geometry.boundingSphere!).applyMatrix4(m));
      (c.sets[k]!.geometry.getAttribute('seed').array as Float32Array)[n[k]!++] = seed;
    }
    c.sets.forEach((mesh, k) => {
      mesh.count = n[k]!;
      mesh.visible = n[k]! > 0;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.geometry.getAttribute('seed').needsUpdate = true;
    });
  }

  update(at: THREE.Vector3): void {
    for (const c of this.crowds) this.sort(c, at);
    for (const b of this.blocks) {
      const d = b.ball.distanceToPoint(at);
      // A little slack, so a block on the line does not flicker between two versions.
      let want = b.reach.findIndex((r, i) => d < r + (b.shown >= 0 && b.shown <= i ? 4 : 0));
      if (want < 0) want = b.reach.length;
      if (this.hides?.(at, b.ball)) want = b.sets.length;
      if (want === b.shown) continue;
      b.shown = want;
      b.sets.forEach((set, i) => set.forEach((o) => (o.visible = i === want)));
    }
  }

  private meshes(prop: Prop, list: { m: THREE.Matrix4; seed: number }[], options: ScatterOptions): THREE.InstancedMesh[] {
    if (!list.length) return [];
    const seeds = Float32Array.from(list, (q) => q.seed);
    return prop.map((piece) => {
      const material = options.material ?? this.named[piece.material];
      if (!material) throw new Error(`no material called ${piece.material}`);
      const mesh = new THREE.InstancedMesh(seeded(piece.geometry, seeds), material, list.length);
      list.forEach((q, i) => mesh.setMatrixAt(i, q.m));
      mesh.castShadow = options.cast ?? false;
      mesh.receiveShadow = true;
      if (options.layer) mesh.layers.set(options.layer);
      mesh.computeBoundingSphere();
      return mesh;
    });
  }
}
