/** The ghost of your best ride: a pale, see-through mouse on a biscuit, in one draw. */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { smoothstep } from '../../sim/math.ts';
import type { Track } from '../../sim/track.ts';
import { tuning } from '../../sim/tuning.ts';
import { ghostAt } from '../records.ts';
import { NO_AO_LAYER } from './post.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const { float, max, dot, normalView, positionViewDirection, pow, uniform, vec3 } = T;

export interface GhostArt { group: THREE.Group; update: (marks: readonly number[] | null, time: number, s: number) => void }

export function makeGhost(track: Track): GhostArt {
  const r = tuning.wheel.radius;
  const ball = (x: number, y: number, z: number, a: number, b: number, c: number): THREE.BufferGeometry => new THREE.SphereGeometry(1, 20, 14).scale(a, b, c).translate(x, y, z);
  const top = r * 2;
  const geometry = mergeGeometries([
    new THREE.CylinderGeometry(r, r, tuning.wheel.width, 36).rotateX(Math.PI / 2).translate(0, r, 0),
    ball(-0.02, top + 0.4, 0, 0.23, 0.38, 0.24),
    ball(0.1, top + 0.86, 0, 0.22, 0.17, 0.165),
    ...[-1, 1].flatMap((side) => [ball(-0.01, top + 1.02, side * 0.16, 0.035, 0.12, 0.11), ball(0.04, top + 0.06, side * 0.1, 0.12, 0.07, 0.055)]),
  ])!;
  const near = uniform(0);
  const material = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false });
  // Brighter round the edge than in the middle, so it reads as a shape and never hides the road.
  const rim: Node = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 1.6);
  material.colorNode = vec3(0.1, 0.32, 0.72);
  material.opacityNode = rim.mul(0.55).add(0.34).mul(near);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.layers.set(NO_AO_LAYER);
  const group = new THREE.Group();
  group.rotation.order = 'YZX';
  group.add(mesh);
  group.visible = false;
  return {
    group,
    update(marks, time, s) {
      const g = marks ? ghostAt(marks, time) : null;
      // Out of the way when it would sit on top of you.
      const shown = g ? smoothstep(1.2, 3.5, Math.abs(g.s - s)) : 0;
      group.visible = shown > 0.02;
      if (!g || !group.visible) return;
      near.value = shown;
      const p = track.point(g.s, g.e);
      const q = track.at(g.s);
      group.position.set(p.x, p.y + g.up, p.z);
      group.rotation.set(g.phi * 0.7, -q.heading, Math.atan(q.grade));
    },
  };
}
