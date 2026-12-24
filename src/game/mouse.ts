/**
 * Grey-box mouse and biscuit. Local axes: x forward, y up, z right.
 * The mouse and the biscuit are posed separately, because they are separate bodies.
 */
import * as THREE from 'three/webgpu';
import { FOOT_SWEEP, footAt } from '../sim/gait.ts';
import { clamp, lerp, smoothstep } from '../sim/math.ts';
import { tuning } from '../sim/tuning.ts';
import type { Pose } from './view.ts';

const grey = (color: number, roughness = 0.9): THREE.MeshStandardNodeMaterial => new THREE.MeshStandardNodeMaterial({ color, roughness });
export const MOUSE_GREY = grey(0xa79c92);
export const SKIN_GREY = grey(0xcdb8b2);
const DARK = grey(0x24272a, 0.4);
const BISCUIT = grey(0x3a3633);
const CREAM = grey(0xe6e1d8);

const ball = new THREE.SphereGeometry(1, 20, 14);
const rod = new THREE.CapsuleGeometry(1, 1, 4, 10);

function part(geometry: THREE.BufferGeometry, material: THREE.Material, scale: [number, number, number], at: [number, number, number] = [0, 0, 0]): THREE.Mesh {
  const m = new THREE.Mesh(geometry, material);
  m.scale.set(...scale);
  m.position.set(...at);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

export function makeBiscuit(): THREE.Group {
  const g = new THREE.Group();
  const { radius: r, width: w } = tuning.wheel;
  const disc = (radius: number, depth: number, z: number, mat: THREE.Material): void => {
    const m = part(new THREE.CylinderGeometry(radius, radius, depth, 48), mat, [1, 1, 1], [0, 0, z]);
    m.rotation.x = Math.PI / 2;
    g.add(m);
  };
  disc(r, w * 0.34, -w * 0.33, BISCUIT);
  disc(r, w * 0.34, w * 0.33, BISCUIT);
  disc(r * 0.95, w * 0.34, 0, CREAM);
  // Plain studs so rolling is easy to see.
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2;
    for (const z of [-1, 1]) g.add(part(ball, i === 0 ? CREAM : MOUSE_GREY, [0.055, 0.055, 0.02], [Math.cos(a) * r * 0.66, Math.sin(a) * r * 0.66, z * w * 0.5]));
  }
  return g;
}

/** Torso, head and ears, shared by the riding mouse and the falling one. */
export function makeTorso(): THREE.Group {
  const g = new THREE.Group();
  g.add(part(ball, MOUSE_GREY, [0.2, 0.3, 0.215], [-0.03, 0.24, 0]), part(ball, MOUSE_GREY, [0.155, 0.25, 0.165], [0.03, 0.46, 0]));
  return g;
}
export interface Head { group: THREE.Group; ears: THREE.Object3D[] }
export function makeHead(): Head {
  const group = new THREE.Group();
  group.add(part(ball, MOUSE_GREY, [0.19, 0.15, 0.15], [0.05, 0.06, 0]), part(ball, MOUSE_GREY, [0.12, 0.085, 0.085], [0.2, 0.03, 0]), part(ball, SKIN_GREY, [0.028, 0.026, 0.03], [0.32, 0.035, 0]));
  const ears = [-1, 1].map((side) => {
    const pivot = new THREE.Group();
    pivot.position.set(-0.03, 0.17, side * 0.1);
    pivot.add(part(ball, SKIN_GREY, [0.035, 0.12, 0.1], [0, 0.09, side * 0.03]));
    group.add(pivot, part(ball, DARK, [0.03, 0.032, 0.022], [0.15, 0.09, side * 0.105]));
    return pivot;
  });
  return { group, ears };
}

const UP = new THREE.Vector3(0, 1, 0);
const tmp = new THREE.Vector3();
/** Stretch a rod mesh between two points. */
function span(mesh: THREE.Mesh, a: THREE.Vector3, b: THREE.Vector3, radius: number): void {
  tmp.subVectors(b, a);
  const length = Math.max(1e-4, tmp.length());
  mesh.position.addVectors(a, b).multiplyScalar(0.5);
  mesh.quaternion.setFromUnitVectors(UP, tmp.divideScalar(length));
  mesh.scale.set(radius, length / 3 + radius * 0.6, radius);
}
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

const TAIL = 8;

export class MouseRig {
  readonly root = new THREE.Group();
  readonly biscuit = makeBiscuit();
  private readonly wheelFrame = new THREE.Group();
  private readonly body = new THREE.Group();
  private readonly torso = makeTorso();
  private readonly head = makeHead();
  private readonly legs: { thigh: THREE.Mesh; shin: THREE.Mesh; foot: THREE.Mesh }[] = [];
  private readonly arms: { upper: THREE.Mesh; lower: THREE.Mesh; paw: THREE.Mesh }[] = [];
  private readonly tail: THREE.Mesh[] = [];
  private readonly tailBend = Array.from({ length: TAIL }, (_, i) => new Spring(150 - i * 11, 11));
  private readonly headLean = new Spring(120, 12);
  private readonly pitch = new Spring(90, 13);
  private readonly squash = new Spring(260, 17);
  private readonly alarm = new Spring(140, 22);
  private windmill = 0;
  private clock = 0;
  private lastV = 0;
  /** Where each foot was drawn, in biscuit coordinates. Used by the foot-slide check. */
  readonly footWorld = [new THREE.Vector3(), new THREE.Vector3()];

  constructor() {
    this.root.rotation.order = 'YZX';
    this.wheelFrame.add(this.biscuit);
    this.body.add(this.torso, this.head.group);
    this.root.add(this.wheelFrame, this.body);
    const limb = (mat: THREE.Material): THREE.Mesh => {
      const m = part(rod, mat, [0.04, 0.1, 0.04]);
      this.root.add(m);
      return m;
    };
    for (let i = 0; i < 2; i++) {
      const foot = part(ball, SKIN_GREY, [0.12, 0.028, 0.045]);
      const paw = part(ball, SKIN_GREY, [0.042, 0.042, 0.042]);
      this.root.add(foot, paw);
      this.legs.push({ thigh: limb(MOUSE_GREY), shin: limb(SKIN_GREY), foot });
      this.arms.push({ upper: limb(MOUSE_GREY), lower: limb(SKIN_GREY), paw });
    }
    for (let i = 0; i < TAIL; i++) this.tail.push(limb(SKIN_GREY));
  }

  reset(v: number): void {
    for (const s of [this.headLean, this.pitch, this.squash, this.alarm, ...this.tailBend]) s.reset();
    this.lastV = v;
  }
  hop(): void {
    this.squash.kick(1.5);
  }
  land(impact: number): void {
    this.squash.kick(-0.55 * Math.min(impact, 6));
  }

  update(p: Pose, dt: number): void {
    const r = tuning.wheel.radius;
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
    const breathe = Math.sin(this.clock * 9) * 0.008 * (1 - smoothstep(0, 2, p.v));
    const hip = new THREE.Vector3(-0.02, 2 * r + 0.27 + bob + squash * 0.5 - alarm * 0.04, 0).applyMatrix4(this.wheelFrame.matrix);
    this.body.position.copy(hip);
    this.body.rotation.set(p.phi, 0, pitch);
    this.body.scale.set(1 - squash * 0.5, 1 + squash + breathe, 1 - squash * 0.5);
    this.torso.position.y = -0.12;
    this.body.updateMatrix();

    // The head reacts late and tries to stay level.
    const late = this.headLean.to(p.phi, dt);
    this.head.group.position.set(0.08, 0.5, 0);
    this.head.group.rotation.set(-p.phi * 0.25 - late * 0.45, clamp(-p.phi * 0.7, -0.5, 0.5), -pitch * 0.6 + alarm * 0.12);
    this.head.ears.forEach((ear, i) => {
      const side = i ? 1 : -1;
      ear.rotation.set(side * lerp(0.18, 0.9, alarm), 0, lerp(0.05, 1.15, alarm) + p.v * 0.02);
    });

    // Feet: planted on the biscuit's surface in the biscuit's own frame.
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const f = footAt(p.wheelAngle, i as 0 | 1);
      const leg = this.legs[i]!;
      const angle = p.grounded ? f.angle : f.angle * 0.5 + side * 0.12;
      const R = r + f.lift + 0.02;
      const foot = new THREE.Vector3(Math.sin(angle) * R, r + Math.cos(angle) * R, side * 0.075).applyMatrix4(this.wheelFrame.matrix);
      this.footWorld[i]!.copy(foot);
      const hipJoint = new THREE.Vector3(-0.02, -0.05, side * 0.11).applyMatrix4(this.body.matrix);
      const ankle = foot.clone().add(new THREE.Vector3(-0.05, 0.035, 0));
      const knee = joint(hipJoint, ankle, 0.17, 0.17, new THREE.Vector3(1, 0.1, side * 0.35), new THREE.Vector3());
      span(leg.thigh, hipJoint, knee, 0.062);
      span(leg.shin, knee, ankle, 0.028);
      leg.foot.position.copy(foot).add(new THREE.Vector3(0.03, 0, 0));
      leg.foot.rotation.set(p.tilt, 0, -angle - (f.planted ? 0 : 0.35 * Math.sin((f.lift / 0.16) * Math.PI)));
    }

    // Arms: hanging in front when calm, out wide when unsteady, windmilling when about to go.
    const wild = smoothstep(0.6, 0.95, alarm);
    this.windmill += dt * lerp(4, 19, wild);
    const out = clamp(Math.max(alarm * 1.5, Math.abs(p.phi) * 1.1, p.grounded ? 0 : 0.7), 0, 1);
    for (let i = 0; i < 2; i++) {
      const side = i ? 1 : -1;
      const arm = this.arms[i]!;
      const shoulder = new THREE.Vector3(0.09, 0.4, side * 0.13);
      const spin = this.windmill * side;
      const rest = new THREE.Vector3(0.24, 0.2 + Math.sin(this.clock * 3 + i) * 0.008, side * 0.07);
      // The arm on the falling side drops, the other rises.
      const wide = new THREE.Vector3(0.06, 0.46 - side * p.phi * 0.35, side * 0.42);
      wide.x += Math.cos(spin) * 0.2 * wild;
      wide.y += Math.sin(spin) * 0.24 * wild;
      const paw = rest.lerp(wide, out);
      const reach = paw.clone().sub(shoulder).clampLength(0, 0.315).add(shoulder);
      const a = shoulder.applyMatrix4(this.body.matrix);
      const b = reach.applyMatrix4(this.body.matrix);
      const elbow = joint(a, b, 0.16, 0.16, new THREE.Vector3(-0.2, -1, side * 0.6), new THREE.Vector3());
      span(arm.upper, a, elbow, 0.042);
      span(arm.lower, elbow, b, 0.024);
      arm.paw.position.copy(b);
    }

    // The tail swings to the opposite side as a counterweight.
    const swing = clamp(-p.phi * 1.9 - p.w * 0.12, -1.3, 1.3) + Math.sin(this.clock * 13) * 0.22 * alarm;
    const at = new THREE.Vector3(-0.17, -0.02, 0).applyMatrix4(this.body.matrix);
    let yaw = 0;
    let lift = -0.75;
    for (let i = 0; i < TAIL; i++) {
      yaw += this.tailBend[i]!.to(swing * 0.24 + Math.sin(this.clock * 2.4 - i * 0.6) * 0.03, dt);
      lift += 0.17 + (p.grounded ? 0 : 0.05);
      const next = at.clone().add(new THREE.Vector3(-Math.cos(yaw) * Math.cos(lift), Math.sin(lift), Math.sin(yaw) * Math.cos(lift)).multiplyScalar(0.115));
      span(this.tail[i]!, at, next, lerp(0.03, 0.011, i / TAIL));
      at.copy(next);
    }
  }
}
