/** Frame times while the bot rides. Usage: node tools/perf.ts [part of a job's name] [sill|lines|chimneys|tea|tower]. Runs one job at a time so they do not disturb each other. Needs `npm run dev`. */
import { cpus } from 'node:os';
import { wait, withChrome } from './chrome.ts';

const level = process.argv[3] ?? 'sill';
const title = { sill: 'level 1', lines: 'level 2', chimneys: 'level 3', tea: 'level 4', tower: 'level 5' }[level] ?? level;
const jobs = [
  { name: `High, WebGPU 2560x1440, ${title}, start to finish`, path: '/?quality=high&fixed&bot=1', size: [2560, 1440], seconds: 0, flags: [] },
  { name: `Uncapped High, WebGPU 2560x1440, ${title}`, path: '/?quality=high&fixed&bot=2', size: [2560, 1440], seconds: 8, flags: ['--disable-frame-rate-limit', '--disable-gpu-vsync'] },
  { name: `High, WebGL 2 1920x1080, ${title}`, path: '/?quality=high&fixed&webgl&bot=1', size: [1920, 1080], seconds: 20, flags: [] },
  { name: `Low settings, WebGPU 1920x1080, ${title}`, path: '/?quality=low&fixed&bot=1', size: [1920, 1080], seconds: 20, flags: [] },
  { name: `Falls, High WebGPU 2560x1440, ${title}`, path: '/?quality=high&fixed', size: [2560, 1440], seconds: 12, flags: [], falls: true },
] as const;
console.log(`${cpus()[0]?.model}, headless Chrome with GPU`);
const pick = process.argv[2];
for (const j of jobs.filter((q) => !pick || q.name.toLowerCase().includes(pick))) {
  await withChrome(async (page) => {
    await page.open(`${j.path}&track=${level}`, j.size[0], j.size[1]);
    // One key press, so the sound is running too, as it is for a player.
    for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, code: 'KeyW', key: 'w' });
    await wait(1500);
    await page.js(`(() => {
      crumbwheel.frames.length = 0; crumbwheel.cost.length = 0;
      window.hitches = [];
      let last = performance.now();
      const watch = () => { const now = performance.now(); if (now - last > 34) hitches.push(Math.round(now - last) + ' ms at ' + crumbwheel.run.rider.s.toFixed(0) + ' m'); last = now; requestAnimationFrame(watch); };
      requestAnimationFrame(watch);
    })()`);
    // Holding D tips the mouse over again and again, once past the rolled-up edge at the start.
    if ('falls' in j) await page.js('(() => { const r = crumbwheel.run; r.lantern = r.track.lanterns.find((l) => l > (r.track.kerbs.at(-1)?.to ?? 0)); r.respawn(); })()');
    if ('falls' in j) await page.send('Input.dispatchKeyEvent', { type: 'keyDown', code: 'KeyD', key: 'd' });
    if (j.seconds) await wait(j.seconds * 1000);
    else while ((await page.js<string>('crumbwheel.run.phase')) !== 'finished') await wait(500);
    const r = await page.js<{ n: number; mean: number; worst: number; top: number; hitches: string[]; cpu: number; draws: number; tris: number; w: number; falls: number }>(`(() => {
      const f = [...crumbwheel.frames].sort((a, b) => b - a), c = crumbwheel.cost, info = crumbwheel.renderer.info.render;
      const avg = (a) => a.reduce((x, y) => x + y, 0) / a.length;
      return { n: f.length, mean: avg(f), worst: avg(f.slice(0, Math.max(1, Math.ceil(f.length / 100)))), top: f[0], hitches, cpu: avg(c), draws: info.drawCalls, tris: info.triangles, w: crumbwheel.canvas.width, falls: crumbwheel.run.falls.length };
    })()`);
    console.log(`${j.name}: ${(1000 / r.mean).toFixed(0)} fps average, ${r.mean.toFixed(1)} ms; worst 1% ${r.worst.toFixed(1)} ms; longest ${r.top.toFixed(0)} ms; ${r.hitches.length ? `hitches: ${r.hitches.join(', ')}` : 'no hitches'}; script ${r.cpu.toFixed(1)} ms; ${r.draws} draws, ${(r.tris / 1000).toFixed(0)}k triangles; ${r.n} frames at ${r.w}px wide; falls ${r.falls}`);
  }, 120, [...j.flags]);
}
process.exit(process.exitCode ?? 0);
