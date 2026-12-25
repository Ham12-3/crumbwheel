/** Plays the real page with real key, touch and gamepad events. Needs `npm run dev` running. Usage: node tools/playcheck.ts [keys|webgl|sill|levels|touch|tilt] */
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

/** Fingers and tilting for one page. */
function hands(p: Page) {
  const touch = (type: string, points: { x: number; y: number; id: number }[]): Promise<unknown> => p.send('Input.dispatchTouchEvent', { type, touchPoints: points });
  const press = async (name: string): Promise<void> => {
    const at = await p.js<{ x: number; y: number } | null>(`(() => { const b = [...document.querySelectorAll('button')].find((q) => q.textContent === ${JSON.stringify(name)} && q.offsetParent !== null || q.id === ${JSON.stringify(name)} && !q.hidden); if (!b) return null; const r = b.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; })()`);
    if (!at) throw new Error(`no button called ${name}`);
    await touch('touchStart', [{ ...at, id: 5 }]);
    await touch('touchEnd', []);
  };
  const tiltTo = (beta: number, gamma: number): Promise<unknown> => p.send('DeviceOrientation.setDeviceOrientationOverride', { alpha: 0, beta, gamma });
  /** Upright again, so each check starts clean. */
  const upright = async (): Promise<void> => { await p.js('crumbwheel.run.respawn()'); await wait(350); };
  return { touch, press, tiltTo, upright };
}

/**
 * A returning visitor, tilting, a gamepad and the debug panel. In a browser of its own: after many made-up touches
 * Chrome stops passing them on to any page, even a freshly loaded one, and the tap below never arrives.
 */
async function returning(p: Page): Promise<void> {
  const { touch, press, tiltTo, upright } = hands(p);
  await p.open('/?track=m1&touch=1', 844, 390, true);
  await p.js('localStorage.clear(); localStorage.setItem("crumbwheel.steer", "slide")');
  // Next visit it remembers. Then over to tilt from the pause panel.
  await p.open('/?track=m1&touch=2', 844, 390, true);
  await wait(300);
  check('phone: next time it starts at once', (await rider(p, 's')) > 1.2 && (await p.js<boolean>('document.querySelector("#start").hidden')), await rider(p, 's'));
  await p.js('localStorage.removeItem("crumbwheel.steer")');
  await p.open('/?track=m1&touch=3', 390, 844, true);
  await press('Tilt the phone');
  await wait(1500);
  check('tilt: a phone with no tilt says so and offers the thumb', /isn’t sharing/.test(await p.js<string>('document.querySelector("#start").textContent')), 'offered');
  await tiltTo(45, 0);
  await press('Try tilt again');
  await wait(500);
  check('tilt: riding, and the Hop button makes way', (await p.js<boolean>('document.querySelector("#start").hidden && document.querySelector("#hop").hidden')) && (await rider(p, 's')) > 1, await rider(p, 's'));
  await tiltTo(45, 14);
  await wait(400);
  const right = await rider(p, 'phi');
  check('tilt: right edge down leans right', right > 0.05, right);
  await tiltTo(45, 0);
  await upright();
  await tiltTo(45, -14);
  await wait(300);
  const left = await rider(p, 'phi');
  check('tilt: left edge down leans left', left < -0.05, left);
  await tiltTo(45, 0);
  await wait(200);
  const level = await p.js<number>('crumbwheel.input.tilt.lean');
  check('tilt: level again steers straight, from a single reading', Math.abs(level) < 0.01, level);
  await upright();
  await touch('touchStart', [{ x: 200, y: 400, id: 1 }]);
  let hopped = false;
  for (let i = 0; i < 30 && !hopped; i++) {
    await wait(20);
    hopped = await rider<boolean>(p, 'hopped');
  }
  check('tilt: any touch hops', hopped, await rider(p, 'y'));
  await touch('touchEnd', []);
  await p.send('DeviceOrientation.clearDeviceOrientationOverride');
  await p.js('localStorage.removeItem("crumbwheel.steer")');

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
}

async function onwards(p: Page): Promise<void> {
  // Finishing level 3 leads to level 4.
  await p.open('/?track=chimneys&ways', 1280, 720);
  await p.js('(() => { const r = crumbwheel.run; r.lantern = r.track.lanterns.at(-1); r.respawn(); crumbwheel.setBot(1); })()');
  for (let i = 0; i < 400 && (await p.js('crumbwheel.run.phase')) !== 'finished'; i++) await wait(50);
  await wait(3000);
  const on = await p.js<string>('document.querySelector("#card a")?.textContent ?? "none"');
  check('finishing level 3 offers level 4', /Tea on the roof/.test(on), on);
}

const errors: string[] = [];
const only = process.argv[2];
/** One browser of checks, skipped when another group was asked for. */
const group = (name: string, run: (p: Page) => Promise<void>): Promise<void> => (only && only !== name ? Promise.resolve() : withChrome(run));
await Promise.all([
  ...['', 'webgl'].map((flag) =>
    group(flag || 'keys', async (p) => {
      await keyboard(p, flag);
      if (!flag) await onwards(p);
      errors.push(...p.errors);
    }).then(() => (flag ? group('tilt', async (p) => {
      await returning(p);
      errors.push(...p.errors);
    }) : undefined)),
  ),
  group('sill', async (p) => {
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
  group('levels', async (p) => {
    // Levels 2 to 4: getting there, the gull's bite and the fresh biscuit.
    await p.open('/?track=lines', 1280, 720);
    await key(p, 'keyDown', 'Escape');
    await key(p, 'keyUp', 'Escape');
    await wait(100);
    const links = await p.js<string[]>('[...document.querySelectorAll("#panel nav a")].map((a) => a.textContent + (a.hasAttribute("aria-current") ? " (here)" : ""))');
    check('the pause panel lists the levels and marks this one', links.length === 5 && links[1]!.endsWith('(here)'), links.join(', '));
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
    // Level 4: a saucer turns you, a pool soaks the biscuit, a pot pours in its own time.
    await p.open('/?track=tea', 1280, 720);
    const tea = await p.js<{ turned: number; wet: number; streams: number }>(`(async () => {
      const c = crumbwheel, r = c.run, wait = (ms) => new Promise((q) => setTimeout(q, ms));
      const q = r.track.saucers[0], pool = r.track.puddles[0];
      const plates = c.service.group.children.filter((o) => o.isMesh && Math.abs(o.position.x - r.track.at(q.s).x) < 0.01);
      const was = plates[0].rotation.y;
      await wait(500);
      const turned = plates[0].rotation.y - was;
      c.stage(pool.s - 0.6, { e: pool.e });
      await wait(400);
      const wet = r.rider.soggy;
      const pour = r.track.pours[0];
      c.stage(pour.s - 12);
      r.hazards.clock = (3.6 - pour.phase) * pour.period;
      await wait(120);
      const streams = c.service.streams();
      return { turned, wet, streams };
    })()`);
    check('level 4: saucers turn', Math.abs(tea.turned) > 0.1, tea.turned);
    check('level 4: a pool soaks the biscuit', tea.wet > 0.05, tea.wet);
    check('level 4: the pot pours when it should', tea.streams >= 1, tea.streams);
    // Level 5: the hand on screen lies where the simulation says it does, and the sun climbs.
    await p.open('/?track=tower', 1280, 720);
    const clock = await p.js<{ still: number; upright: number; low: number; high: number }>(`(async () => {
      const c = crumbwheel, r = c.run, h = r.track.hands[0];
      const pause = (ms) => new Promise((q) => setTimeout(q, ms));
      const drawn = () => Math.abs(Math.sin(c.clockwork.group.children[0].children[0].rotation.z));
      const at = async (t) => { r.hazards.clock = (3 - h.phase) * h.period + t; await pause(60); return drawn(); };
      const still = await at(1), upright = await at(h.period - 1.05);
      const low = c.light.sun.position.y - c.light.sun.target.position.y;
      r.lantern = r.track.lanterns.at(-1); r.respawn(); r.time = 0; await pause(200);
      const high = c.light.sun.position.y - c.light.sun.target.position.y;
      return { still, upright, low, high };
    })()`);
    await p.js(`(() => { const c = crumbwheel; c.setBot(null); c.run.restart(); c.stage(c.run.track.hands[0].s - 20); })()`);
    await wait(250);
    const said = await p.js<string>('document.querySelector("#hint").hidden ? "nothing" : document.querySelector("#hint").textContent');
    await key(p, 'keyDown', 'ArrowDown');
    await wait(250);
    await key(p, 'keyUp', 'ArrowDown');
    check('level 5: says how to slow down before the first hand, until you do', /slows you down/.test(said) && await p.js<boolean>('!/slows/.test(document.querySelector("#hint").textContent) || document.querySelector("#hint").hidden'), said);
    check('level 5: a clock hand lies flat, then stands up', clock.still < 0.05 && clock.upright > 0.9, `${clock.still.toFixed(2)}, ${clock.upright.toFixed(2)}`);
    check('level 5: the sun is higher at the top', clock.high > clock.low * 1.5, `${clock.low.toFixed(1)} to ${clock.high.toFixed(1)}`);
    errors.push(...p.errors);
  }),
  group('touch', async (p) => {
    await p.open('/?track=m1&touch', 844, 390, true);
    const { touch, press, upright } = hands(p);
    const s0 = await rider(p, 's');
    await wait(300);
    check('phone: the ride waits until you choose how to steer', (await rider(p, 's')) === s0 && !(await p.js<boolean>('document.querySelector("#start").hidden')), s0);
    await press('Slide a thumb');
    await wait(200);
    await touch('touchStart', [{ x: 150, y: 250, id: 1 }]);
    await touch('touchMove', [{ x: 200, y: 250, id: 1 }]);
    await wait(250);
    const lean = await rider(p, 'phi');
    check('touch: sliding a thumb leans right', lean > 0.08, lean);
    await touch('touchStart', [{ x: 200, y: 250, id: 1 }, { x: 700, y: 200, id: 2 }]);
    await wait(150);
    check('touch: tapping the right side hops while the thumb is down', await rider<boolean>(p, 'hopped'), await rider(p, 'y'));
    await touch('touchEnd', []);
    await upright();
    await touch('touchStart', [{ x: 640, y: 200, id: 1 }]);
    await touch('touchMove', [{ x: 590, y: 200, id: 1 }]);
    await wait(300);
    const other = await rider(p, 'phi');
    check('touch: the right thumb steers too, and does not hop', other < -0.05 && !(await rider<boolean>(p, 'hopped')), other);
    await touch('touchEnd', []);
    await upright();
    await touch('touchStart', [{ x: 300, y: 200, id: 1 }]);
    await touch('touchEnd', []);
    await wait(120);
    check('touch: a quick tap hops', await rider<boolean>(p, 'hopped'), await rider(p, 'y'));
    await upright();
    await press('hop');
    await wait(120);
    check('touch: the Hop button hops', await rider<boolean>(p, 'hopped'), await rider(p, 'y'));
    // A phone has no brake: the mouse eases off by itself when the clock hand ahead is about to turn.
    await p.open('/?track=tower&touch', 844, 390, true);
    const eased = await p.js<{ slowest: number; falls: number; past: boolean }>(`(async () => {
      const c = crumbwheel, r = c.run, h = r.track.hands[0];
      c.stage(h.s - 14); r.hazards.clock = (3 - h.phase) * h.period + h.period - 3.4;
      let slowest = 9;
      for (let i = 0; i < 260 && r.rider.s < h.s + h.r + 1 && !r.falls.length; i++) { await new Promise((q) => setTimeout(q, 60)); slowest = Math.min(slowest, r.rider.v); }
      return { slowest, falls: r.falls.length, past: r.rider.s > h.s + h.r };
    })()`);
    check('phone: the mouse slows by itself for a clock hand', eased.slowest < 4.4, `${eased.slowest.toFixed(1)} m/s, ${eased.past ? 'and got across' : 'fell before crossing'}`);
    // The usability test, from its first words to the text a tester sends.
    await p.js('localStorage.clear()');
    await p.open('/?test&track=sill', 390, 844, true);
    await wait(300);
    const early = await rider(p, 's');
    await press('Start');
    await press('Slide a thumb');
    await wait(1500);
    check('test: the ride waits for Start, then the usual question, then rides', early < 1.1 && (await rider(p, 's')) > 2, await rider(p, 's'));
    check('hint: a newcomer is told how to lean', /thumb/.test(await p.js<string>('document.querySelector("#hint").textContent')), 'shown');
    await wait(1000);
    await p.js('document.querySelector("#pause").click()');
    await wait(200);
    await press('Stop the test');
    await wait(200);
    await p.js(`for (const v of ['OK', 'Never fell', 'Maybe']) document.querySelector('#test input[value="' + v + '"]').click()`);
    await press('Done');
    const sent = await p.js<string>('document.querySelector("#test textarea").value');
    const data = JSON.parse(sent.split('DATA ')[1]!) as { steer: string; rides: { pauses: number }[]; answers: { sill: { again: string } } };
    check('test: the results hold the ride and the answers, and no address or name', data.steer === 'thumb' && data.rides.length === 1 && data.rides[0]!.pauses === 1 && data.answers.sill.again === 'Maybe' && !/http|Mozilla/.test(sent), sent.split('\n')[2]);
    errors.push(...p.errors);
  }),
]);
check('no errors or warnings in the console', errors.length === 0, [...new Set(errors)].join(' | ') || 'clean');
process.exit(failed ? 1 : 0);
