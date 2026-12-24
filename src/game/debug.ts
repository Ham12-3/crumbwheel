/** Backtick panel: edit every tuning number live and copy them out as JSON. */
import type { Run } from '../sim/run.ts';
import { tuning } from '../sim/tuning.ts';
import type { AssistMode } from '../sim/tuning.ts';

type Numbers = { [key: string]: number | Numbers };

export interface DebugHooks {
  run: Run;
  reducedMotion: () => boolean;
  setReducedMotion: (on: boolean) => void;
  stats: () => string;
}

export class DebugPanel {
  private readonly el = document.createElement('div');
  private readonly readout = document.createElement('pre');
  private readonly hooks: DebugHooks;

  constructor(hooks: DebugHooks) {
    this.hooks = hooks;
    this.el.id = 'debug';
    this.el.hidden = true;
    document.body.append(this.el);
    addEventListener('keydown', (e) => {
      if (e.code !== 'Backquote') return;
      e.preventDefault();
      this.el.hidden = !this.el.hidden;
    });
    this.build();
  }

  update(): void {
    if (!this.el.hidden) this.readout.textContent = this.hooks.stats();
  }

  private build(): void {
    const mode = document.createElement('select');
    mode.setAttribute('aria-label', 'Assist level');
    for (const m of ['cosy', 'classic', 'pure'] satisfies AssistMode[]) mode.add(new Option(m, m, false, m === this.hooks.run.mode));
    mode.onchange = () => (this.hooks.run.mode = mode.value as AssistMode);
    const button = (label: string, act: (b: HTMLButtonElement) => void): HTMLButtonElement => {
      const b = document.createElement('button');
      b.textContent = label;
      b.onclick = () => {
        act(b);
        b.blur();
      };
      return b;
    };
    const flash = (b: HTMLButtonElement, text: string): void => {
      const old = b.textContent;
      b.textContent = text;
      setTimeout(() => (b.textContent = old), 1200);
    };
    const copy = button('Copy JSON', (b) => {
      const json = JSON.stringify(tuning, null, 2);
      navigator.clipboard.writeText(json).then(() => flash(b, 'Copied'), () => prompt('Copy this:', json));
    });
    const restart = button('Restart run', () => this.hooks.run.restart());
    const motion = button(`Reduced motion: ${this.hooks.reducedMotion() ? 'on' : 'off'}`, (b) => {
      this.hooks.setReducedMotion(!this.hooks.reducedMotion());
      b.textContent = `Reduced motion: ${this.hooks.reducedMotion() ? 'on' : 'off'}`;
    });
    this.el.append(this.readout, mode, copy, restart, motion);
    this.section('', tuning as unknown as Numbers);
  }

  private section(title: string, values: Numbers): void {
    if (title) {
      const h = document.createElement('h2');
      h.textContent = title;
      this.el.append(h);
    }
    for (const [key, value] of Object.entries(values)) {
      if (typeof value !== 'number') {
        this.section(title ? `${title} / ${key}` : key, value);
        continue;
      }
      const row = document.createElement('label');
      const name = document.createElement('span');
      name.textContent = key;
      const slider = document.createElement('input');
      const box = document.createElement('input');
      slider.type = 'range';
      box.type = 'number';
      box.setAttribute('aria-label', key);
      const top = value === 0 ? 1 : value * 2.5;
      const step = 10 ** Math.floor(Math.log10(top) - 2);
      for (const i of [slider, box]) i.step = i === box ? 'any' : String(step);
      slider.min = '0';
      slider.max = String(top);
      slider.value = box.value = String(value);
      const set = (from: HTMLInputElement, to: HTMLInputElement) => () => {
        const n = Number(from.value);
        if (from.value === '' || !Number.isFinite(n)) return;
        values[key] = n;
        to.value = from.value;
      };
      slider.oninput = set(slider, box);
      box.oninput = set(box, slider);
      row.append(name, slider, box);
      this.el.append(row);
    }
  }
}
