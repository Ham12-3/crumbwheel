/** Best times, medals and the ghost of your best ride, kept on this device. */
import { lerp } from '../sim/math.ts';
import type { Run } from '../sim/run.ts';
import type { Track } from '../sim/track.ts';
import { DT } from '../sim/tuning.ts';

export type Medal = 'gold' | 'silver' | 'bronze';
export const MEDALS: Medal[] = ['gold', 'silver', 'bronze'];
/**
 * Seconds for gold, silver and bronze. With keys or a gamepad a clean ride at the usual speed is silver, and gold wants hurrying.
 * A phone has no way to hurry, so there a clean ride is gold.
 */
const TIMES: Record<string, { keys: number[]; touch: number[] }> = {
  sill: { keys: [68, 83, 100], touch: [83, 89, 104] },
  lines: { keys: [76, 93, 112], touch: [94, 100, 116] },
  chimneys: { keys: [80, 98, 116], touch: [98, 104, 120] },
  tea: { keys: [83, 103, 122], touch: [104, 110, 126] },
  tower: { keys: [84, 105, 126], touch: [105, 112, 130] },
};

export function medalFor(level: string, seconds: number, touch: boolean): Medal | null {
  const i = TIMES[level]?.[touch ? 'touch' : 'keys'].findIndex((t) => seconds <= t) ?? -1;
  return MEDALS[i] ?? null;
}
/** The next medal up from this time, or null after gold. */
export function nextMedal(level: string, seconds: number, touch: boolean): { medal: Medal; seconds: number } | null {
  const times = TIMES[level]?.[touch ? 'touch' : 'keys'];
  if (!times) return null;
  const got = times.findIndex((t) => seconds <= t);
  const i = (got < 0 ? times.length : got) - 1;
  return i < 0 ? null : { medal: MEDALS[i]!, seconds: times[i]! };
}

/** Ghosts are written down ten times a second: along, across, height above the road, and lean, in whole hundredths. */
const HZ = 10;
const EVERY = Math.round(1 / DT / HZ);
const FIELDS = 4;
/** Longer rides than this keep their time but not their ghost, so storage never fills up. */
const LONGEST = 240 * HZ * FIELDS;

export interface GhostAt { s: number; e: number; up: number; phi: number }

export class GhostWriter {
  private marks: number[] = [];
  private tick = 0;
  private last = 0;

  /** Call after every simulation step. */
  step(run: Run): void {
    if (run.time < this.last) {
      this.marks = [];
      this.tick = 0;
    }
    this.last = run.time;
    if (run.phase === 'finished' || this.tick++ % EVERY || this.marks.length >= LONGEST) return;
    const r = run.rider;
    // Nothing is drawn while the mouse is off the road.
    if (run.phase === 'down') this.marks.push(-1, 0, 0, 0);
    else this.marks.push(...[r.s, r.e, r.y - run.track.at(r.s).y, r.phi].map((x) => Math.round(x * 100)));
  }

  get ghost(): number[] | null {
    return this.marks.length && this.marks.length < LONGEST ? this.marks : null;
  }
}

/** Where the ghost was `time` seconds into its ride, or null if it was falling or has finished. */
export function ghostAt(marks: readonly number[], time: number): GhostAt | null {
  const f = time * HZ;
  const i = Math.floor(f);
  if (i < 0 || (i + 1) * FIELDS + 3 >= marks.length) return null;
  const at = (k: number, field: number): number => marks[k * FIELDS + field]! / 100;
  const [a, b] = [at(i, 0), at(i + 1, 0)];
  if (a < 0 || b < 0 || b < a - 1) return null;
  const mix = (field: number): number => lerp(at(i, field), at(i + 1, field), f - i);
  return { s: mix(0), e: mix(1), up: mix(2), phi: mix(3) };
}

/** Changes whenever the road does, so an old ghost never rides through the air. */
export const roadMark = (track: Track): string => {
  let n = 0;
  for (let s = 0; s < track.length; s += 5) {
    const p = track.at(s);
    n = (Math.imul(n, 31) + Math.round(p.x * 10) + Math.round(p.z * 10) * 7 + (p.solid ? 1 : 0)) | 0;
  }
  return `${track.length.toFixed(1)}:${n}`;
};

export interface Best { seconds: number; road: string; ghost: number[] | null }
type Store = Pick<Storage, 'getItem' | 'setItem'>;
const key = (level: string): string => `crumbwheel.best.${level}`;

export function loadBest(store: Store, level: string, road?: string): Best | null {
  try {
    const b = JSON.parse(store.getItem(key(level)) ?? 'null') as Best | null;
    if (!b || !(b.seconds > 0)) return null;
    // A time on a road that has since changed is not the same race.
    return road === undefined || b.road === road ? b : null;
  } catch {
    return null;
  }
}
/** Keeps the ride if it is the best yet. Returns the best before it. */
export function keepBest(store: Store, level: string, road: string, seconds: number, ghost: number[] | null): Best | null {
  const before = loadBest(store, level, road);
  if (!before || seconds < before.seconds) {
    try {
      store.setItem(key(level), JSON.stringify({ seconds, road, ghost }));
    } catch {
      // Storage is full or refused: the time still shows on the card.
    }
  }
  return before;
}
