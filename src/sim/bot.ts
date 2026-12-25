/** A keyboard-only player with a 0.2 s delay. It uses exactly the inputs a person has. */
import { clamp, makeRng, rad, wrapAngle } from './math.ts';
import { maxLeanAt, tightestRadius } from './balance.ts';
import { pourAt, spoonAt } from './hazards.ts';
import { handPace, throttleFor } from './pace.ts';
import { stepRider } from './rider.ts';
import type { Rider, RiderInput } from './rider.ts';
import type { Run } from './run.ts';
import { DT, tuning } from './tuning.ts';

/** Decisions happen 60 times a second. */
const THINK_EVERY = 2;
/** A person cannot tap a key much faster than this. */
const KEY_HOLD = Math.round(0.06 / DT);

/** Steering habits, found by sweeping S-bends of radius 6 to 14. */
export const botGains = { look: 0.3, offset: 3, heading: 3, rate: 0.15, deadDeg: 2.5 };

export class Bot {
  private queue: RiderInput[] = [];
  private rng: () => number;
  private lean = 0;
  private held = 0;
  private t = 0;
  private hopNoise = 0;
  private aimedGap = -1;
  private decision: RiderInput = { lean: 0, throttle: 0, hop: false };
  private tick = 0;
  /** Tightest radius at 0, 0.25, 0.5 ... m/s, worked out once. */
  private readonly radii = Array.from({ length: 41 }, (_, i) => tightestRadius(i / 4));
  private readonly phase: number;
  private readonly pace: number;
  private aim = 0;
  private readonly delay: number;
  private readonly greedy: boolean;
  private readonly novice: boolean;
  /** What a novice has seen but not yet reacted to. */
  private seen: Rider[] = [];
  private lapse = 0;
  /** Where it stands aside for the gull, or null. */
  private aside: number | null = null;
  private duckVisit = -1;
  private missed = -1;

  /**
   * `delay` is the reaction time in seconds. A `greedy` bot also steers for sugar crystals.
   * `pace` hurries it along: 1 is an easy ride.
   * The usual bot allows for its own delay perfectly, so it shows that a level can be done, not how hard it is.
   * A `novice` cannot: it answers what it saw a moment ago, times hops badly and now and then stops paying attention.
   */
  constructor(seed: number, options: { delay?: number; greedy?: boolean; novice?: boolean; pace?: number } = {}) {
    this.delay = Math.round((options.delay ?? 0.2) / DT);
    this.greedy = options.greedy ?? false;
    this.novice = options.novice ?? false;
    this.rng = makeRng(seed);
    this.phase = this.rng() * 100;
    this.pace = (0.92 + this.rng() * 0.14) * (options.pace ?? 1);
  }

  reset(): void {
    this.queue = [];
    this.lean = 0;
    this.held = 0;
    this.seen = [];
  }

  next(run: Run): RiderInput {
    if (this.novice) {
      this.seen.push({ ...run.rider });
      if (this.seen.length > this.delay + 1) this.seen.shift();
      if (this.tick++ % THINK_EVERY) return { ...this.decision, hop: false };
      // About every ten seconds, half a second of holding whatever is held.
      if (this.lapse > 0) this.lapse -= DT * THINK_EVERY;
      else if (this.rng() < (DT * THINK_EVERY) / 10) this.lapse = 0.5;
      const fresh = this.decide(run);
      this.decision = this.lapse > 0 ? { ...this.decision, hop: fresh.hop } : fresh;
      return this.decision;
    }
    if (this.tick++ % THINK_EVERY === 0) this.decision = this.decide(run);
    else this.decision = { ...this.decision, hop: false };
    this.queue.push(this.decision);
    return this.queue.length > this.delay ? this.queue.shift()! : { lean: 0, throttle: 0, hop: false };
  }

  /** Where the rider will be once the keys already pressed take effect. People do this without thinking. */
  private foresee(run: Run): Rider {
    if (this.novice) return this.seen[0]!;
    const ghost = { ...run.rider };
    for (let i = 0; i + 1 < this.queue.length; i += 2) {
      const a = this.queue[i]!;
      const input = { ...a, hop: a.hop || this.queue[i + 1]!.hop };
      if (stepRider(ghost, input, run.track, run.mode, DT * 2, run.hazards, run.hazards.clock + i * DT)) break;
    }
    return ghost;
  }

  private decide(run: Run): RiderInput {
    const r = this.foresee(run);
    const track = run.track;
    this.t += DT * THINK_EVERY;
    const v = Math.max(r.v, 1);
    // Nobody judges position perfectly: the aim drifts by up to 15 cm.
    const drift = 0.1 * Math.sin(this.t * 1.3 + this.phase) + 0.05 * Math.sin(this.t * 3.1 + this.phase * 2);

    const q = track.at(r.s);
    const ahead = track.at(r.s + v * botGains.look);
    // Drift over to the next crystal within reach, then back to the middle.
    const sweet = this.greedy ? track.crystals.find((c, i) => c.s > r.s && c.s < r.s + 9 && !run.crystals.has(i)) : undefined;
    // Once the gull has chosen its spot, step to whichever side has more room.
    const gull = run.hazards.gull;
    const away = tuning.hazard.gull;
    // Beginners freeze two times in five.
    if (this.novice && gull.phase === 'coming' && this.duckVisit !== gull.visits && this.missed !== gull.visits && gull.t < 0.05 && this.rng() < 0.4) this.missed = gull.visits;
    const frozen = this.missed === gull.visits;
    if (gull.phase !== 'coming' || frozen) this.aside = null;
    else if (gull.locked) this.aside ??= gull.aim > 0 ? gull.aim - 0.9 : gull.aim + 0.9;
    this.aim += clamp((this.aside ?? sweet?.e ?? 0) - this.aim, -(this.aside === null ? 1.6 : 4) * DT * THINK_EVERY, (this.aside === null ? 1.6 : 4) * DT * THINK_EVERY);
    const e = r.e + drift - this.aim;
    const heading = wrapAngle(r.psi - q.heading);
    const curve = ahead.curvature - (botGains.offset * e) / (v * v + 4) - (botGains.heading * heading) / v;
    const b = tuning.balance;
    const x = clamp(v / b.rightingFullSpeed, 0, 1);
    const k = b.rightingGain * x * x * (3 - 2 * x);
    const limit = maxLeanAt(v);
    const want = clamp(Math.atan((curve * v * Math.max(v, b.minYawSpeed)) / Math.max(0.05, k * b.gravity)), -limit, limit);
    const error = want - (r.phi + botGains.rate * r.w);
    const key = Math.abs(error) > rad(botGains.deadDeg) ? Math.sign(error) : 0;
    if (this.held <= 0 && key !== this.lean) {
      this.lean = key;
      this.held = KEY_HOLD;
    }
    this.held -= THINK_EVERY;

    let target = tuning.speed.cruise * this.pace;
    for (let d = 0; d < 9; d += 0.5) {
      const p = track.at(r.s + d);
      target = Math.min(target, Math.max(p.speed * this.pace, 2.5));
      if (Math.abs(p.curvature) > 0.02) {
        while (target > 2.5 && this.radii[Math.round(target * 4)]! * 1.25 > 1 / Math.abs(p.curvature)) target -= 0.25;
      }
      if (p.width < 2) target = Math.min(target, 4.5 * this.pace);
    }
    // A spoon that would be in the way: arrive a little later, or a little sooner.
    const spoon = track.spoons.find((p) => p.s > r.s && p.s < r.s + 9);
    if (spoon) {
      const blocked = (speed: number): boolean => Math.abs(spoonAt(spoon, run.hazards.clock + this.delay * DT + (spoon.s - r.s) / speed).e - r.e) < tuning.hazard.spoon.width + 0.35;
      const wafer = track.planks.some((p) => p.to > r.s && p.from < spoon.s);
      if (blocked(Math.max(r.v, 2))) target = wafer || !blocked(target * 1.25) ? target * 1.25 : target * 0.62;
    }
    // The same for a teapot: get there between pours.
    const pour = track.pours.find((p) => p.s > r.s && p.s < r.s + 10);
    if (pour) {
      const blocked = (speed: number): boolean => [-0.15, 0, 0.15].some((late) => pourAt(pour, run.hazards.clock + this.delay * DT + late + (pour.s - r.s) / speed).flow > 0);
      if (blocked(Math.max(r.v, 2))) target = blocked(target * 1.3) ? target * 0.55 : target * 1.3;
    }
    // A clock hand: be on it only while it lies still.
    const plan = handPace(track, run.hazards.clock + this.delay * DT, r, target);
    const throttle = throttleFor(r.v, plan.target, plan.rush);

    let hop = false;
    const gap = track.gaps.find((g) => g.to > r.s);
    if (gap && gap.from !== this.aimedGap) {
      const takeoff = gap.from - 0.7 + this.hopNoise;
      // Everyone sees a gap coming, so a novice allows for the delay here, but judges it less well.
      const s = this.novice ? r.s + r.v * this.delay * DT + this.hopNoise * 1.5 : r.s;
      if (s >= takeoff && r.grounded) {
        hop = true;
        this.aimedGap = gap.from;
        this.hopNoise = (this.rng() - 0.5) * 0.6;
      }
    }
    // Or jump over the beak, if there is no gap to mind.
    if (gull.phase === 'coming' && !frozen && this.duckVisit !== gull.visits && gull.t > away.strike - 0.42 - this.delay * DT + this.hopNoise * 0.3 && !(gap && gap.from < r.s + 8 && gap.to > r.s) && r.grounded) {
      hop = true;
      this.duckVisit = gull.visits;
    }
    if (gap && r.s < this.aimedGap - 4) this.aimedGap = -1;
    return { lean: this.lean, throttle, hop };
  }
}
