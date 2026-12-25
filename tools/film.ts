/**
 * Films the one-minute Christmas video from the real game, frame by frame. Needs `npm run dev`. Square, or 16:9 with WIDE=1.
 * Usage: node tools/film.ts <outdir> [stills] [shot ...]. `tools/film-score.ts` makes the music and `film-cut.sh` joins it all.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { wait, withChrome } from './chrome.ts';

export const LINK = 'crumbwheel.vercel.app';
/** One bar of the carol. Every cut falls on one. */
export const BAR = 1.2;
const WIDTH = process.env.WIDE ? 1920 : 1080;
type V3 = [number, number, number];
interface Shot { bars: number; level: 'sill' | 'lines' | 'chimneys'; from: number; caption?: string; title?: 'open' | 'end'; bite?: boolean; topple?: number; still?: number; phone?: boolean; cam?: [V3, V3, number, V3, V3, number] }
/** `from` is seconds into the bot's ride. `still` keeps the camera by one place on the road. `cam` is where the camera starts and ends: place, target (forward, up, right of the mouse) and lens. */
export const SHOTS: Record<string, Shot> = {
  a_open: { bars: 4, level: 'sill', from: 0.2, title: 'open' },
  b_mouse: { bars: 4, level: 'sill', from: 7.2, caption: 'A mouse, a biscuit and a road made of waffle', cam: [[2.9, 1.7, -2.1], [0, 1.25, 0], 40, [2.2, 1.6, -2.6], [0, 1.25, 0], 38] },
  c_lean: { bars: 4, level: 'sill', from: 12.2, caption: 'Lean to stay on' },
  d_santa: { bars: 3, level: 'sill', from: 21.4, still: 91, cam: [[30, 6, 13], [52, 4.6, 27], 38, [33, 5.8, 14.6], [52, 4.6, 27], 34] },
  e_hop: { bars: 4, level: 'sill', from: 42, caption: 'Hop the gaps' },
  f_fall: { bars: 4, level: 'sill', from: 57, topple: 0.7, caption: 'Fall off, and try again' },
  g_wafer: { bars: 4, level: 'lines', from: 12.3, caption: 'Keep rolling: the wafers crack', cam: [[5.4, 2.5, 2.4], [-1.6, 0.7, 0], 56, [4.6, 2.9, 2.0], [-2.4, 0.5, 0], 58] },
  h_spoons: { bars: 3, level: 'lines', from: 28.8, caption: 'Mind the spoons' },
  i_gull: { bars: 5, level: 'chimneys', from: 12.9, bite: true, caption: 'Watch out for the gull', cam: [[-4.6, 2.3, 3.0], [3, 2.4, -1.6], 60, [-2.2, 1.7, 3.9], [0.7, 1.0, 0], 54] },
  j_wind: { bars: 4, level: 'chimneys', from: 29.2, caption: process.env.WIDE ? 'On a phone, just tilt to steer' : 'Lean into the wind', phone: !!process.env.WIDE },
  k_home: { bars: 3, level: 'sill', from: 78.4 },
  l_end: { bars: 8, level: 'sill', from: 84.6, title: 'end', cam: [[-3.9, 2.35, 1.5], [4, 1.75, 0.1], 56, [-3.5, 2.3, 1.3], [4, 1.75, 0.1], 50] },
};

const PAGE = String.raw`async (shot, bar, link, stills, marks, W) => {
  const c = crumbwheel, { run, track } = c;
  const [{ Bot }, { Run }, { TRACKS }, { Player }, { makeBank }] = await Promise.all(['/src/sim/bot.ts', '/src/sim/run.ts', '/src/sim/tracks.ts', '/src/audio/player.ts', '/src/audio/sound.ts'].map((u) => import(u)));
  c.renderer.setAnimationLoop(null);
  c.hud.hide();
  await new Promise((r) => setTimeout(r, 100));
  // The page's clock is turned by hand, so lights, snow and waving arms move at the film's speed.
  let clock = performance.now();
  performance.now = () => clock;
  const seconds = shot.bars * bar, frames = Math.round(seconds * 60), lead = 180;
  const rider = () => {
    const bot = new Bot(3, { greedy: true });
    return (r, n) => {
      const t = n / 120 - shot.from;
      if (shot.bite && r.hazards.gull.phase !== 'away') { bot.aside = null; bot.duckVisit = r.hazards.gull.visits; }
      const k = bot.next(r);
      if (shot.bite && r.hazards.gull.phase !== 'away' && !r.hazards.gull.hit) k.hop = false;
      return shot.topple !== undefined && t > shot.topple && r.falls.length === 0 ? { lean: 1, throttle: 0, hop: false } : k;
    };
  };
  const first = Math.max(0, Math.round(shot.from * 60) - lead);

  // --- The sound of the same ride.
  let pcm = null;
  if (!stills) {
    const ride = new Run(TRACKS[shot.level]()), keys = rider();
    let n = 0;
    for (; n < Math.round(shot.from * 60) * 2; n++) ride.step(keys(ride, n));
    const ctx = new OfflineAudioContext(2, Math.round(seconds * 44100), 44100), player = new Player(ctx, await makeBank());
    player.buses.effects.gain.value = 0.8 ** 2 * 2; player.buses.world.gain.value = 0.7 ** 2 * 2; player.buses.music.gain.value = 0;
    const step = (t) => { for (let i = 0; i < 2; i++, n++) ride.step(keys(ride, n)); player.follow(ride, t); };
    step(0);
    for (let k = 1; k < frames; k++) ctx.suspend(k / 60).then(() => { step(ctx.currentTime); ctx.resume(); });
    const b = await ctx.startRendering();
    pcm = new Float32Array(b.length * 2);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < d.length; i++) pcm[i * 2 + ch] = d[i]; }
  }

  // --- The picture.
  const keys = rider();
  let n = 0;
  const go = (show) => {
    for (let i = 0; i < 2; i++, n++) c.tick(keys(run, n));
    if (show) { clock += 1000 / 60; c.present(1, 1 / 60); }
  };
  for (let k = 0; k < first; k++) go(false);
  for (let k = first; k < Math.round(shot.from * 60); k++) go(true);
  const out = Object.assign(document.createElement('canvas'), { width: W, height: 1080 }), g = out.getContext('2d');
  const mix = (a, b, t) => a + (b - a) * t, soft = (t) => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
  const aim = (u) => {
    if (!shot.cam) return;
    const [p0, q0, f0, p1, q1, f1] = shot.cam, cam = c.view.camera, r = run.rider, at = track.at(shot.still ?? r.s), e = shot.still || shot.title ? 0 : r.e;
    const w = (a, b) => { const [f, y, z] = [0, 1, 2].map((i) => mix(a[i], b[i], soft(u))); const h = at.heading; return [at.x + Math.cos(h) * f - Math.sin(h) * (z + e), at.y + y, at.z + Math.sin(h) * f + Math.cos(h) * (z + e)]; };
    cam.up.set(0, 1, 0); cam.position.set(...w(p0, p1)); cam.lookAt(...w(q0, q1)); cam.fov = mix(f0, f1, soft(u)); cam.updateProjectionMatrix();
  };
  const INK = '#2b2320', CREAM = '#f7f0e6', RED = '#a01c1f';
  const card = (text, y, size, shown) => {
    g.save(); g.globalAlpha = shown; g.translate(W / 2, y + (1 - shown) * 14);
    g.font = '600 ' + size + 'px Baskerville'; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    const w = g.measureText(text).width + size * 1.5, h = size * 1.85;
    g.fillStyle = CREAM; g.beginPath(); g.roundRect(-w / 2, -h / 2, w, h, 8); g.fill();
    g.fillStyle = INK; g.fillText(text, 0, size * 0.3); g.restore();
  };
  const greeting = (y, size, shown) => {
    g.save(); g.globalAlpha = shown; g.translate(W / 2, y + (1 - shown) * 18);
    g.font = '900 ' + size + 'px "Snell Roundhand"'; g.textAlign = 'center'; g.lineJoin = 'round';
    g.shadowColor = 'rgba(60,20,10,.35)'; g.shadowBlur = 18; g.shadowOffsetY = 4;
    g.strokeStyle = CREAM; g.lineWidth = size * 0.17; g.strokeText('Merry Christmas', 0, 0);
    g.shadowColor = 'transparent'; g.fillStyle = RED; g.fillText('Merry Christmas', 0, 0); g.restore();
  };
  const paint = (t) => {
    g.drawImage(c.renderer.domElement, 0, 0, W, 1080);
    const leave = 1 - soft((t - seconds + 0.3) / 0.3);
    // Wide films go on sites that use the first frame as the preview, so there the greeting is up from the start.
    if (shot.title === 'open') { greeting(300, 116, W > 1080 ? 1 : soft((t - 0.5) / 0.6)); card('from Crumbwheel', 384, 38, W > 1080 ? 1 : soft((t - 1.3) / 0.5)); }
    if (shot.title === 'end') { greeting(206, 116, soft((t - 0.2) / 0.6)); card('Play it in your browser', 840, 38, soft((t - 1.2) / 0.5)); card(link, 946, 74, soft((t - 1.7) / 0.5)); }
    if (shot.caption) card(shot.caption, 968, shot.caption.length > 34 ? 42 : 52, soft((t - 0.25) / 0.35) * leave);
    if (shot.phone) {
      // A little phone that tilts with the mouse.
      const shown = soft((t - 0.4) / 0.35) * leave;
      g.save(); g.globalAlpha = shown; g.translate(W / 2 + 560, 860); g.rotate(Math.max(-0.5, Math.min(0.5, run.rider.phi * 1.6)));
      g.fillStyle = INK; g.beginPath(); g.roundRect(-150, -76, 300, 152, 22); g.fill();
      g.fillStyle = CREAM; g.beginPath(); g.roundRect(-136, -62, 272, 124, 10); g.fill();
      g.strokeStyle = RED; g.lineWidth = 9; g.lineCap = 'round'; g.lineJoin = 'round';
      for (const d of [-1, 1]) { g.beginPath(); g.moveTo(d * 62, -26); g.lineTo(d * 92, 0); g.lineTo(d * 62, 26); g.stroke(); }
      g.restore();
    }
    const dark = shot.title === 'open' ? (W > 1080 ? 0 : 1 - soft(t / 0.5)) : shot.title === 'end' ? soft((t - seconds + 0.7) / 0.7) : 0;
    if (dark) { g.globalAlpha = dark; g.fillStyle = shot.title === 'open' ? CREAM : '#17110e'; g.fillRect(0, 0, W, 1080); g.globalAlpha = 1; }
  };
  const film = [], pics = [];
  let failed = null;
  const enc = new VideoEncoder({ output: (chunk) => { const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b); film.push(b); }, error: (e) => (failed = e) });
  enc.configure({ codec: 'avc1.64002a', width: W, height: 1080, bitrate: W > 1080 ? 70e6 : 45e6, framerate: 60, avc: { format: 'annexb' }, latencyMode: 'quality' });
  const falls0 = run.falls.length;
  let bites = 0;
  for (let k = 0; k < frames; k++) {
    go(true); aim(k / frames);
    if (stills && !marks.some((u) => Math.round(u * frames) === k)) { bites = Math.max(bites, run.rider.bites.length); continue; }
    c.renderer._nodes.nodeFrame.update();
    c.render(); paint(k / 60);
    bites = Math.max(bites, run.rider.bites.length);
    if (stills) { if (!pics.length) { c.renderer._nodes.nodeFrame.update(); c.render(); paint(k / 60); } pics.push(out.toDataURL('image/jpeg', 0.85).split(',')[1]); continue; }
    const v = new VideoFrame(out, { timestamp: Math.round((k * 1e6) / 60), duration: 16667 });
    enc.encode(v, { keyFrame: k % 60 === 0 }); v.close();
    if (k % 4 === 0) await new Promise((r) => { const ch = new MessageChannel(); ch.port1.onmessage = r; ch.port2.postMessage(0); });
    while (enc.encodeQueueSize > 6) await new Promise((r) => setTimeout(r, 2));
    if (failed) throw failed;
  }
  await enc.flush();
  const size = film.reduce((a, b) => a + b.length, 0), all = new Uint8Array(size);
  let at = 0; for (const b of film) { all.set(b, at); at += b.length; }
  window.result = { video: all, audio: pcm ? new Uint8Array(pcm.buffer) : new Uint8Array(0) };
  return { frames, falls: run.falls.length - falls0, bites, s: Math.round(run.rider.s), phase: run.phase, video: all.length, audio: result.audio.length, pics };
}`;

if (import.meta.main) {
  const [out = 'video/parts', ...rest] = process.argv.slice(2);
  const stills = rest[0] === 'stills';
  const only = stills ? rest.slice(1) : rest;
  mkdirSync(out, { recursive: true });
  const names = Object.keys(SHOTS).filter((n) => !only.length || only.some((o) => n.startsWith(o)));
  // Two at once: more would only fight over the graphics chip.
  const work = async (): Promise<void> => {
    for (let name = names.shift(); name; name = names.shift()) {
      const shot = SHOTS[name]!;
      await withChrome(async (page) => {
        await page.open(`/?track=${shot.level}&quality=high&fixed`, WIDTH, 1080);
        await page.send('Emulation.setDeviceMetricsOverride', { width: WIDTH, height: 1080, deviceScaleFactor: 1.5, mobile: false });
        await page.js('dispatchEvent(new Event("resize"))');
        await wait(300);
        const { pics, ...r } = await page.js<{ video: number; audio: number; pics: string[] }>(`(${PAGE})(${JSON.stringify(shot)}, ${BAR}, ${JSON.stringify(LINK)}, ${stills}, ${JSON.stringify(process.env.MARKS?.split(',').map(Number) ?? [0.12, 0.5, 0.88])}, ${WIDTH})`);
        pics.forEach((p, i) => writeFileSync(`${out}/${name}-${i}.jpg`, Buffer.from(p, 'base64')));
        if (!stills) for (const [key, ext] of [['video', 'h264'], ['audio', 'f32']] as const) {
          const parts: Buffer[] = [];
          for (let i = 0; i < r[key]; i += 3_000_000) parts.push(Buffer.from(await page.js<string>(`(() => { const p = result.${key}.subarray(${i}, ${i + 3_000_000}); let s = ''; for (let k = 0; k < p.length; k += 30000) s += String.fromCharCode(...p.subarray(k, k + 30000)); return btoa(s); })()`), 'base64'));
          writeFileSync(`${out}/${name}.${ext}`, Buffer.concat(parts));
        }
        console.log(name, JSON.stringify(r), page.errors.join(' | ').slice(0, 300));
      }, 280);
    }
  };
  await Promise.all([work(), work()]);
  process.exit(0);
}
