/** What the renderer needs from the simulation, blended between two steps. */
import { lerp } from '../sim/math.ts';
import type { Rider } from '../sim/rider.ts';

export interface Pose {
  x: number; y: number; z: number;
  psi: number; grade: number; phi: number; w: number; tilt: number;
  wheelAngle: number; v: number; slip: number; vy: number; s: number;
  grounded: boolean; danger: number;
}

export function blendPose(a: Rider, b: Rider, t: number, grade: number, danger: number): Pose {
  return {
    x: lerp(a.x, b.x, t), y: lerp(a.y - a.sink, b.y - b.sink, t), z: lerp(a.z, b.z, t),
    psi: lerp(a.psi, b.psi, t), phi: lerp(a.phi, b.phi, t), w: lerp(a.w, b.w, t), tilt: lerp(a.tilt, b.tilt, t),
    wheelAngle: lerp(a.wheelAngle, b.wheelAngle, t), v: lerp(a.v, b.v, t), slip: lerp(a.slip, b.slip, t),
    vy: lerp(a.vy, b.vy, t), s: lerp(a.s, b.s, t), grounded: b.grounded, grade, danger,
  };
}
