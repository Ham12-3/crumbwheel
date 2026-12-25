/** How fast to come to a clock hand, so as to be on it only while it lies still. */
import { handAt } from './hazards.ts';
import { clamp } from './math.ts';
import type { Rider } from './rider.ts';
import type { Track } from './track.ts';
import { tuning } from './tuning.ts';

/** Tries each pace out in the head first. `rush` means there is no time to lose. */
export function handPace(track: Track, clock: number, r: Pick<Rider, 's' | 'v'>, target: number): { target: number; rush: boolean } {
  const hand = track.hands.find((p) => p.s + p.r > r.s && p.s - p.r < r.s + 14);
  if (!hand) return { target, rush: false };
  const clear = (goal: number): boolean => {
    let [s, v, t] = [r.s, r.v, clock];
    for (; s < hand.s + hand.r + 0.2 && t < clock + 12; t += 0.05) {
      v += clamp(tuning.speed.response * (goal - v), -4, 2.5) * 0.05;
      s += Math.max(v, 0.5) * 0.05;
      if (s > hand.s - hand.r - 0.5 && Math.abs(Math.sin(handAt(hand, t).angle)) > 0.05) return false;
    }
    return true;
  };
  if (clear(target)) return { target, rush: false };
  const pace = [1.35, 0.8, 0.65, 0.52, 0.42].map((k) => k * target).find(clear);
  const rush = r.s > hand.s - hand.r || (pace ?? 0) > target;
  return { target: rush ? target * 1.35 : (pace ?? target * 0.42), rush };
}

export const throttleFor = (v: number, target: number, rush: boolean): number => (v > target + 0.5 ? -1 : v < target - (rush ? 0.3 : 1.6) ? 1 : 0);

/** A phone has no brake, so there the mouse minds the clock hands itself: it eases off, or hurries, and leaves everything else alone. */
export function phoneThrottle(track: Track, clock: number, r: Rider): number {
  if (!r.grounded) return 0;
  const { target, rush } = handPace(track, clock, r, tuning.speed.cruise);
  return target === tuning.speed.cruise ? 0 : throttleFor(r.v, target, rush);
}
