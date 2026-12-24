/** Grey-box track and surroundings. */
import * as THREE from 'three/webgpu';
import { makeRng } from '../sim/math.ts';
import { DS } from '../sim/track.ts';
import type { Track } from '../sim/track.ts';
import { tuning } from '../sim/tuning.ts';
import type { SurfaceName } from '../sim/tuning.ts';

const SLAB = 0.35;
/** Greys only. Slightly different so surfaces can be told apart. */
const SURFACE_GREY: Record<SurfaceName, { color: number; roughness: number }> = {
  waffle: { color: 0x9b958b, roughness: 0.9 },
  wafer: { color: 0xc2bdb4, roughness: 0.85 },
  china: { color: 0xe4e7ea, roughness: 0.15 },
  butter: { color: 0xd8d2b0, roughness: 0.25 },
  honey: { color: 0x8f7a52, roughness: 0.3 },
};

export interface World {
  group: THREE.Group;
  lanterns: { s: number; position: THREE.Vector3; light: (on: number) => void; fade: (opacity: number) => void }[];
  update?: (dt: number, x: number, y: number, z: number, lantern: number) => void;
}

/** A ribbon following the centre line from sample i to j, between two side offsets. */
function ribbon(track: Track, i: number, j: number, side: (width: number) => [number, number], top: number, thickness: number): THREE.BufferGeometry {
  const positions: number[] = [];
  const index: number[] = [];
  const step = 2;
  const rows: number[] = [];
  for (let k = i; k < j; k += step) rows.push(k);
  rows.push(j);
  for (const k of rows) {
    const q = track.at(k * DS);
    const [l, r] = side(q.width);
    for (const [e, y] of [[l, top], [r, top], [r, top - thickness], [l, top - thickness]] as const) {
      positions.push(q.x - Math.sin(q.heading) * e, q.y + y, q.z + Math.cos(q.heading) * e);
    }
  }
  for (let k = 0; k + 1 < rows.length; k++) {
    for (let c = 0; c < 4; c++) {
      const a = k * 4 + c;
      const b = k * 4 + ((c + 1) % 4);
      index.push(a, b, a + 4, b, b + 4, a + 4);
    }
  }
  const end = (rows.length - 1) * 4;
  index.push(0, 2, 1, 0, 3, 2, end, end + 1, end + 2, end, end + 2, end + 3);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(index);
  const flat = g.toNonIndexed();
  flat.computeVertexNormals();
  return flat;
}

export function buildWorld(track: Track): World {
  const group = new THREE.Group();
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material): THREE.Mesh => {
    const m = new THREE.Mesh(geometry, material);
    m.castShadow = true;
    m.receiveShadow = true;
    group.add(m);
    return m;
  };
  const materials = Object.fromEntries(
    Object.entries(SURFACE_GREY).map(([k, v]) => [k, new THREE.MeshStandardNodeMaterial(v)]),
  ) as Record<SurfaceName, THREE.MeshStandardNodeMaterial>;
  const ridge = new THREE.MeshStandardNodeMaterial({ color: 0xb9b2a6, roughness: 0.9 });

  const n = track.samples.length - 1;
  let from = 0;
  const pitch = tuning.track.wafflePitch;
  const crossings: number[] = [];
  for (let i = 1; i <= n; i++) {
    const a = track.samples[from]!;
    const b = track.samples[i]!;
    if (i < n && b.surface === a.surface && b.solid === a.solid) continue;
    if (a.solid) {
      const depth = tuning.surfaces[a.surface].pocketDepth;
      add(ribbon(track, from, i, (w) => [-w / 2, w / 2], -depth, SLAB - depth), materials[a.surface]);
      if (depth > 0) {
        // The ridges sit exactly where the simulation feels them.
        const half = tuning.track.waffleRidge / 2;
        for (let e = -5 * pitch; e <= 5 * pitch; e += pitch) {
          let start = -1;
          for (let k = from; k <= i; k++) {
            const fits = k < i && track.samples[k]!.width / 2 >= Math.abs(e) + half;
            if (fits && start < 0) start = k;
            if (!fits && start >= 0) {
              if (k - start > 2) add(ribbon(track, start, k, () => [e - half, e + half], 0, depth), ridge);
              start = -1;
            }
          }
        }
        for (let s = Math.ceil((from * DS) / pitch) * pitch; s < i * DS; s += pitch) crossings.push(s);
      }
    }
    from = i;
  }

  const depth = tuning.surfaces.waffle.pocketDepth;
  const bars = new THREE.InstancedMesh(new THREE.BoxGeometry(tuning.track.waffleRidge, depth, 1), ridge, crossings.length);
  const m = new THREE.Object3D();
  crossings.forEach((s, i) => {
    const q = track.at(s);
    m.position.set(q.x, q.y - depth / 2 - 0.001, q.z);
    m.rotation.set(0, -q.heading, Math.atan(q.grade), 'YZX');
    m.scale.set(1, 1, q.width);
    m.updateMatrix();
    bars.setMatrixAt(i, m.matrix);
  });
  bars.castShadow = bars.receiveShadow = true;
  bars.frustumCulled = false;
  group.add(bars);

  // Posts hold the track up, so nothing floats.
  const post = new THREE.MeshStandardNodeMaterial({ color: 0x7d8387, roughness: 1 });
  const stands: { x: number; y: number; z: number }[] = [];
  for (let s = 4; s < track.length - 2; s += 9) if (track.solidAt(s - 0.5) && track.solidAt(s + 0.5)) stands.push(track.point(s, 0));
  const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 30, 0.5), post, stands.length);
  stands.forEach((p, i) => {
    m.position.set(p.x, p.y - SLAB - 15, p.z);
    m.rotation.set(0, 0, 0);
    m.scale.setScalar(1);
    m.updateMatrix();
    posts.setMatrixAt(i, m.matrix);
  });
  posts.frustumCulled = false;
  group.add(posts);

  // Plain blocks standing in for rooftops, so speed and height can be read.
  const rng = makeRng(7);
  const spots: { x: number; z: number; w: number; d: number; top: number }[] = [];
  const box = new THREE.Box3().setFromPoints(track.samples.filter((_, i) => i % 20 === 0).map((q) => new THREE.Vector3(q.x, q.y, q.z)));
  for (let i = 0; i < 600 && spots.length < 90; i++) {
    const x = box.min.x - 45 + rng() * (box.max.x - box.min.x + 90);
    const z = box.min.z - 45 + rng() * (box.max.z - box.min.z + 90);
    const w = 5 + rng() * 8;
    const d = 5 + rng() * 8;
    const near = Math.min(...track.samples.filter((_, k) => k % 15 === 0).map((q) => Math.hypot(q.x - x, q.z - z)));
    if (near < 14 || spots.some((o) => Math.abs(o.x - x) < (o.w + w) / 2 + 1 && Math.abs(o.z - z) < (o.d + d) / 2 + 1)) continue;
    spots.push({ x, z, w, d, top: -4 + rng() * 6 });
  }
  const blocks = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshStandardNodeMaterial({ color: 0x8b9195, roughness: 1 }), spots.length);
  spots.forEach((b, i) => {
    m.position.set(b.x, b.top - 15, b.z);
    m.scale.set(b.w, 30, b.d);
    m.updateMatrix();
    blocks.setMatrixAt(i, m.matrix);
  });
  blocks.frustumCulled = false;
  group.add(blocks);

  const postShape = new THREE.CylinderGeometry(0.05, 0.07, 2.2, 10).translate(0, 1.1, 0);
  const lampShape = new THREE.BoxGeometry(0.34, 0.42, 0.34).translate(0, 2.35, 0);
  const lanterns: World['lanterns'] = track.lanterns.map((s) => {
    const q = track.at(s);
    const p = track.point(s, q.width / 2 - 0.12);
    const postMat = new THREE.MeshStandardNodeMaterial({ color: 0x4a5054, roughness: 0.8, transparent: true });
    const lamp = new THREE.MeshStandardNodeMaterial({ color: 0x6b6f72, roughness: 0.6, emissive: 0xffc873, emissiveIntensity: 0, transparent: true });
    for (const mesh of [add(postShape, postMat), add(lampShape, lamp)]) mesh.position.set(p.x, p.y, p.z);
    return {
      s, position: new THREE.Vector3(p.x, p.y + 1.4, p.z),
      light: (on) => (lamp.emissiveIntensity = on * 1.6),
      fade: (o) => (lamp.opacity = postMat.opacity = o),
    };
  });

  // Finish line: a simple arch.
  const f = track.at(track.finish);
  const arch = new THREE.Group();
  const archMat = new THREE.MeshStandardNodeMaterial({ color: 0x4a5054, roughness: 0.8 });
  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new THREE.BoxGeometry(0.2, 3.6, 0.2), archMat);
    leg.position.set(0, 1.8 - SLAB, side * (f.width / 2 + 0.1));
    arch.add(leg);
  }
  const beam = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.4, f.width + 0.4), archMat);
  beam.position.y = 3.4;
  arch.add(beam);
  arch.position.set(f.x, f.y, f.z);
  arch.rotation.y = -f.heading;
  arch.traverse((o) => (o.castShadow = true));
  group.add(arch);
  return { group, lanterns };
}
