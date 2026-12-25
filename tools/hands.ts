/**
 * Simulated beginners holding different things: keys, a thumb on glass, or a tilted phone.
 * The decisions are the novice bot's. The hands add what the device adds: travel time, shake, no brake on a phone.
 * This is a model, not a person. It finds places that punish slow hands, not whether anyone enjoys it.
 * Usage: node tools/hands.ts <track> [rides]
 */
import { Bot } from '../src/sim/bot.ts';
import { clamp, makeRng } from '../src/sim/math.ts';
import type { RiderInput } from '../src/sim/rider.ts';
import { phoneThrottle } from '../src/sim/pace.ts';
import { Run } from '../src/sim/run.ts';
import { TRACKS } from '../src/sim/tracks.ts';
import type { TrackId } from '../src/sim/tracks.ts';
import { leanFromTilt } from '../src/game/tilt.ts';
import { DT } from '../src/sim/tuning.ts';

type Hold = 'keys' | 'thumb' | 'tilt';
class Hands {
  private lean = 0;
  private t = 0;
  private readonly phase: number;
  /** The start counts as level, but a hand drifts from there. In degrees. */
  private readonly crooked: number;
  private readonly hold: Hold;
  constructor(hold: Hold, seed: number) {
    const rng = makeRng(seed * 77 + 5);
    this.hold = hold;
    this.phase = rng() * 100;
    this.crooked = (rng() - 0.5) * 3;
  }
  feel(want: RiderInput, run: Run): RiderInput {
    if (this.hold === 'keys') return want;
    this.t += DT;
    if (this.hold === 'thumb') {
      // 56 px is full lean and a thumb slides about 450 px a second.
      this.lean += clamp(want.lean - this.lean, -8 * DT, 8 * DT);
      return { lean: this.lean, throttle: phoneThrottle(run.track, run.hazards.clock, run.rider), hop: want.hop };
    }
    // People turn it about 20 degrees, a wrist turns about 110 degrees a second, and it shakes a little.
    const aim = want.lean * 20 + this.crooked;
    this.lean += clamp(aim - this.lean, -110 * DT, 110 * DT);
    const deg = this.lean + 0.8 * Math.sin(this.t * 23 + this.phase) + 0.8 * Math.sin(this.t * 7 + this.phase * 2);
    return { lean: leanFromTilt(deg), throttle: phoneThrottle(run.track, run.hazards.clock, run.rider), hop: want.hop };
  }
}

const id = (process.argv[2] ?? 'sill') as TrackId;
const rides = Number(process.argv[3] ?? 100);
const track = TRACKS[id]();
for (const hold of ['keys', 'thumb', 'tilt'] as Hold[]) {
  let finished = 0, early = 0, seconds = 0;
  const falls: { s: number; cause: string }[] = [];
  let worst = 0;
  for (let seed = 1; seed <= rides; seed++) {
    const run = new Run(track, 'classic');
    const bot = new Bot(seed, { novice: true, delay: 0.3 });
    const hands = new Hands(hold, seed);
    let spawns = 0;
    while (run.phase !== 'finished' && run.time < 240) {
      run.step(hands.feel(bot.next(run), run));
      if (run.spawns !== spawns) {
        spawns = run.spawns;
        bot.reset();
      }
    }
    if (run.phase === 'finished') finished++;
    if (run.falls.some((f) => f.at < 15)) early++;
    seconds += run.time;
    worst = Math.max(worst, run.falls.length);
    falls.push(...run.falls);
  }
  const top = Object.entries(Object.groupBy(falls, (f) => Math.floor(f.s / 20) * 20)).map(([s, l]) => [Number(s), l!.length] as const).sort((a, b) => b[1] - a[1]).slice(0, 5);
  const causes = Object.entries(Object.groupBy(falls, (f) => f.cause)).map(([c, l]) => `${c} ${l!.length}`).join(', ');
  console.log(`${id.padEnd(9)} ${hold.padEnd(5)} finished ${finished}/${rides}  falls a ride ${(falls.length / rides).toFixed(2)} (most ${worst})  fell in first 15 s ${early}  average ${(seconds / rides).toFixed(0)} s  worst places ${top.map(([s, n]) => `${s}-${s + 20} m ×${n}`).join(', ')}  (${causes})`);
}
