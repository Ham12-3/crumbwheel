/** One attempt at a track: clock, lanterns, falls and respawns. */
import { NO_INPUT, spawnRider, stepRider, timeToFall } from './rider.ts';
import { Hazards } from './hazards.ts';
import type { FallCause, Rider, RiderInput } from './rider.ts';
import type { Track } from './track.ts';
import { DT, tuning } from './tuning.ts';
import type { AssistMode } from './tuning.ts';

export interface Fall {
  cause: FallCause;
  s: number;
  /** Clock time of the fall. */
  at: number;
  /** Seconds the mouse had been visibly in trouble. */
  warning: number;
}
export type RunPhase = 'riding' | 'down' | 'finished';

export class Run {
  rider: Rider;
  phase: RunPhase = 'riding';
  time = 0;
  lantern: number;
  readonly falls: Fall[] = [];
  /** Which of the track's crystals have been picked up. They stay picked up after a fall. */
  readonly crystals = new Set<number>();
  /** 0 calm, 1 about to fall. */
  danger = 0;
  warningFor = 0;
  /** Counts up on every respawn so the renderer knows to cut, not glide. */
  spawns = 0;
  phaseTime = 0;
  private tick = 0;
  /** Counts every time a fresh biscuit was swapped in at a lantern. */
  fresh = 0;
  readonly hazards: Hazards;
  readonly track: Track;
  mode: AssistMode;

  constructor(track: Track, mode: AssistMode = 'classic') {
    this.track = track;
    this.mode = mode;
    this.hazards = new Hazards(track);
    this.lantern = track.lanterns[0] ?? 0.5;
    this.rider = spawnRider(track, this.lantern, tuning.speed.spawn);
  }

  step(input: RiderInput): void {
    this.phaseTime += DT;
    const bite = this.hazards.step(this.rider, this.phase === 'riding', DT);
    if (bite) {
      const h = tuning.hazard.gull;
      const r = this.rider;
      r.bites = [...r.bites, bite].slice(-h.most);
      r.v *= h.keep;
      r.w -= h.shove * this.hazards.gull.side;
    }
    if (this.phase === 'down') {
      this.time += DT;
      if (this.phaseTime >= tuning.fall.respawnDelay) this.respawn();
      return;
    }
    const cause = stepRider(this.rider, this.phase === 'finished' ? { ...NO_INPUT, throttle: -0.35 } : input, this.track, this.mode, DT, this.hazards);
    if (this.phase === 'finished') {
      // The ride is over: the mouse rolls to a stop and stands there, whatever its lean was at the line.
      this.rider.phi *= 1 - 3 * DT;
      this.rider.w *= 1 - 6 * DT;
      return;
    }
    this.time += DT;
    if (cause) {
      this.falls.push({ cause, s: this.rider.s, at: this.time, warning: this.warningFor });
      this.setPhase('down');
      this.danger = 1;
      return;
    }
    // Alarm rises at once and fades, so the mouse never flickers between calm and scared.
    this.danger = Math.max(0, this.danger - DT / tuning.fall.calmDown);
    if (this.tick++ % 4 === 0) {
      const t = timeToFall(this.rider, input, this.track, this.mode, this.hazards);
      if (Number.isFinite(t)) this.danger = Math.max(this.danger, Math.min(1, 0.25 + (tuning.fall.warningHorizon - t) / 0.7));
    }
    this.warningFor = this.danger > 0 ? this.warningFor + DT : 0;
    this.collect();
    for (const s of this.track.lanterns) if (this.rider.s >= s && s > this.lantern) {
      this.lantern = s;
      if (this.rider.bites.length || this.rider.soggy > 0) {
        this.rider.bites = [];
        this.rider.soggy = 0;
        this.fresh++;
      }
    }
    if (this.rider.s >= this.track.finish) {
      this.setPhase('finished');
      this.danger = 0;
    }
  }

  respawn(): void {
    this.rider = spawnRider(this.track, this.lantern, tuning.speed.spawn);
    this.hazards.reset(this.lantern);
    this.danger = 0;
    this.warningFor = 0;
    this.spawns++;
    this.setPhase('riding');
  }

  restart(): void {
    this.lantern = this.track.lanterns[0] ?? 0.5;
    this.time = 0;
    this.falls.length = 0;
    this.crystals.clear();
    this.respawn();
  }

  private collect(): void {
    const r = this.rider;
    const { reach, height } = tuning.crystal;
    this.track.crystals.forEach((c, i) => {
      if (Math.abs(c.s - r.s) > reach || Math.abs(c.e - r.e) > reach || r.y - c.y > height || this.crystals.has(i)) return;
      // Sugar on a broken plank has gone down with it.
      if (this.hazards.broken(c.s, this.hazards.clock)) return;
      this.crystals.add(i);
    });
  }

  private setPhase(phase: RunPhase): void {
    this.phase = phase;
    this.phaseTime = 0;
  }
}
