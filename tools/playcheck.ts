/** Plays the real page with real key, touch and gamepad events. Needs `npm run dev` running. */
import { wait, withChrome } from './chrome.ts';
import type { Page } from './chrome.ts';

let failed = 0;
const check = (name: string, ok: boolean, detail: unknown): void => {
  if (!ok) failed++;
  console.log(`${ok ? 'pass' : 'FAIL'}  ${name}  (${typeof detail === 'number' ? detail.toFixed(2) : String(detail)})`);
};
const key = (p: Page, type: 'keyDown' | 'keyUp', code: string): Promise<unknown> => p.send('Input.dispatchKeyEvent', { type, code, key: code });
const rider = <T = number>(p: Page, field: string): Promise<T> => p.js<T>(`crumbwheel.run.rider.${field}`);

async function keyboard(p: Page, flag: string): Promise<void> {
  await p.open(`/?track=m1&${flag}`, 1280, 720);
  const label = flag ? 'WebGL' : 'WebGPU';
  const backend = await p.js<string>('crumbwheel.renderer.backend.constructor.name');
  check(`${label}: right renderer`, backend === (flag ? 'WebGLBackend' : 'WebGPUBackend'), backend);
  const s0 = await rider(p, 's');
  for (let i = 0; i < 40 && (await rider(p, 's')) < s0 + 1; i++) await wait(50);
  check(`${label}: rolls without pressing anything`, (await rider(p, 's')) >= s0 + 1, await rider(p, 's'));
  await key(p, 'keyDown', 'KeyD');
  await wait(300);
  const right = await rider(p, 'phi');
  await key(p, 'keyUp', 'KeyD');
  check(`${label}: D leans right`, right > 0.1, right);
  await p.js('crumbwheel.run.respawn()');
  await key(p, 'keyDown', 'ArrowLeft');
  await wait(300);
  const left = await rider(p, 'phi');
  await key(p, 'keyUp', 'ArrowLeft');
  check(`${label}: left arrow leans left`, left < -0.1, left);
  await p.js('crumbwheel.run.respawn()');
  await wait(100);
  await key(p, 'keyDown', 'Space');
  await wait(250);
  await key(p, 'keyUp', 'Space');
  check(`${label}: Space hops`, (await rider(p, 'y')) > 0.3, await rider(p, 'y'));
  await key(p, 'keyDown', 'KeyS');
  await wait(1700);
  check(`${label}: S brakes to a stop`, (await rider(p, 'v')) < 0.05, await rider(p, 'v'));
  await key(p, 'keyUp', 'KeyS');
  await key(p, 'keyDown', 'KeyR');
  await key(p, 'keyUp', 'KeyR');
  await wait(60);
  check(`${label}: R goes back to the lantern`, (await rider(p, 's')) < 2.5, await rider(p, 's'));
  await key(p, 'keyDown', 'KeyD');
  await p.js('new Promise(r => { const t = setInterval(() => crumbwheel.run.phase === "down" && (clearInterval(t), r()), 5) })');
  await key(p, 'keyUp', 'KeyD');
  const back = await p.js<number>('new Promise(r => { const t0 = performance.now(); const t = setInterval(() => crumbwheel.run.phase === "riding" && (clearInterval(t), r((performance.now() - t0) / 1000)), 2) })');
  check(`${label}: rolling again in under 0.8 s, real clock`, back < 0.8, back);
}

const errors: string[] = [];
await Promise.all([
  ...['', 'webgl'].map((flag) =>
    withChrome(async (p) => {
      await keyboard(p, flag);
      errors.push(...p.errors);
    }),
  ),
  withChrome(async (p) => {
    await p.open('/?track=m1&touch', 844, 390, true);
    const touch = (type: string, points: { x: number; y: number; id: number }[]): Promise<unknown> => p.send('Input.dispatchTouchEvent', { type, touchPoints: points });
    await touch('touchStart', [{ x: 150, y: 250, id: 1 }]);
    await touch('touchMove', [{ x: 200, y: 250, id: 1 }]);
    await wait(250);
    const lean = await rider(p, 'phi');
    check('touch: dragging the left thumb leans right', lean > 0.08, lean);
    await touch('touchStart', [{ x: 200, y: 250, id: 1 }, { x: 700, y: 200, id: 2 }]);
    await wait(150);
    check('touch: tapping the right side hops while the thumb is down', await rider<boolean>(p, 'hopped'), await rider(p, 'y'));
    await touch('touchEnd', []);

    await p.open('/?track=m1&pad', 1280, 720);
    await p.js('window.pad = { connected: true, axes: [-0.8, 0], buttons: Array.from({ length: 16 }, () => ({ pressed: false, value: 0 })) }; navigator.getGamepads = () => [window.pad]');
    await wait(300);
    const padLean = await rider(p, 'phi');
    check('gamepad (simulated): stick left leans left', padLean < -0.08, padLean);
    await p.js('window.pad.axes[0] = 0; window.pad.buttons[0] = { pressed: true, value: 1 }');
    await wait(120);
    check('gamepad (simulated): A hops', await rider<boolean>(p, 'hopped'), await rider(p, 'y'));

    await p.open('/?track=m1&panel', 1280, 720);
    await key(p, 'keyDown', 'Backquote');
    await wait(100);
    check('backtick opens the debug panel', !(await p.js<boolean>('document.querySelector("#debug").hidden')), 'open');
    const edited = await p.js<number>(`(() => {
      const box = document.querySelector('#debug input[type=number][aria-label=cruise]');
      box.value = '6.5';
      box.dispatchEvent(new Event('input'));
      return crumbwheel.tuning.speed.cruise;
    })()`);
    await wait(2500);
    const faster = await rider(p, 'v');
    check('debug panel changes the ride at once', faster > 5.5, faster);
    check('debug panel edits the live number', edited === 6.5, edited);
    errors.push(...p.errors);
  }),
]);
check('no errors or warnings in the console', errors.length === 0, [...new Set(errors)].join(' | ') || 'clean');
if (failed) process.exitCode = 1;
