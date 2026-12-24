/**
 * The fall. Once the simulation says the mouse has let go, Rapier takes both bodies:
 * the mouse becomes a soft ragdoll and the biscuit rolls on without it.
 */
import type RAPIER from '@dimforge/rapier3d-compat';
import * as THREE from 'three/webgpu';
import type { Rider } from '../sim/rider.ts';
import { DS } from '../sim/track.ts';
import type { Track } from '../sim/track.ts';
import { tuning } from '../sim/tuning.ts';
import { MOUSE_GREY, SKIN_GREY, makeBiscuit, makeHead, makeTorso } from './mouse.ts';

type Rapier = typeof RAPIER;
const LIFE = 5;

interface Tumble {
  world: RAPIER.World;
  parts: { body: RAPIER.RigidBody; object: THREE.Object3D }[];
  group: THREE.Group;
  age: number;
  arms: RAPIER.RigidBody[];
  debt: number;
}

export class Tumbles {
  readonly group = new THREE.Group();
  private rapier: Rapier | null = null;
  private live: Tumble[] = [];
  private readonly track: Track;

  constructor(track: Track) {
    this.track = track;
  }

  async load(): Promise<void> {
    const mod = await import('@dimforge/rapier3d-compat');
    const rapier = mod.default;
    await rapier.init();
    this.rapier = rapier;
  }

  /** Where the camera should look during the fall. */
  get focus(): THREE.Vector3 | null {
    return this.live.at(-1)?.parts[0]?.object.position ?? null;
  }

  start(r: Rider): boolean {
    const R = this.rapier;
    if (!R) return false;
    if (this.live.length > 2) this.drop(this.live[0]!);
    const world = new R.World({ x: 0, y: -tuning.balance.gravity, z: 0 });
    world.timestep = 1 / 60;
    const group = new THREE.Group();
    const parts: Tumble['parts'] = [];

    for (let s = Math.max(0, r.s - 6); s < Math.min(this.track.length, r.s + 22); s += 5 * DS) {
      if (!this.track.solidAt(s) || !this.track.solidAt(s + 5 * DS)) continue;
      const q = this.track.at(s + 2.5 * DS);
      const turn = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -q.heading, Math.atan(q.grade), 'YZX'));
      world.createCollider(R.ColliderDesc.cuboid(0.29, 0.17, q.width / 2).setTranslation(q.x, q.y - 0.17, q.z).setRotation(turn).setFriction(0.8));
    }

    const facing = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -r.psi, 0));
    const lean = facing.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), r.phi));
    const origin = new THREE.Vector3(r.x, r.y, r.z);
    // Start exactly where the riding mouse was drawn: hips on the tipped biscuit, body leaning from there.
    const hips = new THREE.Vector3(0, 1.15, 0)
      .applyQuaternion(facing.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), r.tilt)))
      .add(origin);
    const place = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y - 1.15, z).applyQuaternion(lean).add(hips);
    const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(facing);
    const right = new THREE.Vector3(0, 0, 1).applyQuaternion(facing);
    const flight = forward.clone().multiplyScalar(r.v).addScaledVector(right, r.slip);
    flight.y = r.vy;

    const body = (object: THREE.Object3D, at: THREE.Vector3, turn: THREE.Quaternion, shape: RAPIER.ColliderDesc, mass: number, velocity: THREE.Vector3, damping: number): RAPIER.RigidBody => {
      const b = world.createRigidBody(
        R.RigidBodyDesc.dynamic().setTranslation(at.x, at.y, at.z).setRotation(turn).setLinvel(velocity.x, velocity.y, velocity.z).setAngularDamping(damping).setCcdEnabled(true),
      );
      world.createCollider(shape.setMass(mass).setFriction(0.7).setRestitution(0.25), b);
      group.add(object);
      parts.push({ body: b, object });
      return b;
    };

    // The mouse carries sideways the way it was leaning, plus a small startled jump.
    const toss = flight.clone().multiplyScalar(0.8).addScaledVector(right, r.w * 0.6 + Math.sign(r.phi || r.e) * 0.4);
    toss.y += 1.7;
    const mouseGroup = 0x0002_0001;
    const torso = body(makeTorso(), place(0, 1.15, 0), lean, R.ColliderDesc.capsule(0.13, 0.19).setTranslation(0, 0.33, 0).setCollisionGroups(mouseGroup), 1, toss, 1.2);
    torso.setAngvel(right.clone().multiplyScalar(-1.5).addScaledVector(forward, r.w + Math.sign(r.phi) * 1.5), true);
    const link = (child: RAPIER.RigidBody, a: [number, number, number], b: [number, number, number], parent = torso): void => {
      const v = (p: [number, number, number]): RAPIER.Vector3 => new R.Vector3(...p);
      world.createImpulseJoint(R.JointData.spherical(v(a), v(b)), parent, child, true);
    };
    const face = makeHead();
    // Ears stay flat, as they were when it let go.
    face.ears.forEach((ear, i) => ear.rotation.set((i ? 1 : -1) * 0.9, 0, 1.15));
    const head = body(face.group, place(0.08, 1.82, 0), lean, R.ColliderDesc.ball(0.16).setTranslation(0.06, 0.06, 0).setCollisionGroups(mouseGroup), 0.35, toss, 5);
    link(head, [0.08, 0.64, 0], [0, 0, 0]);
    const limb = (length: number, radius: number, skin: boolean): THREE.Mesh => {
      const m = new THREE.Mesh(new THREE.CapsuleGeometry(radius, length, 4, 10), skin ? SKIN_GREY : MOUSE_GREY);
      m.castShadow = true;
      return m;
    };
    const arms: RAPIER.RigidBody[] = [];
    for (const side of [-1, 1]) {
      const arm = body(limb(0.24, 0.035, false), place(0.08, 1.55, side * 0.3), lean, R.ColliderDesc.capsule(0.12, 0.035).setCollisionGroups(mouseGroup), 0.08, toss, 1);
      link(arm, [0.08, 0.5, side * 0.15], [0, 0.15, 0]);
      arms.push(arm);
      const leg = body(limb(0.24, 0.045, true), place(0, 1.12, side * 0.12), lean, R.ColliderDesc.capsule(0.12, 0.045).setCollisionGroups(mouseGroup), 0.12, toss, 1.5);
      link(leg, [0, 0.1, side * 0.12], [0, 0.16, 0]);
    }
    let previous = torso;
    for (let i = 0; i < 5; i++) {
      const t = body(limb(0.15, 0.026 - i * 0.003, true), place(-0.25 - i * 0.02, 1.2 - i * 0.17, 0), lean, R.ColliderDesc.capsule(0.075, 0.02).setCollisionGroups(mouseGroup), 0.03, toss, 2);
      link(t, i ? [0, -0.09, 0] : [-0.19, 0.14, 0], [0, 0.09, 0], previous);
      previous = t;
    }

    const roll = facing.clone()
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), r.tilt))
      .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -r.wheelAngle));
    const { radius, width } = tuning.wheel;
    const axle = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
    const biscuit = body(makeBiscuit(), new THREE.Vector3(r.x, r.y + radius + 0.02, r.z), roll, R.ColliderDesc.roundCylinder(width / 2 - 0.02, radius - 0.02, 0.02).setRotation(axle), 1.5, flight, 0.05);
    biscuit.setAngvel(right.clone().multiplyScalar(-r.v / radius), true);

    this.group.add(group);
    this.live.push({ world, parts, group, age: 0, arms, debt: 0 });
    this.sync(this.live.at(-1)!);
    return true;
  }

  update(dt: number): void {
    for (const t of [...this.live]) {
      t.age += dt;
      t.debt = Math.min(t.debt + dt, 0.1);
      while (t.debt >= 1 / 60) {
        t.debt -= 1 / 60;
        // A short flail, fading out as the mouse gives up.
        const flail = Math.max(0, 1 - t.age / 0.8) * 0.02;
        t.arms.forEach((a, i) => {
          const spin = Math.sin(t.age * 32 + i * 2.4);
          a.applyTorqueImpulse({ x: spin * flail, y: 0, z: Math.cos(t.age * 32 + i) * flail }, true);
        });
        t.world.step();
      }
      if (t.age > LIFE) this.drop(t);
      else this.sync(t);
    }
  }

  private sync(t: Tumble): void {
    for (const { body, object } of t.parts) {
      object.position.copy(body.translation() as THREE.Vector3);
      object.quaternion.copy(body.rotation() as THREE.Quaternion);
    }
  }

  private drop(t: Tumble): void {
    this.group.remove(t.group);
    t.world.free();
    this.live = this.live.filter((o) => o !== t);
  }
}
