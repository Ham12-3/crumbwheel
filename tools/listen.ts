/**
 * Renders the sound of a whole ride to files, so it can be measured and listened to. Needs `npm run dev`.
 * The bot rides, with two falls on purpose. Usage: node tools/listen.ts <outdir> [sill|lines|chimneys|tea|tower]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { withChrome } from './chrome.ts';

const out = process.argv[2] ?? 'evidence/m3/sound';
const level = process.argv[3] ?? 'sill';
mkdirSync(out, { recursive: true });
await Promise.all(['all', 'effects', 'world', 'music'].map((only) => withChrome(async (page) => {
  await page.open('/?track=m1&shot=start', 320, 180);
  const info = await page.js<{ seconds: number; events: string[] }>(`(async () => {
    crumbwheel.renderer.setAnimationLoop(null);
    const [{ Player }, { makeBank }, { Run }, { Bot }, { TRACKS }] = await Promise.all(['/src/audio/player.ts', '/src/audio/sound.ts', '/src/sim/run.ts', '/src/sim/bot.ts', '/src/sim/tracks.ts'].map((u) => import(u)));
    const seconds = ${level === 'sill' ? 110 : 130}, ctx = new OfflineAudioContext(2, seconds * 44100, 44100);
    const player = new Player(ctx, await makeBank());
    const volume = { effects: 0.8, world: 0.7, music: 0.6 };
    for (const k in volume) player.buses[k].gain.value = ${JSON.stringify(only)} === 'all' || k === ${JSON.stringify(only)} ? volume[k] ** 2 * 2 : 0;
    const run = new Run(TRACKS[${JSON.stringify(level)}]()), bot = new Bot(3, { greedy: true, ...(${level !== 'sill'} ? { novice: true } : {}) }), events = [];
    let visits = 0, bites = 0, snaps = 0, falls = 0, lamp = run.lantern;
    const push = [[20, 21.6], [48, 49.6]];
    const frame = (t) => {
      for (let i = 0; i < 2; i++) {
        const keys = bot.next(run);
        // Two falls on purpose: hold the lean until the mouse goes over.
        const forced = push.find((p) => t > p[0] && t < p[1]);
        run.step(forced ? { lean: 1, throttle: 0, hop: false } : keys);
      }
      if (run.falls.length > falls) { falls++; events.push('fall ' + t.toFixed(1)); }
      if (run.lantern > lamp) { lamp = run.lantern; events.push('lantern ' + t.toFixed(1)); }
      const g = run.hazards.gull;
      if (g.visits > visits) { visits = g.visits; events.push('gull ' + t.toFixed(1)); }
      if (run.rider.bites.length > bites) events.push('bite ' + t.toFixed(1));
      bites = run.rider.bites.length;
      if (run.hazards.snapped > snaps) events.push('snap ' + t.toFixed(1));
      snaps = run.hazards.snapped;
      if (run.phase === 'finished' && !events.at(-1).startsWith('finish')) events.push('finish ' + t.toFixed(1));
      player.follow(run, t);
    };
    frame(0);
    for (let k = 1; k < seconds * 60; k++) ctx.suspend(k / 60).then(() => { frame(ctx.currentTime); ctx.resume(); });
    const b = await ctx.startRendering();
    const pcm = new Int16Array(b.length * 2);
    for (let c = 0; c < 2; c++) { const d = b.getChannelData(c); for (let i = 0; i < d.length; i++) pcm[i * 2 + c] = Math.max(-1, Math.min(1, d[i])) * 32767; }
    window.pcm = new Uint8Array(pcm.buffer);
    return { seconds, events };
  })()`);
  const parts: Buffer[] = [];
  const size = await page.js<number>('pcm.length');
  const step = 3_000_000;
  for (let i = 0; i < size; i += step) parts.push(Buffer.from(await page.js<string>(`(() => { const p = pcm.subarray(${i}, ${i + step}); let s = ''; for (let k = 0; k < p.length; k += 30000) s += String.fromCharCode(...p.subarray(k, k + 30000)); return btoa(s); })()`), 'base64'));
  const raw = join(out, `${only}.pcm`);
  writeFileSync(raw, Buffer.concat(parts));
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 's16le', '-ar', '44100', '-ac', '2', '-i', raw, join(out, `${only}.wav`)]);
  if (only === 'all') console.log(info.events.join(', '));
}, 110)));
for (const only of ['all', 'effects', 'world', 'music']) {
  const text = execFileSync('sh', ['-c', `ffmpeg -hide_banner -nostats -i '${join(out, `${only}.wav`)}' -af ebur128=peak=true -f null - 2>&1 | tail -14`], { encoding: 'utf8' });
  const n = (k: string): string => new RegExp(`${k}:\\s+(-?[\\d.]+)`).exec(text)?.[1] ?? '?';
  console.log(`${only.padEnd(8)} loudness ${n('I')} LUFS, range ${n('LRA')} LU, true peak ${n('Peak')} dBFS`);
}
process.exit(process.exitCode ?? 0);
