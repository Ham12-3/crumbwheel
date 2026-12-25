/** ?test: a usability session. It keeps notes on this device, asks a few questions, and the tester chooses whether to send them. */
import type { Run } from '../sim/run.ts';
import type { RiderInput } from '../sim/rider.ts';
import type { Hud } from './hud.ts';
import type { Input } from './input.ts';
import { Recorder, report } from './record.ts';
import type { Answers, Session } from './record.ts';

const KEY = 'crumbwheel.test';
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, props: Partial<HTMLElementTagNameMap[K]> = {}, ...children: (Node | string)[]): HTMLElementTagNameMap[K] => {
  const e = Object.assign(document.createElement(tag), props);
  e.append(...children);
  return e;
};
const device = (): string => {
  const ua = navigator.userAgent;
  return /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac/.test(ua) ? 'Mac' : 'Other';
};

const QUESTIONS: { key: 'easy' | 'why' | 'again'; ask: string; options: string[] }[] = [
  { key: 'easy', ask: 'How easy was it to steer?', options: ['Easy', 'OK', 'Hard'] },
  { key: 'why', ask: 'When you fell, did you know why?', options: ['Yes', 'Sometimes', 'No', 'Never fell'] },
  { key: 'again', ask: 'Do you want another go?', options: ['Yes', 'Maybe', 'No'] },
];

export class UserTest {
  private readonly box = el('form', { id: 'test', hidden: true });
  private readonly recorder: Recorder;
  private readonly level: string;
  private readonly hud: Hud;
  private readonly input: Input;
  private readonly next: string | undefined;
  private session: Session;
  private asked = false;

  constructor(level: string, next: string | undefined, run: Run, hud: Hud, input: Input) {
    this.level = level;
    this.next = next;
    this.hud = hud;
    this.input = input;
    this.recorder = new Recorder(level, run);
    this.session = this.load();
    // Typing an answer must not steer the mouse or mute the sound.
    for (const type of ['keydown', 'keyup'] as const) this.box.addEventListener(type, (e) => e.stopPropagation());
    this.box.addEventListener('submit', (e) => e.preventDefault());
    const stop = el('button', { type: 'button', id: 'stop', textContent: 'Stop the test' });
    stop.addEventListener('click', () => {
      hud.pause(false);
      this.recorder.close();
      this.questions();
    });
    document.querySelector('#panel')!.append(stop);
    document.body.append(this.box);
    addEventListener('pagehide', () => {
      this.recorder.close();
      this.save();
    });
  }

  private load(): Session {
    try {
      const kept = JSON.parse(localStorage.getItem(KEY) ?? 'null') as Session | null;
      if (kept?.version === 1) return kept;
    } catch {
      // Start a new session.
    }
    return { version: 1, device: device(), screen: `${innerWidth}x${innerHeight}`, steer: 'keys', rides: [], answers: {} };
  }

  private save(): void {
    this.session.rides.push(...this.recorder.rides.splice(0));
    try {
      localStorage.setItem(KEY, JSON.stringify(this.session));
    } catch {
      // Then this page still has it, for as long as it is open.
    }
  }

  private show(...children: Node[]): void {
    this.hud.waiting = true;
    this.box.replaceChildren(...children);
    this.box.hidden = false;
  }

  /** Before the first ride. Resolves when they agree. */
  intro(): Promise<void> {
    if (this.session.rides.length) return Promise.resolve();
    return new Promise((done) => {
      const go = el('button', { type: 'button', textContent: 'Start' });
      go.addEventListener('click', () => {
        this.box.hidden = true;
        this.hud.waiting = false;
        go.blur();
        done();
      });
      this.show(
        el('strong', { textContent: 'You’re testing the game, not the other way round' }),
        el('p', { textContent: 'Play as you like. There are a few quick questions at the end of each level, or press pause and choose “Stop the test”.' }),
        el('p', { textContent: 'The game notes your times, falls, frame rate and type of device. It stays on this device until you choose to send it.' }),
        go,
      );
    });
  }

  follow(run: Run, keys: RiderInput, elapsed: number): void {
    this.session.steer = this.input.tilt.lean !== null ? 'tilt' : matchMedia('(pointer: coarse)').matches ? 'thumb' : this.input.padSeen ? 'gamepad' : 'keys';
    this.recorder.follow(run, keys, this.hud.paused, elapsed, this.hud.waiting);
    if (run.phase === 'finished' && run.phaseTime > 2.5 && !this.asked) this.questions();
  }

  private questions(): void {
    this.asked = true;
    this.save();
    const words = el('textarea', { rows: 2, maxLength: 400, id: 'words' });
    const send = el('button', { type: 'button', textContent: 'Done', disabled: true });
    const said: Partial<Answers> = {};
    const sets = QUESTIONS.map(({ key, ask, options }) => el('fieldset', {}, el('legend', { textContent: ask }), ...options.map((o) => {
      const radio = el('input', { type: 'radio', name: key, value: o });
      radio.addEventListener('change', () => {
        said[key] = o;
        send.disabled = QUESTIONS.some((q) => !said[q.key]);
      });
      return el('label', {}, radio, o);
    })));
    send.addEventListener('click', () => {
      this.session.answers[this.level] = { ...(said as Answers), words: words.value.trim() };
      this.save();
      this.thanks();
    });
    this.show(...sets, el('label', { htmlFor: 'words', className: 'words', textContent: 'What annoyed you or confused you most?' }), words, send);
  }

  private thanks(): void {
    const text = el('textarea', { rows: 5, readOnly: true, value: report(this.session), ariaLabel: 'Your results' });
    const share = el('button', { type: 'button', textContent: 'share' in navigator ? 'Send my results' : 'Copy my results' });
    share.addEventListener('click', () => void this.give(text, share));
    const more = el('div', { className: 'more' });
    if (this.next) more.append(el('a', { href: this.next, textContent: 'Play the next level' }));
    const over = el('button', { type: 'button', textContent: 'Clear my results' });
    over.addEventListener('click', () => {
      localStorage.removeItem(KEY);
      this.session = this.load();
      this.show(el('strong', { textContent: 'Cleared. Thank you for playing.' }));
    });
    more.append(over);
    this.show(el('strong', { textContent: 'Thank you' }), el('p', { textContent: 'Send this to whoever asked you to test. This is everything that was noted.' }), text, share, more);
  }

  private async give(text: HTMLTextAreaElement, button: HTMLButtonElement): Promise<void> {
    const canShare = typeof (navigator as Partial<Navigator>).share === 'function';
    try {
      if (canShare) await navigator.share({ text: text.value });
      else await navigator.clipboard.writeText(text.value);
      button.textContent = canShare ? 'Sent' : 'Copied. Paste it into a message';
    } catch (e) {
      // Closing the share sheet is not a failure.
      if ((e as Error).name === 'AbortError') return;
      text.select();
      button.textContent = 'Copy the text above by hand';
    }
  }
}
