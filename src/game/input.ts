/** Keyboard, gamepad and touch, all turned into the same RiderInput the bot uses. */
import { clamp } from '../sim/math.ts';
import type { RiderInput } from '../sim/rider.ts';

const DRAG_FULL = 64;

export class Input {
  private keys = new Set<string>();
  private hopQueued = false;
  private retryQueued = false;
  private stick: { id: number; x: number; lean: number } | null = null;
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
      this.keys.add(e.code);
      if (e.code === 'Space') this.hopQueued = true;
      if (e.code === 'KeyR') this.retryQueued = true;
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => this.keys.clear());
    surface.addEventListener('pointerdown', (e) => {
      (document.activeElement as HTMLElement | null)?.blur();
      if (e.pointerType === 'mouse') return;
      surface.setPointerCapture(e.pointerId);
      if (e.clientX < innerWidth / 2) this.stick ??= { id: e.pointerId, x: e.clientX, lean: 0 };
      else this.hopQueued = true;
    });
    surface.addEventListener('pointermove', (e) => {
      if (this.stick?.id === e.pointerId) this.stick.lean = clamp((e.clientX - this.stick.x) / DRAG_FULL, -1, 1);
    });
    const release = (e: PointerEvent): void => {
      if (this.stick?.id === e.pointerId) this.stick = null;
    };
    surface.addEventListener('pointerup', release);
    surface.addEventListener('pointercancel', release);
    surface.addEventListener('contextmenu', (e) => e.preventDefault());
  }

  /** Call once per rendered frame. The hop is cleared with `hopUsed` after a simulation step sees it. */
  read(): RiderInput {
    const down = (...codes: string[]): number => (codes.some((c) => this.keys.has(c)) ? 1 : 0);
    let lean = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    let throttle = down('KeyW', 'ArrowUp') - down('KeyS', 'ArrowDown');
    if (this.stick) lean = this.stick.lean;
    const pad = navigator.getGamepads?.().find((p) => p?.connected);
    if (pad) {
      const x = pad.axes[0] ?? 0;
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
