/** Every number that changes how the ride feels. The debug panel (backtick key) edits this object live. */
export type AssistMode = 'cosy' | 'classic' | 'pure';
export type SurfaceName = 'waffle' | 'wafer' | 'china' | 'butter' | 'honey';

export interface SurfaceTuning {
  /** Friction. Below about 0.7 the biscuit slides out of full-lean turns. */
  grip: number;
  /** Extra slowing per metre per second. */
  drag: number;
  /** Depth in metres of the real pocket shape. Zero means smooth. */
  pocketDepth: number;
}

export const SIM_HZ = 120;
export const DT = 1 / SIM_HZ;

export const tuning = {
  balance: {
    gravity: 9.81,
    comHeight: 1.1,
    kp: 30,
    kd: 9,
    maxTorque: 7,
    maxLeanDeg: 28,
    /** Full lean when stopped. At 28 it would settle at 38.6 degrees, almost at the 40 degree fall. */
    maxLeanStoppedDeg: 22,
    /** Speed in m/s at which the full 28 degrees is available. */
    maxLeanFullSpeed: 3,
    fallLeanDeg: 40,
    damping: 0.6,
    rightingGain: 1.25,
    rightingFullSpeed: 6,
    maxYawRate: 2.5,
    minYawSpeed: 1.5,
  },
  assist: { cosy: 0.35, classic: 0.12, pure: 0 } as Record<AssistMode, number>,
  speed: {
    cruise: 5,
    top: 9,
    accel: 3,
    brake: 6.5,
    /** Gentle slowing when faster than cruise with no key held. */
    coast: 1.1,
    response: 1.4,
    slope: 0.75,
    spawn: 3,
  },
  hop: {
    height: 0.9,
    buffer: 0.12,
    coyote: 0.12,
    /** Share of the mouse's muscle that still works in the air. */
    airControl: 0.35,
    /** How quickly the mouse steadies its spin in the air. The lean itself carries through. */
    airDamping: 4,
    /** How strongly a leaning landing turns into a wobble. */
    landingWobble: 0.5,
  },
  wheel: {
    radius: 0.5,
    width: 0.24,
    /** How far the biscuit banks compared with the mouse. */
    bank: 0.4,
    stiffness: 160,
    damping: 18,
    /** Sideways kick in rad/s for each radian the ground tips the biscuit. */
    bumpKick: 0.9,
  },
  track: {
    /** A landing this far below the edge still climbs on. */
    stepUp: 0.14,
    /** The mouse lets go once the biscuit is this far below the track. */
    dropToFall: 0.45,
    waffleRidge: 0.12,
    wafflePitch: 0.5,
  },
  surfaces: {
    waffle: { grip: 1.3, drag: 0, pocketDepth: 0.08 },
    wafer: { grip: 1.0, drag: 0, pocketDepth: 0 },
    china: { grip: 0.42, drag: 0, pocketDepth: 0 },
    butter: { grip: 0.2, drag: 0, pocketDepth: 0 },
    honey: { grip: 1.5, drag: 1.3, pocketDepth: 0 },
  } as Record<SurfaceName, SurfaceTuning>,
  fall: {
    /** Seconds from falling to rolling again. Must stay under 0.8. */
    respawnDelay: 0.7,
    /** The mouse looks this far ahead for trouble. */
    warningHorizon: 0.9,
    /** One key change from leaving the track within this time also counts as trouble. */
    edgeHorizon: 0.65,
    /** The same for losing balance by braking hard. */
    brakeHorizon: 0.65,
    /** Seconds the mouse takes to calm down again. */
    calmDown: 0.5,
  },
  /** Things that act on the ride besides the player. The riding numbers above stay as approved in M1. */
  hazard: {
    /** The rolled-up edge on the first stretch of a level: where it stops the wheel, how high it is, and what a bump costs. */
    kerb: { inset: 0.42, height: 0.24, keep: 0.94, turnBack: 0.25 },
    spoon: {
      /** How far along and across the road a bowl reaches, in metres. */
      length: 0.4,
      width: 0.5,
      /** Push in rad/s² for each m/s the bowl moves sideways, and the most it can be. */
      push: 3.2,
      most: 9,
    },
    gull: {
      /** Seconds from its shadow to its beak. The call comes `call` seconds in. */
      strike: 2.6,
      call: 0.7,
      /** It stops following the mouse this long before it strikes, so there is time to dodge. */
      lock: 0.95,
      leave: 1.8,
      /** Dodge by moving this far aside, or by being this high. */
      reach: 0.5,
      clear: 0.4,
      biteDeg: 26,
      /** The most bites a biscuit can have. */
      most: 3,
      /** Speed kept, and shove in rad/s, when it bites. */
      keep: 0.82,
      shove: 0.5,
    },
    bite: {
      /** Each thump makes the lean this much worse, and costs this share of speed. */
      wobble: 0.13,
      slow: 0.02,
    },
    tea: {
      /** Seconds in tea until the biscuit is soaked. */
      soak: 1.6,
      drag: 0.22,
      grip: 0.35,
      sag: 0.05,
    },
    /** Saucers turn all the time, so there is nothing to wait for, only something to lean against. */
    saucer: {
      radius: 2.6,
      /** Share of its turn the biscuit takes with it, and how hard it tips the mouse for each m/s and rad/s. */
      turn: 0.14,
      tip: 0.12,
    },
    pour: {
      /** Radius of the pool under the spout, and how far from the stream you still get wet. */
      pool: 0.85,
      reach: 0.45,
      /** Being poured on: seconds until the biscuit is soaked, extra drag, and a shove away from the stream in rad/s². */
      soak: 0.45,
      drag: 1.6,
      shove: 5,
    },
    /** Clock hands that carry the road. */
    hand: {
      /** Seconds a half turn takes, and how long before it the hand ticks and trembles. */
      turn: 2,
      warn: 1.1,
      /** How far it jerks at each tick, in radians. */
      jerk: 0.02,
      /** Slope beyond which nothing stays on it. */
      steep: 0.5,
      /** The highest step at its end the biscuit still bumps up, and the share of speed that costs for each metre of step. */
      step: 0.4,
      trip: 0.9,
    },
    /** Smoke and sound show a gust this many seconds before it pushes. */
    windWarning: 0.8,
  },
  crystal: {
    /** How close the middle of the biscuit has to pass, and how low. */
    reach: 0.42,
    height: 0.6,
  },
  camera: {
    distance: 4.6,
    height: 2.7,
    lookAhead: 5.5,
    lookHeight: 1.0,
    bendLook: 0.45,
    turnResponse: 5,
    fov: 52,
    fovAtTop: 62,
    rollPerLean: 0.12,
    maxRollDeg: 4,
  },
};
export type Tuning = typeof tuning;
