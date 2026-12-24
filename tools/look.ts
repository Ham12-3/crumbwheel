/** Quick pictures while working. node tools/look.ts <out folder> <size> name[?extra] ... */
import { writeFileSync } from 'node:fs';
import { wait, withChrome } from './chrome.ts';

const [out, size, ...names] = process.argv.slice(2) as [string, string, ...string[]];
const [w, h] = size.split('x').map(Number) as [number, number];
const jobs = names.map((n) => n.split('?') as [string, string?]);
const per = Math.ceil(jobs.length / Math.min(3, jobs.length));
const lots = Array.from({ length: Math.ceil(jobs.length / per) }, (_, i) => jobs.slice(i * per, (i + 1) * per));
await Promise.all(lots.map((lot) => withChrome(async (page) => {
  for (const [name, extra] of lot) {
    const file = `${out}/${name}${extra ? `-${extra.replace(/\W+/g, '-')}` : ''}.jpg`;
    const kind = name.startsWith('strip-') ? `sheet=${name.slice(6)}` : `shot=${name}`;
    await page.open(`/?${kind}${extra ? `&${extra}` : ''}`, w, h);
    await wait(900);
    writeFileSync(file, await page.shot());
    console.log(file, await page.js<string>('crumbwheel.renderer.info.render.drawCalls + " draws, " + Math.round(crumbwheel.renderer.info.render.triangles / 1000) + "k triangles"'));
  }
  if (page.errors.length) console.log([...new Set(page.errors)].map((e) => e.slice(0, 700)).slice(0, 8).join('\n'));
}, 90)));
process.exit(process.exitCode ?? 0);
