/**
 * Feet locked to the biscuit. The top of a biscuit rolling forward moves forward,
 * so each planted foot rides forward with it, then lifts and steps back.
 */
import { tuning } from './tuning.ts';

/** Half the angle a planted foot travels, and the share of the cycle it is planted. */
export const FOOT_SWEEP = 0.38;
export const STANCE = 0.56;
const CYCLE = (2 * FOOT_SWEEP) / STANCE;

export interface Foot {
  /** Angle round the biscuit from its top. Positive is forward. */
  angle: number;
  /** Height above the biscuit surface. */
  lift: number;
  planted: boolean;
}

export function footAt(wheelAngle: number, side: 0 | 1): Foot {
  const raw = wheelAngle / CYCLE + side * 0.5;
  const u = raw - Math.floor(raw);
  if (u < STANCE) return { angle: -FOOT_SWEEP + (u / STANCE) * 2 * FOOT_SWEEP, lift: 0, planted: true };
  const t = (u - STANCE) / (1 - STANCE);
  const ease = t * t * (3 - 2 * t);
  return {
    angle: FOOT_SWEEP - ease * 2 * FOOT_SWEEP,
    lift: Math.sin(Math.PI * t) * 0.16 * tuning.wheel.radius * 2,
    planted: false,
  };
}
