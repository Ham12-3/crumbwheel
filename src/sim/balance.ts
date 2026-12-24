/** The leaning model from section 4 of GAME_SPEC.md. */
import { clamp, lerp, rad, smoothstep } from './math.ts';
import { tuning } from './tuning.ts';

export interface Lean {
  /** Lean in radians. Positive is right. */
  phi: number;
  /** Lean rate in rad/s. */
  w: number;
}

const rightingAt = (v: number): number => {
  const b = tuning.balance;
  return b.rightingGain * smoothstep(0, b.rightingFullSpeed, v);
};

export function maxLeanAt(v: number): number {
  const b = tuning.balance;
  return rad(lerp(b.maxLeanStoppedDeg, b.maxLeanDeg, smoothstep(0, b.maxLeanFullSpeed, v)));
}

export function yawRateFor(phi: number, v: number): number {
  const b = tuning.balance;
  return clamp(
    (rightingAt(v) * b.gravity * Math.tan(phi)) / Math.max(v, b.minYawSpeed),
    -b.maxYawRate,
    b.maxYawRate,
  );
}

export function muscleTorque(lean: Lean, v: number, input: number, assist: number): number {
  const b = tuning.balance;
  const raw =
    Math.abs(input) > 0.02
      ? b.kp * (input * maxLeanAt(v) - lean.phi) - b.kd * lean.w
      : assist * (-b.kp * lean.phi - b.kd * lean.w);
  return clamp(raw, -b.maxTorque, b.maxTorque);
}

/**
 * One step on the ground. `sideAccel` is the sideways push the ground really gives:
 * v * yawRate with full grip, less when sliding.
 */
export function stepLean(
  lean: Lean,
  v: number,
  input: number,
  assist: number,
  sideAccel: number,
  dt: number,
): void {
  const b = tuning.balance;
  const a =
    (b.gravity / b.comHeight) * Math.sin(lean.phi) -
    (sideAccel / b.comHeight) * Math.cos(lean.phi) +
    muscleTorque(lean, v, input, assist) -
    b.damping * lean.w;
  lean.w += a * dt;
  lean.phi += lean.w * dt;
}

/** Tightest radius a rider can hold at this speed with full lean held. */
export function tightestRadius(v: number): number {
  const b = tuning.balance;
  const lean: Lean = { phi: 0, w: 0 };
  for (let i = 0; i < 360; i++) stepLean(lean, v, 1, 0, v * yawRateFor(lean.phi, v), 1 / 120);
  return Math.max(v, b.minYawSpeed * 0.01) / yawRateFor(lean.phi, v);
}
