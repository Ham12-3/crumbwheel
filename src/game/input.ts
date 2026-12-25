/** Keyboard, gamepad, touch and tilt, all turned into the same RiderInput the bot uses. */
import { clamp } from '../sim/math.ts';
import type { RiderInput } from '../sim/rider.ts';
import { Tilt } from './tilt.ts';

/** How far a thumb slides for full lean, in CSS pixels, and how far it can wander and still count as a tap. */
const DRAG_FULL = 56;
const WANDER = 9;
const TAP_MS = 260;

export interface Thumb { id: number; x: number; y: number; from: [number, number]; at: number; slid: boolean; lean: number }

export class Input {
  private keys = new Set<string>();
  private hopQueued = false;
  private retryQueued = false;
  /** The thumb that steers, wherever it came down. */
  thumb: Thumb | null = null;
  readonly tilt = new Tilt();
  /** Whether the last thing touched was the glass of a phone, which has no way to brake. */
  onGlass = false;
  /** Whether a gamepad has steered this visit. */
  padSeen = false;
  private padHop = false;
  private padRetry = false;
  private padPause = false;
  private pauseQueued = false;

  constructor(surface: HTMLElement) {
    addEventListener('keydown', (e) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.target instanceof HTMLButtonElement) return;
      if (e.metaKey || e.ctrlKey) return;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (e.repeat) return;
      this.onGlass = false;
      this.keys.add(e.code);
      if (e.code === 'Space') this.hopQueued = true;
      if (e.code === 'KeyR') this.retryQueued = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    surface.addEventListener('pointerdown', (e) => {
      (document.activeElement as HTMLElement | null)?.blur();
      if (e.pointerType === 'mouse') return;
      this.onGlass = true;
      surface.setPointerCapture(e.pointerId);
      // Tilting, or with a thumb already steering, a touch can only mean hop, so it hops at once.
      if (this.tilt.lean !== null || this.thumb) this.hopQueued = true;
      else this.thumb = { id: e.pointerId, x: e.clientX, y: e.clientY, from: [e.clientX, e.clientY], at: e.timeStamp, slid: false, lean: 0 };
    });
    surface.addEventListener('pointermove', (e) => {
      const t = this.thumb;
      if (t?.id !== e.pointerId) return;
      if (!t.slid) {
        if (Math.hypot(e.clientX - t.from[0], e.clientY - t.from[1]) < WANDER) return;
        t.slid = true;
      }
      // The middle follows a thumb that goes too far, so sliding back always answers at once.
      const off = e.clientX - t.x;
      if (Math.abs(off) > DRAG_FULL) t.x = e.clientX - Math.sign(off) * DRAG_FULL;
      t.lean = clamp((e.clientX - t.x) / DRAG_FULL, -1, 1);
    });
    surface.addEventListener('pointerup', (e) => {
      if (this.thumb?.id !== e.pointerId) return;
      if (!this.thumb.slid && e.timeStamp - this.thumb.at < TAP_MS) this.hopQueued = true;
      this.thumb = null;
    });
    surface.addEventListener('pointercancel', (e) => {
      if (this.thumb?.id === e.pointerId) this.thumb = null;
    });
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Call once per rendered frame. The hop is cleared with `hopUsed` after a simulation step sees it. */
  read(): RiderInput {
    const down = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let lean = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    let throttle = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
    this.tilt.ease(performance.now());
    if (this.tilt.lean) lean = this.tilt.lean;
    if (this.thumb?.slid) lean = this.thumb.lean;
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    if (pad) {
      const x = pad.axes[0] ?? 0;
      if (Math.abs(x) > 0.12) this.padSeen = true;
      if (Math.abs(x) > 0.12) this.onGlass = false;
      if (Math.abs(x) > 0.12) lean = Math.sign(x) * ((Math.abs(x) - 0.12) / 0.88);
      const drive = (pad.buttons[7]?.value ?? 0) - (pad.buttons[6]?.value ?? 0);
      if (Math.abs(drive) > 0.05) throttle = drive;
      const hop = pad.buttons[0]?.pressed ?? false;
      const retry = pad.buttons[3]?.pressed ?? false;
      if (hop && !this.padHop) this.hopQueued = true;
      if (retry && !this.padRetry) this.retryQueued = true;
      const pause = pad.buttons[9]?.pressed ?? false;
      if (pause && !this.padPause) this.pauseQueued = true;
      this.padPause = pause;
      this.padHop = hop;
      this.padRetry = retry;
    }
    return { lean: clamp(lean, -1, 1), throttle: clamp(throttle, -1, 1), hop: this.hopQueued };
  }

  /** The button on the screen. */
  hop(): void {
    this.hopQueued = true;
  }

  hopUsed(): void {
    this.hopQueued = false;
  }

  /** The gamepad's menu button. */
  takePause(): boolean {
    const p = this.pauseQueued;
    this.pauseQueued = false;
    return p;
  }

  takeRetry(): boolean {
    const r = this.retryQueued;
    this.retryQueued = false;
    return r;
  }
}
