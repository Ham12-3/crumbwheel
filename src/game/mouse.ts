/**
 * How the mouse moves. Local axes: x forward, y up, z right.
 * The mouse and the biscuit are posed separately, because they are separate bodies.
 */
import * as THREE from 'three/webgpu';
import { FOOT_SWEEP, footAt } from '../sim/gait.ts';
import { clamp, lerp, smoothstep } from '../sim/math.ts';
import { tuning } from '../sim/tuning.ts';
import { MouseBody, REST, TAIL_POINTS, limb } from './art/body.ts';
import type { MouseArt } from './art/body.ts';
import type { Pose } from './view.ts';

const tmp = new THREE.Vector3();
/** Knee or elbow position for a two-part limb bending towards `bend`. */
function joint(a: THREE.Vector3, b: THREE.Vector3, upper: number, lower: number, bend: THREE.Vector3, out: THREE.Vector3): THREE.Vector3 {
  const dir = tmp.subVectors(b, a);
  const d = clamp(dir.length(), 0.01, upper + lower - 0.001);
  dir.normalize();
  const along = (upper * upper - lower * lower + d * d) / (2 * d);
  const off = Math.sqrt(Math.max(0, upper * upper - along * along));
  const side = bend.clone().addScaledVector(dir, -bend.dot(dir)).normalize();
  return out.copy(a).addScaledVector(dir, along).addScaledVector(side, off);
}

/** A value that chases its target with some bounce. */
class Spring {
  x = 0;
  private v = 0;
  private readonly k: number;
  private readonly c: number;
  constructor(k: number, c: number) {
    this.k = k;
    this.c = c;
  }
  to(target: number, dt: number): number {
    for (let left = dt; left > 0; left -= 1 / 240) {
      const h = Math.min(left, 1 / 240);
      this.v += (this.k * (target - this.x) - this.c * this.v) * h;
      this.x += this.v * h;
    }
    return this.x;
  }
  kick(v: number): void {
    this.v += v;
  }
  reset(x = 0): void {
    this.x = x;
    this.v = 0;
  }
}

/** Everything the fall needs to start exactly where the ride stopped, in world space. */
export interface Snapshot { pose: Record<string, THREE.Matrix4>; tail: THREE.Vector3[] }

const HIP = 0.245;
const FOOT_OUT = 0.06;

export class MouseRig {
  readonly root = new THREE.Group();
  readonly biscuit: THREE.Group;
  readonly mouse: MouseBody;
  private readonly art: MouseArt;
  private readonly wheelFrame = new THREE.Group();
  private readonly body = new THREE.Object3D();
  private readonly tailBend = Array.from({ length: TAIL_POINTS - 1 }, (_, i) => new Spring(150 - i * 10, 11));
  private readonly headLean = new Spring(120, 12);
  private readonly spine = new Spring(170, 15);
  private readonly pitch = new Spring(90, 13);
  private readonly squash = new Spring(260, 17);
  private readonly alarm = new Spring(140, 22);
  private readonly earBack = new Spring(210, 11);
  private windmill = 0;
  private clock = 0;
  private lastV = 0;
  private nextBlink = 1.6;
  /** Where each foot was drawn, in biscuit coordinates. Used by the foot-slide check. */
  readonly footWorld = [new THREE.Vector3(), new THREE.Vector3()];

  constructor(art: MouseArt) {
    this.art = art;
    this.root.rotation.order = 'YZX';
    this.biscuit = art.biscuit.clone();
    this.mouse = new MouseBody(art);
    this.wheelFrame.add(this.biscuit);
    this.root.add(this.wheelFrame, this.mouse.root);
  }

  reset(v: number): void {
    for (const s of [this.headLean, this.spine, this.pitch, this.squash, this.alarm, this.earBack, ...this.tailBend]) s.reset();
    this.lastV = v;
  }
  hop(): void {
    this.squash.kick(1.5);
  }
  land(impact: number): void {
    this.squash.kick(-0.55 * Math.min(impact, 6));
    this.earBack.kick(impact * 0.9);
  }
  snapshot(): Snapshot {
    this.root.updateMatrixWorld(true);
    const w = this.root.matrixWorld;
    return {
      pose: Object.fromEntries(Object.entries(this.mouse.pose).map(([k, m]) => [k, m.clone().premultiply(w)])),
      tail: this.mouse.tail.map((t) => t.clone().applyMatrix4(w)),
    };
  }

  update(p: Pose, dt: number): void {
    const r = tuning.wheel.radius;
    const pose = this.mouse.pose;
    this.clock += dt;
    this.root.position.set(p.x, p.y, p.z);
    this.root.rotation.set(0, -p.psi, Math.atan(p.grade) * (p.grounded ? 1 : 0.4));

    // The biscuit pivots on its lower edge, so tipping it lifts its centre slightly.
    this.wheelFrame.rotation.x = p.tilt;
    this.wheelFrame.position.y = (Math.abs(Math.sin(p.tilt)) * tuning.wheel.width) / 2;
    this.biscuit.position.y = r;
    this.biscuit.rotation.z = -p.wheelAngle;
    this.wheelFrame.updateMatrix();

    const alarm = clamp(this.alarm.to(p.danger, dt), 0, 1);
    const squash = clamp(this.squash.to(0, dt), -0.12, 0.12);
    const accel = dt > 0 ? (p.v - this.lastV) / dt : 0;
    this.lastV = p.v;
    // The body leans into speeding up and back when braking.
    const pitch = this.pitch.to(clamp(-accel * 0.045 - p.v * 0.012, -0.3, 0.35), dt);

    const bob = p.grounded ? Math.abs(Math.sin((p.wheelAngle / (2 * FOOT_SWEEP)) * 0.56 * Math.PI * 2)) * 0.018 * smoothstep(0, 1, p.v) : 0;
    const calm = 1 - smoothstep(0, 2, p.v);
    const breathe = Math.sin(this.clock * 9) * (0.004 + 0.007 * calm);
    const body = this.body;
    body.position.set(-0.02, 2 * r + HIP + bob + squash * 0.5 - alarm * 0.035, 0).applyMatrix4(this.wheelFrame.matrix);
    body.rotation.set(p.phi, 0, pitch);
    body.scale.set(1 - squash * 0.5, 1 + squash, 1 - squash * 0.5);
    body.updateMatrix();
    pose.pelvis!.copy(body.matrix);

    // The spine follows the hips late, and the head later still while trying to stay level.
    const chase = this.spine.to(p.phi, dt);
    const late = this.headLean.to(p.phi, dt);
    const shift = (m: THREE.Matrix4, joint: THREE.Vector3, turn: THREE.Euler, scale = 1): THREE.Matrix4 =>
      m.multiply(new THREE.Matrix4().makeTranslation(joint)).multiply(new THREE.Matrix4().makeRotationFromEuler(turn)).multiply(new THREE.Matrix4().makeScale(scale, scale, scale)).multiply(new THREE.Matrix4().makeTranslation(-joint.x, -joint.y, -joint.z));
    shift(pose.chest!.copy(body.matrix), REST.chest, new THREE.Euler((chase - p.phi) * 0.75 - p.phi * 0.08, clamp(-p.phi * 0.25, -0.2, 0.2), -0.05 + alarm * 0.1), 1 + breathe);
    const glance = Math.sin(this.clock * 0.7) * 0.12 * calm;
    shift(pose.head!.copy(pose.chest!), REST.head, new THREE.Euler(-p.phi * 0.2 - late * 0.45, clamp(-p.phi * 0.7, -0.5, 0.5) + glance, -pitch * 0.6 + alarm * 0.12 + Math.sin(this.clock * 21) * 0.006 * calm));
    const flick = Math.max(0, Math.sin(this.clock * 1.3) - 0.985) * 14;
    const blown = this.earBack.to(p.v * 0.035 + (p.grounded ? 0 : 0.16) - pitch * 0.4, dt);
    this.mouse.ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      ear.rotation.set(side * lerp(0.42, 1.0, alarm) + (i ? flick : 0) * 0.3, side * -0.1, lerp(0.02, 1.1, alarm) + blown);
    });

    // Feet: planted on the biscuit's surface in the biscuit's own frame.
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const tag = i ? 'R' : 'L';
      const joints = REST.limb[i]!;
      const f = footAt(p.wheelAngle, i as 0 | 1);
      const angle = p.grounded ? f.angle : f.angle * 0.5 + side * 0.12;
      const R = r + f.lift + 0.002;
      const curl = f.planted ? 0 : 0.4 * Math.sin((f.lift / 0.16) * Math.PI);
      const sole = new THREE.Matrix4().makeTranslation(Math.sin(angle) * R, r + Math.cos(angle) * R, side * FOOT_OUT)
        .multiply(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, -side * 0.12, -angle - curl)));
      sole.premultiply(this.wheelFrame.matrix);
      pose[`foot${tag}`]!.copy(sole);
      this.footWorld[i]!.setFromMatrixPosition(sole);
      const hip = joints.hip.clone().applyMatrix4(pose.pelvis!);
      const ankle = new THREE.Vector3(-0.085, 0.024, 0).applyMatrix4(sole);
      const upper = joints.hip.distanceTo(joints.knee);
      const lower = joints.knee.distanceTo(joints.ankle);
      const bend = new THREE.Vector3(1, 0.1, side * 0.35);
      const knee = joint(hip, ankle, upper, lower, bend, new THREE.Vector3());
      const pole0 = joints.knee.clone().sub(joints.hip).add(joints.knee).sub(joints.ankle);
      const pole = knee.clone().sub(hip).add(knee).sub(ankle);
      limb(pose[`thigh${tag}`]!, joints.hip, joints.knee, pole0, hip, knee, pole);
      limb(pose[`shin${tag}`]!, joints.knee, joints.ankle, pole0, knee, ankle, pole);
    }

    // Arms: hanging in front when calm, out wide when unsteady, windmilling when about to go.
    const wild = smoothstep(0.6, 0.95, alarm);
    this.windmill += dt * lerp(4, 19, wild);
    const out = clamp(Math.max(alarm * 1.5, Math.abs(p.phi) * 1.1, p.grounded ? 0 : 0.7), 0, 1);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const tag = i ? 'R' : 'L';
      const joints = REST.limb[i]!;
      const spin = this.windmill * side;
      const calmPaw = new THREE.Vector3(0.27, 0.27 + Math.sin(this.clock * 3 + i) * 0.008, side * 0.115);
      // The arm on the falling side drops, the other rises.
      const wide = new THREE.Vector3(0.08, 0.5 - side * p.phi * 0.35, side * 0.42);
      wide.x += Math.cos(spin) * 0.2 * wild;
      wide.y += Math.sin(spin) * 0.24 * wild;
      const upper = joints.shoulder.distanceTo(joints.elbow);
      const lower = joints.elbow.distanceTo(joints.wrist);
      const reach = calmPaw.lerp(wide, out).sub(joints.shoulder).clampLength(0, upper + lower - 0.006).add(joints.shoulder);
      const a = joints.shoulder.clone().applyMatrix4(pose.chest!);
      const b = reach.applyMatrix4(pose.chest!);
      const elbow = joint(a, b, upper, lower, new THREE.Vector3(-0.2, -1, side * 0.6), new THREE.Vector3());
      const pole0 = joints.elbow.clone().sub(joints.shoulder).add(joints.elbow).sub(joints.wrist);
      const pole = elbow.clone().sub(a).add(elbow).sub(b);
      limb(pose[`upperArm${tag}`]!, joints.shoulder, joints.elbow, pole0, a, elbow, pole);
      limb(pose[`foreArm${tag}`]!, joints.elbow, joints.wrist, pole0, elbow, b, pole);
      // Paws droop from the wrist at rest and spread when the arms go out.
      const along = b.clone().sub(elbow).normalize();
      along.y -= lerp(0.75, 0.05, out);
      along.normalize();
      const back = new THREE.Vector3(0.25, 1, side * lerp(0.35, -0.1, out));
      const across = new THREE.Vector3().crossVectors(along, back).normalize();
      pose[`hand${tag}`]!.makeBasis(along, new THREE.Vector3().crossVectors(across, along), across).setPosition(b);
    }

    // The tail swings to the opposite side as a counterweight.
    const swing = clamp(-p.phi * 1.9 - p.w * 0.12, -1.3, 1.3) + Math.sin(this.clock * 13) * 0.22 * alarm;
    const at = REST.tail.clone().add(new THREE.Vector3(0.03, 0.01, 0)).applyMatrix4(pose.pelvis!);
    let yaw = 0;
    let lift = -0.62;
    this.mouse.tail[0]!.copy(at);
    for (let i = 0; i < TAIL_POINTS - 1; i++) {
      yaw += this.tailBend[i]!.to(swing * 0.2 + Math.sin(this.clock * 2.4 - i * 0.6) * 0.035, dt);
      lift += 0.16 - i * 0.004 + (p.grounded ? 0 : 0.05);
      at.add(new THREE.Vector3(-Math.cos(yaw) * Math.cos(lift), Math.sin(lift), Math.sin(yaw) * Math.cos(lift)).multiplyScalar(0.112));
      this.mouse.tail[i + 1]!.copy(at);
    }

    this.nextBlink -= dt;
    if (this.nextBlink < -0.13) this.nextBlink = 1.4 + ((this.clock * 7.3) % 1) * 3.4;
    this.mouse.blink = this.nextBlink < 0 && alarm < 0.5 ? Math.sin((-this.nextBlink / 0.13) * Math.PI) : 0;
    this.art.sway.value.set(-p.v * 0.05, squash * 3 + p.vy * -0.06, -p.w * 0.06);
    this.mouse.apply();
  }
}
