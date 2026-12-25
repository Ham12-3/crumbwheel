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
    // Level 1: the counters, the sound, the pause panel and the finish.
    await p.open('/?sound', 1280, 720);
    const sound = (): Promise<{ context: string; playing: boolean }> => p.js('crumbwheel.sound.state');
    check('no sound before the first key', (await sound()).context === 'none', (await sound()).context);
    await key(p, 'keyDown', 'KeyW');
    await key(p, 'keyUp', 'KeyW');
    for (let i = 0; i < 60 && !(await sound()).playing; i++) await wait(50);
    check('the first key starts the sound', (await sound()).playing && (await sound()).context === 'running', JSON.stringify(await sound()));
    await p.js('crumbwheel.setBot(1)');
    await p.js('crumbwheel.run.restart()');
    await wait(1800);
    const shown = await p.js<string>('document.querySelector("#sugar").textContent');
    check('picking up a crystal shows in the corner', Number(shown) >= 1 && Number(shown) === (await p.js('crumbwheel.run.crystals.size')), shown);
    await key(p, 'keyDown', 'Escape');
    await key(p, 'keyUp', 'Escape');
    await wait(100);
    const t0 = await p.js<number>('crumbwheel.run.time');
    await wait(400);
    check('Esc pauses the ride', (await p.js<number>('crumbwheel.run.time')) === t0 && !(await p.js<boolean>('document.querySelector("#panel").hidden')), t0);
    check('pausing holds the sound', (await sound()).context === 'suspended', (await sound()).context);
    await p.js('(() => { const i = document.querySelector("[data-volume=music]"); i.value = "0.25"; i.dispatchEvent(new Event("input")); })()');
    await key(p, 'keyDown', 'KeyM');
    await key(p, 'keyUp', 'KeyM');
    const kept = await p.js<{ music: number; muted: boolean }>('JSON.parse(localStorage.getItem("crumbwheel.sound"))');
    check('volume and mute are remembered', kept.music === 0.25 && kept.muted, JSON.stringify(kept));
    await key(p, 'keyDown', 'Escape');
    await key(p, 'keyUp', 'Escape');
    await wait(300);
    check('Esc again carries on', (await p.js<number>('crumbwheel.run.time')) > t0 && (await sound()).context === 'running', await p.js<number>('crumbwheel.run.time'));
    // Jump to the last lantern, let the bot bring it home, then hand the keys back.
    await p.js('(() => { const r = crumbwheel.run; r.lantern = r.track.lanterns.at(-1); r.respawn(); })()');
    for (let i = 0; i < 300 && (await p.js('crumbwheel.run.phase')) !== 'finished'; i++) await wait(50);
    await p.js('crumbwheel.setBot(null)');
    await wait(3500);
    const card = await p.js<string>('document.querySelector("#card").innerText');
    check('the finish shows time, crystals and falls, and waits', card.includes('of 50') && /falls?/i.test(card) && (await p.js('crumbwheel.run.phase')) === 'finished', card.replaceAll('\n', ' / '));
    const upright = await rider(p, 'phi');
    check('the mouse is still standing after the finish', Math.abs(upright) < 0.1, upright);
    await key(p, 'keyDown', 'Space');
    await key(p, 'keyUp', 'Space');
    await wait(200);
    check('a hop rides again from the start', (await p.js('crumbwheel.run.phase')) === 'riding' && (await rider(p, 's')) < 4 && (await p.js<number>('crumbwheel.run.crystals.size')) <= 1, await rider(p, 's'));
    errors.push(...p.errors);
  }),
  withChrome(async (p) => {
    // Levels 2 and 3: getting there, the gull's bite and the fresh biscuit.
    await p.open('/?track=lines', 1280, 720);
    await key(p, 'keyDown', 'Escape');
    await key(p, 'keyUp', 'Escape');
    await wait(100);
    const links = await p.js<string[]>('[...document.querySelectorAll("#panel nav a")].map((a) => a.textContent + (a.hasAttribute("aria-current") ? " (here)" : ""))');
    check('the pause panel lists the levels and marks this one', links.length === 3 && links[1]!.endsWith('(here)'), links.join(', '));
    await key(p, 'keyDown', 'Escape');
    await key(p, 'keyUp', 'Escape');
    await p.js('(() => { const r = crumbwheel.run; r.lantern = r.track.lanterns.at(-1); r.respawn(); crumbwheel.setBot(1); })()');
    for (let i = 0; i < 400 && (await p.js('crumbwheel.run.phase')) !== 'finished'; i++) await wait(50);
    await wait(3000);
    const next = await p.js<string>('document.querySelector("#card a")?.textContent ?? "none"');
    check('finishing level 2 offers level 3', /Chimney row/.test(next), next);
    await key(p, 'keyDown', 'Enter');
    await key(p, 'keyUp', 'Enter');
    let there = '';
    for (let i = 0; i < 200 && !there.includes('chimneys'); i++) {
      await wait(100);
      there = await p.js<string>('typeof crumbwheel === "undefined" ? "" : location.search').catch(() => '');
    }
    check('Enter goes on to level 3', there.includes('track=chimneys'), there);
    await p.open('/?track=chimneys', 1280, 720);
    // Ride straight on under the first gull, then reach the next lantern.
    await p.js('(() => { const c = crumbwheel, r = c.run; c.setBot(1); r.rider.bites.push({ at: 1, half: 0.22 }); })()');
    const bites = await p.js<number>('crumbwheel.run.rider.bites.length');
    for (let i = 0; i < 400 && (await p.js<number>('crumbwheel.run.fresh')) < 1; i++) await wait(50);
    check('a lantern swaps a bitten biscuit for a fresh one', bites === 1 && (await p.js<number>('crumbwheel.run.rider.bites.length')) === 0, await p.js<number>('crumbwheel.run.fresh'));
    errors.push(...p.errors);
  }),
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
