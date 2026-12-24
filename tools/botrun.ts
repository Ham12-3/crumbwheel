/** Runs the bot over a track many times and prints the results. Usage: npm run bot -- [track] [runs] */
import { Bot } from '../src/sim/bot.ts';
import { Run } from '../src/sim/run.ts';
import { TRACKS } from '../src/sim/tracks.ts';
import type { TrackId } from '../src/sim/tracks.ts';
import { DT } from '../src/sim/tuning.ts';

const id = (process.argv[2] ?? 'sill') as TrackId;
const runs = Number(process.argv[3] ?? 20);
const greedy = process.argv.includes('greedy');
const track = TRACKS[id]();
console.log(`${track.name}: ${track.length.toFixed(0)} m, classic, bot delay 0.2 s${greedy ? ', steering for crystals' : ''}`);
let finished = 0;
let totalFalls = 0;
let uneasy = 0;
let steps = 0;
for (let seed = 1; seed <= runs; seed++) {
  const run = new Run(track, 'classic');
  const bot = new Bot(seed, { greedy });
  let off = 0;
  let spawns = 0;
  while (run.phase !== 'finished' && run.time < 180) {
    run.step(bot.next(run));
    if (run.spawns !== spawns) {
      spawns = run.spawns;
      bot.reset();
    }
    if (run.phase === 'riding') off = Math.max(off, Math.abs(run.rider.e));
    if (run.danger > 0) uneasy++;
    steps++;
  }
  const ok = run.phase === 'finished';
  if (ok) finished++;
  totalFalls += run.falls.length;
  const falls = run.falls.map((f) => `${f.cause}@${f.s.toFixed(0)}m (warned ${f.warning.toFixed(2)}s)`).join(', ');
  console.log(`run ${String(seed).padStart(2)}  ${ok ? 'finished' : 'DID NOT FINISH'}  ${run.time.toFixed(1)}s  falls ${run.falls.length}  widest ${off.toFixed(2)}m  crystals ${run.crystals.size}/${track.crystals.length}  ${falls}`);
}
console.log(`\n${finished}/${runs} finished, ${totalFalls} falls in total, mouse uneasy ${((100 * uneasy) / steps).toFixed(0)}% of the time (${(steps * DT).toFixed(0)}s simulated)`);
if (finished < runs) process.exitCode = 1;
