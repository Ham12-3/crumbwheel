/** Adds up what testers sent. Save each message as a text file in usability/results/, then: node tools/usability.ts */
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import type { Session } from '../src/game/record.ts';

const dir = process.argv[2] ?? 'usability/results';
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.txt')) : [];
const sessions = files.flatMap((f) => {
  const data = readFileSync(`${dir}/${f}`, 'utf8').split('DATA ')[1];
  try {
    return [JSON.parse(data!.trim()) as Session];
  } catch {
    console.log(`${f}: no readable results in it, skipped`);
    return [];
  }
});
if (!sessions.length) {
  console.log(`No results in ${dir} yet.`);
  process.exit(0);
}
const tally = (xs: string[]): string => Object.entries(Object.groupBy(xs, (x) => x)).map(([x, l]) => `${x} ${l!.length}`).join(', ');
console.log(`${sessions.length} testers. Devices: ${tally(sessions.map((s) => s.device))}. Steering: ${tally(sessions.map((s) => s.steer))}`);
for (const level of new Set(sessions.flatMap((s) => s.rides.map((r) => r.level)))) {
  const first = sessions.flatMap((s) => s.rides.filter((r) => r.level === level).slice(0, 1));
  const all = sessions.flatMap((s) => s.rides.filter((r) => r.level === level));
  const falls = all.flatMap((r) => r.falls);
  const said = sessions.flatMap((s) => s.answers[level] ?? []);
  const spots = Object.entries(Object.groupBy(falls, (f) => Math.floor(f.s / 20) * 20)).map(([s, l]) => [Number(s), l!.length] as const).sort((a, b) => b[1] - a[1]).slice(0, 4);
  console.log(`\n${level}: ${all.length} rides
  finished on the first try: ${first.filter((r) => r.finished).length} of ${first.length}
  fell in the first 15 s: ${first.filter((r) => r.falls.some((f) => f.at < 15)).length} of ${first.length}
  falls a ride: ${(falls.length / all.length).toFixed(1)}, with under 0.5 s of warning: ${falls.filter((f) => f.warned < 0.5).length}
  never hopped: ${first.filter((r) => r.hopped === null).length}
  worst places: ${spots.map(([s, n]) => `${s} to ${s + 20} m (${n})`).join(', ') || 'none'}
  slowest frame rate: ${Math.min(...all.map((r) => r.fps))} fps
  steering: ${tally(said.map((a) => a.easy))}   knew why they fell: ${tally(said.map((a) => a.why))}   again: ${tally(said.map((a) => a.again))}`);
  for (const a of said) if (a.words) console.log(`  - "${a.words}"`);
}
