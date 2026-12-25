/** Spring arm, low behind the mouse, looking into the bend ahead. */
import * as THREE from 'three/webgpu';
import { clamp, lerp, rad, wrapAngle } from '../sim/math.ts';
import type { Track } from '../sim/track.ts';
import { tuning } from '../sim/tuning.ts';
import type { Pose } from './view.ts';

/** An upright phone sees a narrow slice, so there the camera stands further back, sees wider and looks deeper into bends. */
export const upright = { back: 1.25, wider: 16, bendLook: 0.7 };

export class RideCamera {
  readonly camera = new THREE.PerspectiveCamera(52, 1, 0.1, 2600);
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  private yaw = 0;
  private height = 0;
  private roll = 0;
  private fov = 52;
  private bend = 0;

  /** Jump straight to the right place. Used on respawn, so there is no fade or glide. */
  cut(p: Pose, track: Track): void {
    this.yaw = track.at(p.s).heading;
    this.height = p.y;
    this.roll = 0;
    this.bend = 0;
    this.fov = tuning.camera.fov;
    this.update(p, track, 0);
  }

  update(p: Pose, track: Track, dt: number): void {
    const c = tuning.camera;
    const tall = this.camera.aspect < 1;
    const ease = (rate: number): number => 1 - Math.exp(-rate * dt);
    const here = track.at(p.s);
    const ahead = track.at(Math.min(track.length, p.s + c.lookAhead));
    const travel = p.psi + Math.atan2(p.slip, Math.max(p.v, 1));
    // Mostly follow the road, a little the biscuit, so a wobble never swings the view.
    const want = here.heading + wrapAngle(travel - here.heading) * 0.35;
    this.yaw += wrapAngle(want - this.yaw) * ease(c.turnResponse);
    this.bend += (wrapAngle(ahead.heading - this.yaw) * (tall ? upright.bendLook : c.bendLook) - this.bend) * ease(4);
    this.height += (p.y - this.height) * ease(p.grounded ? 9 : 3.5);
    const speed = clamp((p.v - tuning.speed.cruise) / (tuning.speed.top - tuning.speed.cruise), 0, 1);
    this.fov += ((this.reducedMotion ? c.fov : lerp(c.fov, c.fovAtTop, speed)) - this.fov) * ease(2.5);
    const maxRoll = rad(Math.min(4, c.maxRollDeg));
    const roll = this.reducedMotion ? 0 : clamp(p.phi * c.rollPerLean, -maxRoll, maxRoll);
    this.roll += (roll - this.roll) * ease(5);

    const back = tall ? upright.back : 1;
    const arm = c.distance * back;
    this.camera.position.set(p.x - Math.cos(this.yaw) * arm, this.height + c.height * back - here.grade * arm * 0.6, p.z - Math.sin(this.yaw) * arm);
    const look = this.yaw + this.bend;
    this.camera.up.set(0, 1, 0);
    this.camera.lookAt(p.x + Math.cos(look) * c.lookAhead * 0.5, this.height + c.lookHeight + ahead.grade * c.lookAhead * 0.5, p.z + Math.sin(look) * c.lookAhead * 0.5);
    this.camera.rotateZ(-this.roll);
    const fov = this.fov + (tall ? upright.wider : 0);
    if (Math.abs(this.camera.fov - fov) > 0.01) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
  }
}

/** Fades anything that comes between the camera and the mouse. */
export function fadeBlockers(camera: THREE.Vector3, target: THREE.Vector3, blockers: { position: THREE.Vector3; fade: (opacity: number) => void }[]): void {
  const line = new THREE.Line3(camera, target);
  const near = new THREE.Vector3();
  for (const b of blockers) {
    line.closestPointToPoint(b.position, true, near);
    const gap = Math.min(Math.hypot(near.x - b.position.x, near.z - b.position.z), camera.distanceTo(b.position) - 0.6);
    b.fade(clamp((gap - 0.25) / 0.6, 0.12, 1));
  }
}
