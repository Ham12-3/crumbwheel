/** The live side of the sound: loading, waiting for the first key, volumes and mute. */
import type { Run } from '../sim/run.ts';
import { Player } from './player.ts';
import type { Bank, BusName } from './player.ts';
import { RATE } from './synth.ts';

export interface Volumes extends Record<BusName, number> { muted: boolean }
const KEY = 'crumbwheel.sound';
const START: Volumes = { effects: 0.8, world: 0.7, music: 0.6, muted: false };

export async function makeBank(): Promise<Bank> {
  const worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
  const bank: Bank = {};
  try {
    await new Promise<void>((ok, bad) => {
      worker.onmessage = ({ data }: MessageEvent<{ name?: string; data?: Bank[string]; done?: boolean }>) => {
        if (data.done) ok();
        else bank[data.name!] = data.data!;
      };
      worker.onerror = (e) => bad(new Error(e.message));
    });
  } finally {
    worker.terminate();
  }
  return bank;
}

function saved(): Volumes {
  try {
    const v = { ...START, ...(JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<Volumes>) };
    for (const k of ['effects', 'world', 'music'] as const) if (!(v[k] >= 0 && v[k] <= 1)) v[k] = START[k];
    return v;
  } catch {
    return { ...START };
  }
}

export class Sound {
  readonly volumes = saved();
  private ctx: AudioContext | null = null;
  private player: Player | null = null;
  private paused = false;

  constructor() {
    const bank = makeBank();
    // Browsers only allow sound after a key, click or tap, so that is when it begins.
    const wake = (): void => {
      if (this.ctx) {
        if (!this.paused && !document.hidden && this.ctx.state !== 'running') void this.ctx.resume();
        return;
      }
      const ctx = new AudioContext({ sampleRate: RATE, latencyHint: 'interactive' });
      this.ctx = ctx;
      void bank.then((b) => {
        this.player = new Player(ctx, b);
        this.apply();
      });
    };
    for (const e of ['keydown', 'pointerdown', 'touchend'] as const) addEventListener(e, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', () => this.hold());
  }

  get state(): { context: string; playing: boolean } {
    return { context: this.ctx?.state ?? 'none', playing: this.player !== null };
  }

  follow(run: Run): void {
    if (this.ctx?.state === 'running') this.player?.follow(run, this.ctx.currentTime);
  }

  set(change: Partial<Volumes>): void {
    Object.assign(this.volumes, change);
    try {
      localStorage.setItem(KEY, JSON.stringify(this.volumes));
    } catch {
      // Private windows may refuse to store it. The volume still changes for this visit.
    }
    this.apply();
  }

  pause(on: boolean): void {
    this.paused = on;
    this.hold();
  }

  private hold(): void {
    if (!this.ctx) return;
    if (this.paused || document.hidden) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private apply(): void {
    if (!this.player || !this.ctx) return;
    const t = this.ctx.currentTime;
    this.player.master.gain.setTargetAtTime(this.volumes.muted ? 0 : 1, t, 0.02);
    // Squared, because ears hear loudness that way.
    for (const k of ['effects', 'world', 'music'] as const) this.player.buses[k].gain.setTargetAtTime(this.volumes[k] ** 2 * 2, t, 0.02);
  }
}
