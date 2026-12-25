/** The biscuit and the mouse: two linked bodies moving over a track. No three.js here. */
import { clamp, rad, wrapAngle } from './math.ts';
import { muscleTorque, stepLean, yawRateFor } from './balance.ts';
import { biteSag, biteThump } from './hazards.ts';
import type { Bite, Hazards } from './hazards.ts';
import { pocketSink } from './track.ts';
import type { Track } from './track.ts';
import { tuning } from './tuning.ts';
import type { AssistMode } from './tuning.ts';

export interface RiderInput {
  /** -1 (left) to 1 (right). */
  lean: number;
  /** -1 (brake) to 1 (speed up). */
  throttle: number;
  /** True only on the step the hop was pressed. */
  hop: boolean;
}
export const NO_INPUT: RiderInput = { lean: 0, throttle: 0, hop: false };

export type FallCause = 'balance' | 'edge' | 'gap' | 'lip' | 'plank';

export interface Rider {
  x: number;
  y: number;
  z: number;
  psi: number;
  /** Speed along the ground, and sideways slide to the right. */
  v: number;
  slip: number;
  vy: number;
  /** Mouse lean. */
  phi: number;
  w: number;
  /** Biscuit lean. It is sprung to the mouse, and the ground pushes it first. */
  tilt: number;
  tiltRate: number;
  groundTilt: number;
  wheelAngle: number;
  grounded: boolean;
  /** Seconds since the biscuit last touched the track. */
  sinceGround: number;
  hopped: boolean;
  hopBuffer: number;
  s: number;
  e: number;
  /** Visible sink into waffle pockets. */
  sink: number;
  /** Downward speed at the last landing, for squash and sound. */
  impact: number;
  landings: number;
  /** Flat spots the gull has left. Never changed in place, so copies of a rider can share it. */
  bites: readonly Bite[];
  /** 0 crisp, 1 soaked in tea. */
  soggy: number;
  /** Counts every slap of a flat spot on the road, and how hard the last one was. */
  thumps: number;
  thump: number;
  /** Counts every bump against a rolled-up edge. */
  bumps: number;
}

export function spawnRider(track: Track, s: number, speed: number): Rider {
  const q = track.at(s);
  return {
    x: q.x, y: q.y, z: q.z, psi: q.heading,
    v: speed, slip: 0, vy: 0,
    phi: 0, w: 0, tilt: 0, tiltRate: 0, groundTilt: 0, wheelAngle: 0,
    grounded: true, sinceGround: 0, hopped: false, hopBuffer: 0,
    s, e: 0, sink: 0, impact: 0, landings: 0,
    bites: [], soggy: 0, thumps: 0, thump: 0, bumps: 0,
  };
}

function driveAccel(v: number, throttle: number): number {
  const t = tuning.speed;
  if (throttle < -0.02) return v > 0 ? t.brake * throttle : 0;
  const target = t.cruise + (t.top - t.cruise) * Math.max(0, throttle);
  return clamp(t.response * (target - v), -t.coast, t.accel);
}

/** Moves the rider one step. Returns why they fell, or null if still riding. `at` is the level's clock, for looking ahead. */
export function stepRider(
  r: Rider,
  input: RiderInput,
  track: Track,
  mode: AssistMode,
  dt: number,
  world?: Hazards,
  time = world?.clock ?? 0,
): FallCause | null {
  const b = tuning.balance;
  const g = b.gravity;
  const assist = tuning.assist[mode];
  const here = track.at(r.s);
  const wasDeck = track.hands.length && world ? world.deck(r.s, time) : null;
  if (wasDeck) Object.assign(here, { grade: wasDeck.grade, solid: wasDeck.solid });
  const surface = tuning.surfaces[here.surface];
  const h = tuning.hazard;
  const breaks = track.planks.length > 0 && world !== undefined;
  // Wind and spoons push the mouse itself, on the ground or in the air.
  if (world) r.w += world.push(r, time) * dt;

  if (world?.poured(r, time)) {
    r.soggy = Math.min(1, r.soggy + dt / h.pour.soak);
    r.v *= 1 - h.pour.drag * dt;
  }

  r.hopBuffer = input.hop ? tuning.hop.buffer : Math.max(0, r.hopBuffer - dt);
  r.sinceGround = r.grounded ? 0 : r.sinceGround + dt;

  if (r.hopBuffer > 0 && !r.hopped && (r.grounded || r.sinceGround <= tuning.hop.coyote)) {
    r.vy = Math.max(0, r.grounded ? here.grade * r.v : 0) + Math.sqrt(2 * g * tuning.hop.height);
    r.grounded = false;
    r.hopped = true;
    r.hopBuffer = 0;
  }

  if (r.grounded) {
    if (track.wet(r.s, r.e)) r.soggy = Math.min(1, r.soggy + dt / h.tea.soak);
    const maxPush = surface.grip * (1 + h.tea.grip * r.soggy) * g;
    let along = driveAccel(r.v, input.throttle);
    along = clamp(along, -maxPush, maxPush);
    along -= g * here.grade * tuning.speed.slope + (surface.drag + h.tea.drag * r.soggy) * r.v;
    r.v = Math.max(0, r.v + along * dt);

    const yaw = yawRateFor(r.phi, r.v);
    // With full grip this is exactly v * yaw, which is the spec's model.
    const side = clamp(r.v * yaw - r.slip / 0.08, -maxPush, maxPush);
    r.slip += (side - r.v * yaw) * dt;
    r.psi += yaw * dt;
    // A turning saucer carries the biscuit round with it.
    const plate = track.saucerAt(r.s);
    if (plate) {
      r.psi += plate.spin * h.saucer.turn * dt;
      const [out, on] = [plate.spin * (r.s - plate.s), -plate.spin * r.e];
      r.x += (Math.cos(here.heading) * on - Math.sin(here.heading) * out) * dt;
      r.z += (Math.sin(here.heading) * on + Math.cos(here.heading) * out) * dt;
    }
    stepLean(r, r.v, input.lean, assist, side, dt);
  } else {
    // In the air nothing tips the mouse. It keeps its lean, steadies its spin and can shift a little.
    const push = Math.abs(input.lean) > 0.02 ? tuning.hop.airControl * muscleTorque(r, r.v, input.lean, 0) : 0;
    r.w += (push - tuning.hop.airDamping * r.w) * dt;
    r.phi += r.w * dt;
    r.vy -= g * dt;
  }

  const c = Math.cos(r.psi);
  const n = Math.sin(r.psi);
  r.x += (r.v * c - r.slip * n) * dt;
  r.z += (r.v * n + r.slip * c) * dt;
  const wasSolid = here.solid && !(breaks && world.broken(r.s, time)) && Math.abs(r.e) <= here.width / 2;
  const at = track.locate(r.x, r.z, r.s);
  r.s = at.s;
  r.e = at.e;
  // The rolled-up edge turns the wheel back along the road. A hop still clears it.
  const kerb = track.kerbAt(r.s);
  if (kerb > 0.5 && r.y - here.y < h.kerb.height) {
    const limit = here.width / 2 - h.kerb.inset;
    if (Math.abs(r.e) > limit) {
      const side = Math.sign(r.e);
      const out = side * wrapAngle(r.psi - here.heading);
      if (out > 0) {
        r.psi -= side * out * (1 + h.kerb.turnBack);
        if (out > 0.04) {
          r.bumps++;
          r.v *= h.kerb.keep;
        }
      }
      r.slip = 0;
      r.e = side * limit;
      const p = track.point(r.s, r.e);
      r.x = p.x;
      r.z = p.z;
    }
  }
  const turned = r.wheelAngle;
  r.wheelAngle += (r.v / tuning.wheel.radius) * dt;

  const q = track.at(r.s);
  const deck = track.hands.length && world ? world.deck(r.s, time) : null;
  if (deck) Object.assign(q, deck);
  const snapped = breaks && world.broken(r.s, time);
  const supported = q.solid && !snapped && Math.abs(r.e) <= q.width / 2 + 0.03;
  const floor = q.y;

  // The end of a tilted hand is a step. A small one is climbed, a big one stops the wheel dead.
  if (r.grounded && supported && !deck !== !wasDeck && floor - r.y > 0.03) {
    if (floor - r.y > h.hand.step) return 'lip';
    r.v *= 1 - (floor - r.y) * h.hand.trip;
  }
  if (r.grounded) {
    const free = r.y + r.vy * dt - 0.5 * g * dt * dt;
    if (!supported || floor < free - 0.03) {
      r.grounded = false;
      r.y = free;
    } else {
      r.y = floor;
      r.vy = q.grade * r.v;
    }
  } else {
    r.y += r.vy * dt;
    if (supported && r.y <= floor && r.vy <= q.grade * r.v) {
      if (r.y >= floor - tuning.track.stepUp || wasSolid) {
        const impact = Math.max(0, q.grade * r.v - r.vy);
        r.w += tuning.hop.landingWobble * impact * Math.sin(r.phi);
        r.y = floor;
        r.vy = q.grade * r.v;
        r.grounded = true;
        r.hopped = false;
        r.impact = impact;
        r.landings++;
      } else {
        return 'lip';
      }
    }
  }

  stepBiscuit(r, r.grounded ? tuning.surfaces[q.surface].pocketDepth : 0, dt);
  if (r.grounded) {
    r.sink += biteSag(r.bites, r.wheelAngle) + h.tea.sag * r.soggy;
    const slap = biteThump(r.bites, turned, r.wheelAngle, r.v);
    if (slap > 0) {
      r.thumps++;
      r.thump = slap;
      r.w += h.bite.wobble * slap * Math.sin(r.phi);
      r.v *= 1 - h.bite.slow;
    }
  }

  if (Math.abs(r.phi) > rad(b.fallLeanDeg)) return 'balance';
  if (!r.grounded && r.y < floor - tuning.track.dropToFall) return snapped ? 'plank' : q.solid ? 'edge' : 'gap';
  return null;
}

/** The ground tips the biscuit, and the biscuit nudges the mouse. */
function stepBiscuit(r: Rider, pocketDepth: number, dt: number): void {
  const t = tuning.wheel;
  const left = pocketSink(r.s, r.e - t.width / 2, pocketDepth);
  const right = pocketSink(r.s, r.e + t.width / 2, pocketDepth);
  const groundTilt = Math.atan2(right - left, t.width);
  r.w += t.bumpKick * (groundTilt - r.groundTilt) * clamp(r.v, 0, 1);
  r.groundTilt = groundTilt;
  r.sink = (left + right) / 2;
  r.tiltRate += (t.stiffness * (r.phi * t.bank + groundTilt - r.tilt) - t.damping * r.tiltRate) * dt;
  r.tilt += r.tiltRate * dt;
}

function fallWithin(r: Rider, lean: number, throttle: number, track: Track, mode: AssistMode, seconds: number, world?: Hazards): { t: number; cause: FallCause } | null {
  const ghost: Rider = { ...r };
  const held: RiderInput = { lean, throttle, hop: false };
  const dt = 1 / 60;
  const steps = Math.ceil(seconds / dt);
  for (let i = 1; i <= steps; i++) {
    const cause = stepRider(ghost, held, track, mode, dt, world, (world?.clock ?? 0) + i * dt);
    if (cause) return { t: i * dt, cause };
  }
  return null;
}

/**
 * Seconds until a likely fall, or Infinity. This drives the mouse's body language.
 * It looks at what happens if the player changes nothing, and also at how close they are
 * to toppling or leaving the track if they let go or press the other way.
 */
export function timeToFall(r: Rider, input: RiderInput, track: Track, mode: AssistMode, world?: Hazards): number {
  const f = tuning.fall;
  let soonest = fallWithin(r, input.lean, input.throttle, track, mode, f.warningHorizon, world)?.t ?? Infinity;
  const side = Math.sign(r.phi) || 1;
  for (const lean of [0, side]) {
    if (lean === input.lean) continue;
    const slip = fallWithin(r, lean, input.throttle, track, mode, f.warningHorizon, world);
    if (slip && (slip.cause === 'balance' || slip.t <= f.edgeHorizon)) soonest = Math.min(soonest, slip.t);
  }
  if (r.grounded && input.throttle > -1) {
    const slip = fallWithin(r, 0, -1, track, mode, f.brakeHorizon, world);
    if (slip?.cause === 'balance') soonest = Math.min(soonest, slip.t);
  }
  return soonest;
}
