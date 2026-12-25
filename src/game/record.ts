/** What a usability test writes down about each ride. No names, no addresses: only what happened in the game. */
import type { Run } from '../sim/run.ts';
import type { FallCause, RiderInput } from '../sim/rider.ts';

export interface RideRecord {
  level: string;
  finished: boolean;
  seconds: number;
  /** Seconds until the tester first steered and first hopped, or null if they never did. */
  steered: number | null;
  hopped: number | null;
  falls: { s: number; at: number; cause: FallCause; warned: number }[];
  /** Times they went back to a lantern by choice. */
  retries: number;
  pauses: number;
  crystals: number;
  fps: number;
}

const round = (x: number, places = 1): number => Number(x.toFixed(places));

export class Recorder {
  readonly rides: RideRecord[] = [];
  private readonly level: string;
  private now: RideRecord;
  private time = 0;
  private spawns: number;
  private frames = 0;
  private spent = 0;
  private wasPaused = false;
  private closed = false;

  constructor(level: string, run: Run) {
    this.level = level;
    this.spawns = run.spawns;
    this.now = this.fresh();
  }

  private fresh(): RideRecord {
    return { level: this.level, finished: false, seconds: 0, steered: null, hopped: null, falls: [], retries: 0, pauses: 0, crystals: 0, fps: 0 };
  }

  /** Call once per drawn frame, after the simulation has stepped. */
  follow(run: Run, keys: RiderInput, paused: boolean, elapsed: number, waiting = false): void {
    if (paused && !this.wasPaused) this.now.pauses++;
    this.wasPaused = paused;
    if (paused || waiting) return;
    // The clock going backwards means they started the level again.
    if (run.time < this.time) {
      this.close();
      this.now = this.fresh();
      this.closed = false;
      this.spawns = run.spawns;
    }
    this.time = run.time;
    if (this.closed) return;
    const r = this.now;
    if (Math.abs(keys.lean) > 0.15) r.steered ??= round(run.time);
    if (run.rider.hopped) r.hopped ??= round(run.time);
    r.falls = run.falls.map((f) => ({ s: Math.round(f.s), at: round(f.at), cause: f.cause, warned: round(f.warning, 2) }));
    // A respawn that did not follow a fall was asked for.
    if (run.phase !== 'down') r.retries = Math.max(0, run.spawns - this.spawns - run.falls.length);
    r.seconds = round(run.time);
    r.crystals = run.crystals.size;
    if (elapsed < 1000) {
      this.frames++;
      this.spent += elapsed;
    }
    r.fps = Math.round((1000 * this.frames) / Math.max(1, this.spent));
    if (run.phase === 'finished') {
      r.finished = true;
      this.close();
    }
  }

  /** Files the ride so far. Very short ones say nothing, so they are dropped. */
  close(): void {
    if (!this.closed && this.now.seconds >= 2) this.rides.push(this.now);
    this.closed = true;
  }
}

export interface Answers { easy: string; why: string; again: string; words: string }
export interface Session { version: 1; device: string; screen: string; steer: string; rides: RideRecord[]; answers: Partial<Record<string, Answers>> }

/** The text a tester sends: a few lines anyone can read, then the same as data for tools/usability.ts. */
export function report(session: Session): string {
  const lines = session.rides.map((r) => `${r.level}: ${r.finished ? 'finished' : 'stopped'} at ${r.seconds} s, ${r.falls.length} falls, ${r.crystals} crystals`);
  const said = Object.entries(session.answers).map(([level, a]) => `${level}: controls ${a!.easy}, falls ${a!.why}, again ${a!.again}${a!.words ? `, "${a!.words}"` : ''}`);
  return ['Crumbwheel test', `${session.device}, ${session.screen}, ${session.steer}`, ...lines, ...said, `DATA ${JSON.stringify(session)}`].join('\n');
}
