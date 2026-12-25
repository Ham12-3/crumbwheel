/** Puts our pictures beside the reference photos. node tools/compare.ts <round> [subject ...]. The photos stay out of the game itself. */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { wait, withChrome } from './chrome.ts';

const SUBJECTS: Record<string, [shot: string, ref: string][]> = {
  mouse: [['mouseBack', '04'], ['mouseSide', '02']],
  biscuit: [['biscuit', '05']],
  waffle: [['waffle', '07'], ['waffleEdge', '06']],
  rooftops: [['roofs', '08'], ['slates', '12']],
  fog: [['fog', '11'], ['corner', '10']],
  gull: [['gullClose&track=chimneys', '14'], ['gullSide&track=chimneys', '15'], ['gullGlide&track=chimneys', '16']],
  close: [['furClose', '04'], ['mossClose', '12'], ['potBase', '08']],
};
const [round = '1', ...only] = process.argv.slice(2);
const refs = readdirSync('refs');
const out = Number(round) > 8 ? 'evidence/m4/compare' : 'evidence/m2/compare';
mkdirSync(out, { recursive: true });
const data = (b: Buffer): string => `data:image/jpeg;base64,${b.toString('base64')}`;
const names = Object.keys(SUBJECTS).filter((n) => !only.length || only.includes(n));
const lots = [0, 1, 2].map((i) => names.filter((_, k) => k % 3 === i)).filter((l) => l.length);
await Promise.all(lots.map((lot) => withChrome(async (page) => {
  for (const name of lot) {
    const cells: string[] = [];
    for (const [shot, ref] of SUBJECTS[name]!) {
      await page.open(`/?shot=${shot}`, 1000, 700);
      await wait(900);
      const photo = readFileSync(`refs/${refs.find((f) => f.startsWith(ref))}`);
      cells.push(`<div style="background:url(${data(await page.shot())}) center/cover"></div><div style="background:url(${data(photo)}) center/cover"></div>`);
    }
    await page.send('Emulation.setDeviceMetricsOverride', { width: 1600, height: 560 * cells.length, deviceScaleFactor: 1, mobile: false });
    await page.js(`document.documentElement.innerHTML = ${JSON.stringify(`<style>body{margin:0;display:grid;grid-template-columns:1fr 1fr;grid-auto-rows:560px;gap:0;background:#000}</style><body>${cells.join('')}</body>`)}; 0`);
    await wait(300);
    writeFileSync(`${out}/${name}-${round}.jpg`, await page.shot());
    console.log(`${out}/${name}-${round}.jpg`);
  }
  if (page.errors.length) console.log([...new Set(page.errors)].map((e) => e.slice(0, 500)).slice(0, 5).join('\n'));
}, 90)));
process.exit(process.exitCode ?? 0);
