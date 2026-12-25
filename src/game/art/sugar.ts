/** The fifty sugar crystals. Each stands in a pocket corner of the waffle and hops up as it is taken. */
import * as THREE from 'three/webgpu';
import { makeRng } from '../../sim/math.ts';
import type { Run } from '../../sim/run.ts';
import type { Track } from '../../sim/track.ts';
import type { Assets } from './assets.ts';
import type { Materials } from './materials.ts';
import { seeded } from './scatter.ts';

const SIZE = 1.3;
const POP = 0.36;

export interface Sugar { group: THREE.Group; update: (run: Run, dt: number) => void }

export function makeSugar(track: Track, assets: Assets, mats: Materials): Sugar {
  const group = new THREE.Group();
  const rng = makeRng(50);
  const count = track.crystals.length;
  const turns = track.crystals.map(() => rng() * Math.PI * 2);
  /** Seconds since each was taken. Below zero: still there. */
  const since = track.crystals.map(() => -1);
  /** Which plank each one stands on, and how long that plank has been broken. */
  const under = track.crystals.map((c) => track.planks.findIndex((p) => c.s >= p.from && c.s < p.to));
  const dropped = track.crystals.map(() => 0);
  const seeds = Float32Array.from(turns, (_, i) => i * 7 + 1);
  const o = new THREE.Object3D();
  const meshes = count ? assets.props.crystal!.map((piece) => {
    const m = new THREE.InstancedMesh(seeded(piece.geometry, seeds), mats.named[piece.material]!, count);
    m.castShadow = m.receiveShadow = true;
    group.add(m);
    return m;
  }) : [];
  const place = (i: number): void => {
    const c = track.crystals[i]!;
    const t = Math.max(0, since[i]!) / POP;
    const up = t ? 1.1 * t * (2 - t) : 0;
    const d = dropped[i]!;
    o.position.set(c.x, c.y + up - 4.9 * d * d, c.z);
    o.rotation.set(d * 3, turns[i]! + t * 5, d * 2);
    o.scale.setScalar(t >= 1 || d >= 2.2 ? 0 : SIZE * (1 + 0.35 * Math.sin(Math.min(1, t * 2.2) * Math.PI)) * (1 - t * t));
    o.updateMatrix();
    for (const m of meshes) {
      m.setMatrixAt(i, o.matrix);
      m.instanceMatrix.needsUpdate = true;
    }
  };
  track.crystals.forEach((_, i) => place(i));
  for (const m of meshes) m.computeBoundingSphere();
  return {
    group,
    update(run, dt) {
      const taken = run.crystals;
      for (let i = 0; i < count; i++) {
        const was = since[i]!;
        if (!taken.has(i)) since[i] = -1;
        else if (was < POP) since[i] = Math.max(0, was) + dt;
        const p = under[i]!;
        const fell = p < 0 ? 0 : Math.min(2.2, Math.max(0, run.hazards.wear(p) - 1) * track.planks[p]!.fuse);
        if (since[i] === was && fell === dropped[i]) continue;
        dropped[i] = fell;
        place(i);
      }
    },
  };
}
