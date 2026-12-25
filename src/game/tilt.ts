/** Steering by tilting the phone, like a tray or a steering wheel. Level is straight ahead, however far back the phone is held. */
import { clamp } from '../sim/math.ts';

/** Degrees of tilt for full lean, and how far off level still counts as straight. */
const FULL = 26;
const DEAD = 1.5;
/** Nobody holds a phone quite level, so however it is held at the start counts as level, up to this many degrees. */
const CROOKED = 10;
/** Seconds. Takes the tremble out of a hand without feeling late. */
const EASE = 0.03;

/** `beta` and `gamma` as the browser gives them, and how far the picture is turned on the phone: 0, 90, 180 or 270 degrees. */
export function tiltDegrees(beta: number, gamma: number, turned: number): number {
  const [b, g] = [(beta * Math.PI) / 180, (gamma * Math.PI) / 180];
  // Which way is up, along the phone's own short and long sides.
  const [x, y] = [-Math.cos(b) * Math.sin(g), Math.sin(b)];
  const right = { 0: x, 90: -y, 180: -x, 270: y }[((turned % 360) + 360) % 360] ?? x;
  // The right-hand edge dips below level when you tilt to the right.
  return (Math.asin(clamp(-right, -1, 1)) * 180) / Math.PI;
}

export function leanFromTilt(deg: number): number {
  return clamp((Math.sign(deg) * Math.max(0, Math.abs(deg) - DEAD)) / (FULL - DEAD), -1, 1);
}

/** Apple phones ask first, and only when a tap leads to the question. */
type Asks = { requestPermission?: () => Promise<'granted' | 'denied'> };

export class Tilt {
  /** -1 to 1, or null while the phone has said nothing. */
  lean: number | null = null;
  /** The latest reading. A phone held still sends no more, so `lean` has to finish the move by itself. */
  private heard = 0;
  private last = 0;
  /** The latest reading in degrees, and the one that counts as level. */
  private deg = 0;
  private level = 0;
  private on = false;
  private awake: { release: () => Promise<void> } | null = null;

  constructor() {
    document.addEventListener('visibilitychange', () => {
      if (this.on && !document.hidden) void this.stayAwake();
    });
  }

  /** Starts listening. False if the phone says no, or has nothing to say. */
  async start(): Promise<boolean> {
    if (this.on) return true;
    if (typeof DeviceOrientationEvent === 'undefined') return false;
    try {
      const ask = (DeviceOrientationEvent as unknown as Asks).requestPermission;
      if (ask && (await ask.call(DeviceOrientationEvent)) !== 'granted') return false;
    } catch {
      return false;
    }
    addEventListener('deviceorientation', this.hear);
    this.on = true;
    for (let i = 0; i < 20 && this.lean === null; i++) await new Promise((r) => setTimeout(r, 50));
    if (this.lean === null) {
      this.stop();
      return false;
    }
    this.settle();
    void this.stayAwake();
    return true;
  }

  /** Takes the way the phone is held now as level. */
  settle(): void {
    if (this.lean === null) return;
    this.level = clamp(this.deg, -CROOKED, CROOKED);
    this.heard = this.lean = leanFromTilt(this.deg - this.level);
  }

  stop(): void {
    removeEventListener('deviceorientation', this.hear);
    this.on = false;
    this.lean = null;
    void this.awake?.release().catch(() => {});
    this.awake = null;
  }

  private readonly hear = (e: DeviceOrientationEvent): void => {
    if (e.beta === null || e.gamma === null) return;
    const turned = screen.orientation?.angle ?? (window as { orientation?: number }).orientation ?? 0;
    this.deg = tiltDegrees(e.beta, e.gamma, turned);
    this.heard = leanFromTilt(this.deg - this.level);
    this.lean ??= this.heard;
  };

  /** Once a frame, with the time in milliseconds. */
  ease(now: number): void {
    if (this.lean !== null) this.lean += (this.heard - this.lean) * (1 - Math.exp(-Math.max(0, now - this.last) / 1000 / EASE));
    this.last = now;
  }

  /** Nobody touches the screen while tilting, so without this it would go dark halfway through a ride. */
  private async stayAwake(): Promise<void> {
    try {
      this.awake = (await (navigator as { wakeLock?: { request: (kind: 'screen') => Promise<{ release: () => Promise<void> }> } }).wakeLock?.request('screen')) ?? null;
    } catch {
      // Low battery, usually. The ride goes on.
    }
  }
}
