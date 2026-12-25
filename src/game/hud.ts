/** The little that is written on the screen: time, crystals, a card at the finish, and a pause panel for sound and motion. */
import type { Sound } from '../audio/sound.ts';
import type { Run } from '../sim/run.ts';

const clockText = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, children: (Node | string)[] = []): HTMLElementTagNameMap[K] => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

export interface HudHooks {
  run: Run;
  sound: Sound;
  festive: boolean;
  /** Every level in order, and where each one lives. */
  levels: { name: string; href: string; here: boolean }[];
  again: () => void;
  reducedMotion: () => boolean;
  setReducedMotion: (on: boolean) => void;
}

export class Hud {
  paused = false;
  private readonly hooks: HudHooks;
  private readonly clock = make('div', { id: 'time' });
  private readonly sugar = make('div', { id: 'sugar' });
  private readonly count = make('span');
  private readonly button = make('button', { id: 'pause', type: 'button', ariaLabel: 'Pause, sound and motion' }, [make('i'), make('i')]);
  private readonly card = make('div', { id: 'card', hidden: true });
  private readonly panel = make('div', { id: 'panel', hidden: true, role: 'dialog', ariaLabel: 'Paused' });
  private mute!: HTMLInputElement;
  private taken = 0;
  private changed = -9;
  private quiet = 0;

  constructor(hooks: HudHooks) {
    this.hooks = hooks;
    this.sugar.append(make('b', { ariaHidden: 'true' }), this.count);
    this.build();
    document.body.append(this.clock, this.sugar, this.button, this.card, this.panel);
    this.button.addEventListener('click', () => this.pause(true));
    addEventListener('keydown', (e) => {
      if (e.repeat || e.metaKey || e.ctrlKey) return;
      if (e.code === 'Escape') this.pause(!this.paused);
      if (e.code === 'Enter' && !this.card.hidden && !this.paused) this.card.querySelector('a')?.click();
      if (e.code === 'KeyM') this.setMuted(!hooks.sound.volumes.muted);
    });
    // With a mouse the pause button shows only while the mouse is moving. On touch it is always there, faintly.
    addEventListener('pointermove', (e) => {
      if (e.pointerType !== 'mouse') return;
      this.button.classList.add('awake');
      clearTimeout(this.quiet);
      this.quiet = window.setTimeout(() => this.button.classList.remove('awake'), 1500);
    });
  }

  hide(): void {
    for (const el of [this.clock, this.sugar, this.button]) el.hidden = true;
  }

  private setMuted(on: boolean): void {
    this.hooks.sound.set({ muted: on });
    this.mute.checked = on;
  }

  private build(): void {
    const { sound } = this.hooks;
    const slider = (name: string, key: 'effects' | 'world' | 'music'): HTMLLabelElement => {
      const input = make('input', { type: 'range', min: '0', max: '1', step: '0.05', value: String(sound.volumes[key]) });
      input.dataset.volume = key;
      input.addEventListener('input', () => sound.set({ [key]: Number(input.value) }));
      return make('label', {}, [name, input]);
    };
    const tick = (name: string, on: boolean, change: (on: boolean) => void): [HTMLLabelElement, HTMLInputElement] => {
      const input = make('input', { type: 'checkbox', checked: on });
      input.addEventListener('change', () => change(input.checked));
      return [make('label', {}, [name, input]), input];
    };
    const [muteRow, mute] = tick('Mute (M)', sound.volumes.muted, (on) => sound.set({ muted: on }));
    this.mute = mute;
    const [motionRow] = tick('Reduced motion', this.hooks.reducedMotion(), this.hooks.setReducedMotion);
    const go = make('button', { type: 'button', textContent: 'Carry on' });
    go.addEventListener('click', () => this.pause(false));
    const over = make('button', { type: 'button', textContent: 'Start again' });
    over.addEventListener('click', () => {
      this.pause(false);
      this.hooks.again();
    });
    this.panel.append(slider('Mouse and biscuit', 'effects'), slider('Wind and city', 'world'), slider('Music', 'music'), muteRow, motionRow, make('p', {}, [go, over]), this.levels());
  }

  private levels(): HTMLElement {
    const links = this.hooks.levels.map((l) => {
      const a = make('a', { href: l.href, textContent: l.name });
      if (l.here) a.setAttribute('aria-current', 'page');
      return a;
    });
    return make('nav', { ariaLabel: 'Levels' }, links);
  }

  pause(on: boolean): void {
    this.paused = on;
    this.panel.hidden = !on;
    this.hooks.sound.pause(on);
    if (on) this.panel.querySelector('button')!.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  }

  private onwards(): HTMLElement[] {
    const i = this.hooks.levels.findIndex((l) => l.here);
    const next = i >= 0 ? this.hooks.levels[i + 1] : undefined;
    return next ? [make('a', { href: next.href, textContent: `Next: ${next.name}` })] : [];
  }

  update(now: number): void {
    const { run } = this.hooks;
    const total = run.track.crystals.length;
    const t = run.time;
    this.clock.textContent = clockText(t);
    this.count.textContent = String(run.crystals.size);
    this.sugar.hidden = total === 0;
    if (run.crystals.size !== this.taken) {
      this.taken = run.crystals.size;
      this.changed = now;
    }
    const done = run.phase === 'finished';
    // Both step back once you are under way. The count returns for a moment with every crystal.
    this.clock.classList.toggle('faint', !(t < 4 || this.paused));
    this.sugar.classList.toggle('faint', !(t < 4 || this.paused || now - this.changed < 1.6));
    this.clock.classList.toggle('gone', done);
    this.sugar.classList.toggle('gone', done);
    const show = done && run.phaseTime > 0.9;
    if (show && this.card.hidden) {
      const falls = run.falls.length;
      const again = matchMedia('(pointer: coarse)').matches ? 'Tap to ride again' : 'Hop to ride again';
      const lines = [clockText(t), ...(total ? [`${run.crystals.size} of ${total} sugar crystals`] : []), falls === 0 ? 'No falls' : falls === 1 ? '1 fall' : `${falls} falls`];
      this.card.replaceChildren(...(this.hooks.festive ? [make('span', { textContent: 'Merry Christmas!' })] : []), make('strong', { textContent: lines[0]! }), ...lines.slice(1).map((l) => make('span', { textContent: l })), make('em', { textContent: again }), ...this.onwards());
    }
    this.card.hidden = !show;
  }
}
