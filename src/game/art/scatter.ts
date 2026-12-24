/** Repeated scenery, split into blocks so the camera only pays for what is near. Far blocks use lighter models. */
import * as THREE from 'three/webgpu';
import type { Prop } from './assets.ts';

/** Block size in units. */
const CELL = 48;

interface Block { ball: THREE.Sphere; reach: number[]; sets: THREE.Object3D[][]; shown: number }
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
  private readonly props: Record<string, Prop>;
  private readonly named: Record<string, THREE.Material>;
  private count = 0;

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
      const key = options.key ?? (swaps || items.length > 200 ? `${Math.floor(x / CELL)},${z < 0 ? 0 : 1}` : 'all');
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

  update(at: THREE.Vector3): void {
    for (const b of this.blocks) {
      const d = b.ball.distanceToPoint(at);
      // A little slack, so a block on the line does not flicker between two versions.
      let want = b.reach.findIndex((r, i) => d < r + (b.shown >= 0 && b.shown <= i ? 4 : 0));
      if (want < 0) want = b.reach.length;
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
