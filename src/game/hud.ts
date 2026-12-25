/** The little that is written on the screen: time, crystals, a card at the finish, and a pause panel for sound and motion. */
import type { Sound } from '../audio/sound.ts';
import type { RiderInput } from '../sim/rider.ts';
import type { Run } from '../sim/run.ts';
import type { AssistMode } from '../sim/tuning.ts';
import type { Input } from './input.ts';
import type { Medal } from './records.ts';

const clockText = (t: number): string => `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
const make = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, children: (Node | string)[] = []): HTMLElementTagNameMap[K] => {
  const el = Object.assign(document.createElement(tag), props);
  el.append(...children);
  return el;
};

/** How the ride that just ended compares. */
export interface Result { medal: Medal | null; next: { medal: Medal; seconds: number } | null; before: number | null }

export interface HudHooks {
  run: Run;
  sound: Sound;
  festive: boolean;
  /** Every level in order, and where each one lives. */
  levels: { name: string; href: string; here: boolean; medal: () => Medal | null }[];
  result: () => Result | null;
  ghosts: () => boolean;
  setGhosts: (on: boolean) => void;
  again: () => void;
  reducedMotion: () => boolean;
  setReducedMotion: (on: boolean) => void;
  setHelp: (mode: AssistMode) => void;
  input: Input;
}

/** A phone or tablet: something mostly used with fingers. */
export const TOUCH = matchMedia('(pointer: coarse)').matches;
const STEER = 'crumbwheel.steer';
/** Set once someone has leaned and hopped, so nobody is told twice. */
const KNOWS = 'crumbwheel.knows';
const HELP: [AssistMode, string][] = [['cosy', 'More'], ['classic', 'Normal'], ['pure', 'None']];

const coin = (medal: Medal): HTMLElement => make('b', { className: `coin ${medal}`, title: `${medal} medal`, ariaLabel: `${medal} medal` });

export class Hud {
  paused = false;
  /** The ride waits while you choose how to steer. */
  waiting = false;
  private readonly hooks: HudHooks;
  private readonly clock = make('div', { id: 'time' });
  private readonly sugar = make('div', { id: 'sugar' });
  private readonly count = make('span');
  private readonly button = make('button', { id: 'pause', type: 'button', ariaLabel: 'Pause, sound and motion' }, [make('i'), make('i')]);
  private readonly card = make('div', { id: 'card', hidden: true });
  private readonly panel = make('div', { id: 'panel', hidden: true, role: 'dialog', ariaLabel: 'Paused' });
  private readonly start = make('div', { id: 'start', hidden: true, role: 'dialog', ariaLabel: 'How to steer' });
  private readonly hopper = make('button', { id: 'hop', type: 'button', textContent: 'Hop', hidden: true });
  private readonly thumb = make('div', { id: 'thumb', hidden: true, ariaHidden: 'true' }, [make('i')]);
  private readonly medals: (() => void)[] = [];
  private readonly hint = make('div', { id: 'hint', hidden: true });
  private leaned = 0;
  private hopped = false;
  private braked = false;
  private knows = false;
  private mute!: HTMLInputElement;
  private tilting: HTMLInputElement | null = null;
  private taken = 0;
  private changed = -9;
  private quiet = 0;

  constructor(hooks: HudHooks) {
    this.hooks = hooks;
    this.sugar.append(make('b', { ariaHidden: 'true' }), this.count);
    this.build();
    document.body.append(this.clock, this.sugar, this.button, this.card, this.hint, this.thumb, this.hopper, this.panel, this.start);
    try {
      this.knows = localStorage.getItem(KNOWS) !== null;
    } catch {
      // Then it explains again.
    }
    this.hopper.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      hooks.input.hop();
    });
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
    this.knows = true;
    for (const el of [this.clock, this.sugar, this.button]) el.hidden = true;
  }

  /** On a phone: carry on as last time, or ask once. */
  async welcome(): Promise<void> {
    if (!TOUCH) return;
    let last: string | null = null;
    try {
      last = localStorage.getItem(STEER);
    } catch {
      // Then it asks again next time.
    }
    if (last === 'slide') return;
    this.waiting = true;
    if (last === 'tilt') {
      if (await this.steer('tilt')) this.waiting = false;
      // Apple phones want a tap before each visit.
      else this.ask([], [['Tap to ride', 'tilt'], ['Slide a thumb instead', 'slide']]);
    } else this.ask(['How do you want to steer?'], [['Tilt the phone', 'tilt'], ['Slide a thumb', 'slide']]);
  }

  private ask(words: string[], choices: [string, 'tilt' | 'slide'][]): void {
    this.start.replaceChildren(...words.map((w) => make('strong', { textContent: w })), ...choices.map(([name, how]) => {
      const b = make('button', { type: 'button', textContent: name });
      b.addEventListener('click', () => void this.choose(how));
      return b;
    }), make('span', { textContent: 'Tap anywhere to hop. The speed looks after itself.' }));
    this.start.hidden = false;
  }

  private async choose(how: 'tilt' | 'slide'): Promise<void> {
    for (const b of this.start.querySelectorAll('button')) b.disabled = true;
    if (await this.steer(how)) {
      this.start.hidden = true;
      this.waiting = false;
    } else this.ask(['This phone isn’t sharing its tilt'], [['Slide a thumb instead', 'slide'], ['Try tilt again', 'tilt']]);
  }

  /** False if tilt was asked for and the phone will not give it. */
  private async steer(how: 'tilt' | 'slide'): Promise<boolean> {
    const { tilt } = this.hooks.input;
    if (how === 'slide') tilt.stop();
    else if (!(await tilt.start())) return false;
    try {
      localStorage.setItem(STEER, how);
    } catch {
      // It still holds for this visit.
    }
    if (this.tilting) this.tilting.checked = how === 'tilt';
    return true;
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
    const [muteRow, mute] = tick(TOUCH ? 'Mute' : 'Mute (M)', sound.volumes.muted, (on) => sound.set({ muted: on }));
    this.mute = mute;
    const [motionRow] = tick('Reduced motion', this.hooks.reducedMotion(), this.hooks.setReducedMotion);
    const help = make('select', {}, HELP.map(([value, textContent]) => make('option', { value, textContent, selected: value === this.hooks.run.mode })));
    help.addEventListener('change', () => this.hooks.setHelp(help.value as AssistMode));
    const rows = [make('label', {}, ['Balance help', help]), muteRow, motionRow, tick('Ride with your ghost', this.hooks.ghosts(), this.hooks.setGhosts)[0]];
    if (TOUCH) {
      const [row, input] = tick('Tilt to steer', false, (on) => void this.steer(on ? 'tilt' : 'slide').then((ok) => {
        input.checked = ok && on;
        row.firstChild!.textContent = ok ? 'Tilt to steer' : 'Tilt isn’t available';
      }));
      this.tilting = input;
      rows.unshift(row);
    }
    const go = make('button', { type: 'button', textContent: 'Carry on' });
    go.addEventListener('click', () => this.pause(false));
    const over = make('button', { type: 'button', textContent: 'Start again' });
    over.addEventListener('click', () => {
      this.pause(false);
      this.hooks.again();
    });
    this.panel.append(slider('Mouse and biscuit', 'effects'), slider('Wind and city', 'world'), slider('Music', 'music'), ...rows, make('p', {}, [go, over]), this.levels());
  }

  private levels(): HTMLElement {
    const links = this.hooks.levels.map((l) => {
      const a = make('a', { href: l.href }, [l.name]);
      this.medals.push(() => {
        a.querySelector('b')?.remove();
        const m = l.medal();
        if (m) a.append(coin(m));
      });
      if (l.here) a.setAttribute('aria-current', 'page');
      return a;
    });
    return make('nav', { ariaLabel: 'Levels' }, links);
  }

  pause(on: boolean): void {
    this.paused = on;
    this.panel.hidden = !on;
    if (on) for (const m of this.medals) m();
    this.hooks.sound.pause(on);
    // However the phone is held now is the new level.
    if (!on) this.hooks.input.tilt.settle();
    if (on) this.panel.querySelector('button')!.focus();
    else (document.activeElement as HTMLElement | null)?.blur();
  }

  private onwards(): HTMLElement[] {
    const i = this.hooks.levels.findIndex((l) => l.here);
    const next = i >= 0 ? this.hooks.levels[i + 1] : undefined;
    return next ? [make('a', { href: next.href, textContent: `Next: ${next.name}` })] : [];
  }

  /** The two things to know, each said when it is needed and gone once it is done. */
  private teach(keys: RiderInput | null): void {
    const { run, input } = this.hooks;
    const r = run.rider;
    const [first] = run.track.hands;
    const brake = !!first && !this.braked && !TOUCH && !input.onGlass && input.tilt.lean === null;
    if (keys && keys.throttle < -0.2) this.braked = true;
    if (this.knows && !brake) {
      if (first) this.hint.hidden = true;
      return;
    }
    if (!keys || this.paused || this.waiting || run.phase !== 'riding') {
      this.hint.hidden = true;
      return;
    }
    if (Math.abs(keys.lean) > 0.2) this.leaned++;
    if (r.hopped) this.hopped = true;
    const tilting = input.tilt.lean !== null;
    let say = '';
    // Nothing before the first clock hand asks you to slow down, so say how.
    if (brake && first.s > r.s && first.s < r.s + 22) say = `${input.padSeen ? 'Left trigger' : '↓'} slows you down: wait for the clock hand to lie flat`;
    else if (this.knows) say = '';
    else if (this.leaned < 20) say = run.time < 0.4 ? '' : input.padSeen ? '' : tilting ? 'Tilt to lean' : TOUCH ? 'Slide your thumb to lean' : 'Lean with ← →';
    else if (!this.hopped && run.track.gaps.some((g) => g.from > r.s && g.from < r.s + 16)) say = TOUCH ? 'Tap to hop' : input.padSeen ? 'A to hop' : 'Space to hop';
    if (say) this.hint.textContent = say;
    this.hint.hidden = !say;
    if (!this.knows && this.leaned >= 20 && this.hopped) {
      this.knows = true;
      this.hint.hidden = true;
      try {
        localStorage.setItem(KNOWS, 'yes');
      } catch {
        // It holds for this visit.
      }
    }
  }

  update(now: number, keys: RiderInput | null): void {
    this.teach(keys);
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
    if (TOUCH) {
      const { thumb, tilt } = this.hooks.input;
      const busy = done || this.paused || this.waiting;
      this.hopper.hidden = busy || this.clock.hidden || tilt.lean !== null;
      this.thumb.hidden = busy || !thumb?.slid;
      if (thumb?.slid) {
        this.thumb.style.transform = `translate(${thumb.x}px, ${thumb.y}px) translate(-50%, -50%)`;
        (this.thumb.firstChild as HTMLElement).style.transform = `translateX(${thumb.lean * 56}px)`;
      }
    }
    // Both step back once you are under way. The count returns for a moment with every crystal.
    this.clock.classList.toggle('faint', !(t < 4 || this.paused));
    this.sugar.classList.toggle('faint', !(t < 4 || this.paused || now - this.changed < 1.6));
    this.clock.classList.toggle('gone', done);
    this.sugar.classList.toggle('gone', done);
    const show = done && run.phaseTime > 0.9;
    if (show && this.card.hidden) {
      const falls = run.falls.length;
      const again = matchMedia('(pointer: coarse)').matches ? 'Tap to ride again' : 'Hop to ride again';
      const lines = [clockText(t), `${total ? `${run.crystals.size} of ${total} crystals, ` : ''}${falls === 0 ? 'no falls' : falls === 1 ? '1 fall' : `${falls} falls`}`];
      const res = this.hooks.result();
      if (res) {
        const best = res.before === null ? '' : t < res.before ? `Best yet, by ${(res.before - t).toFixed(1)} s` : `Your best is ${clockText(res.before)}`;
        const aim = res.next ? `${res.next.medal[0]!.toUpperCase()}${res.next.medal.slice(1)} is ${clockText(res.next.seconds)}` : '';
        if (best || aim) lines.push([best, aim].filter(Boolean).join('. '));
      }
      this.card.replaceChildren(...(this.hooks.festive ? [make('span', { textContent: 'Merry Christmas!' })] : []), make('strong', {}, [lines[0]!, ...(res?.medal ? [coin(res.medal)] : [])]), ...lines.slice(1).map((l) => make('span', { textContent: l })), make('em', { textContent: again }), ...this.onwards());
    }
    this.card.hidden = !show;
  }
}
