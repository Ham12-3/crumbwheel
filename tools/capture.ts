/** Saves every fixed view and motion strip to evidence/<folder>. Needs `npm run dev` running. */
import { mkdirSync, writeFileSync } from 'node:fs';
import { wait, withChrome } from './chrome.ts';

const out = `evidence/${process.argv[2] ?? 'm1'}`;
mkdirSync(out, { recursive: true });
const shots = ['start', 'bend', 'gapAhead', 'gap', 'climb', 'plank', 'tight', 'wobble', 'fall'];
const sheets = ['rolling', 'wobble', 'falling', 'landing'];
const jobs = [
  ...shots.map((n) => ({ file: `shot-${n}`, path: `/?track=m1&shot=${n}`, size: [1280, 720] as const })),
  ...sheets.map((n) => ({ file: `strip-${n}`, path: `/?track=m1&sheet=${n}`, size: [1600, 750] as const })),
  { file: 'phone-upright', path: '/?track=m1&shot=bend', size: [390, 844] as const },
  { file: 'phone-sideways', path: '/?track=m1&shot=bend', size: [844, 390] as const },
  { file: 'surfaces', path: '/?track=surfaces&shot=start', size: [1280, 720] as const },
];
await withChrome(async (page) => {
  for (const j of jobs) {
    await page.open(j.path, j.size[0], j.size[1]);
    await wait(250);
    writeFileSync(`${out}/${j.file}.jpg`, await page.shot());
  }
  console.log(`${jobs.length} pictures saved to ${out}`);
  if (page.errors.length) {
    console.log([...new Set(page.errors)].join('\n'));
    process.exitCode = 1;
  }
});
