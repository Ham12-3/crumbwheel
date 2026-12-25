/** Turns a ride into sound. Works the same live and when a ride is rendered to a file for checking. */
import { FOOT_SWEEP, STANCE } from '../sim/gait.ts';
import { handAt, pourAt, spoonAt, windNear } from '../sim/hazards.ts';
import { clamp, lerp, makeRng, smoothstep } from '../sim/math.ts';
import type { Run } from '../sim/run.ts';
import { tuning } from '../sim/tuning.ts';
import { BAR, LAYERS, ROOT, barNotes, ending } from './score.ts';
import type { Instrument, Note } from './score.ts';
import { COUNTS, RATE } from './synth.ts';

export type BusName = 'effects' | 'world' | 'music';
export type Bank = Record<string, Float32Array<ArrayBuffer>>;
/** Rolling sounds are placed this far ahead, so they land exactly when the ridge or the foot does. */
const AHEAD = 0.06;
const CLOSE = 0.02;

export class Player {
  readonly buses: Record<BusName, GainNode>;
  readonly master: GainNode;
  private readonly ctx: BaseAudioContext;
  private readonly bank: Record<string, AudioBuffer> = {};
  private readonly echo: ConvolverNode;
  private readonly loops: Record<string, { gain: GainNode; rate: AudioParam; tone?: BiquadFilterNode }> = {};
  /** The whole score passes through here, so it can hold its breath when the mouse falls. */
  private readonly breath: GainNode;
  private readonly rng = makeRng(77);
  private readonly last: Record<string, number> = {};
  private started = false;
  private nextBar = 0;
  private bar = 0;
  private nextTap = -1;
  private nextStep = -1;
  private nextCrumb = 0;
  private nextSqueak = 0;
  private city = { bell: 9, train: 34, song: 4, chirp: 7, coo: 15 };
  private seen = { spawns: 0, landings: 0, falls: 0, sugar: 0, lantern: -1, hopped: false, finished: false, thumps: 0, bumps: 0, visits: 0, snapped: 0, gull: 0, hit: false, clock: 0 };
  private cracked: number[] = [];
  private nextFlap = 0;
  private nextLid = 0;
  private wet = false;
  private streak = 0;
  private lastSugar = -9;

  constructor(ctx: BaseAudioContext, bank: Bank) {
    this.ctx = ctx;
    for (const [name, data] of Object.entries(bank)) {
      const b = ctx.createBuffer(1, data.length, RATE);
      b.copyToChannel(data, 0);
      this.bank[name] = b;
    }
    this.master = ctx.createGain();
    const guard = ctx.createDynamicsCompressor();
    guard.threshold.value = -16;
    guard.ratio.value = 3.5;
    guard.attack.value = 0.006;
    guard.release.value = 0.25;
    this.master.connect(guard).connect(ctx.destination);
    const bus = (): GainNode => {
      const g = ctx.createGain();
      g.connect(this.master);
      return g;
    };
    this.buses = { effects: bus(), world: bus(), music: bus() };
    this.echo = ctx.createConvolver();
    const room = ctx.createBuffer(2, bank.roomL!.length, RATE);
    room.copyToChannel(bank.roomL!, 0);
    room.copyToChannel(bank.roomR!, 1);
    this.echo.buffer = room;
    this.breath = ctx.createGain();
    this.breath.connect(this.buses.music);
  }

  private start(run: Run, now: number): void {
    this.started = true;
    this.nextBar = now + 1.2;
    this.seen = { ...this.seen, spawns: run.spawns, landings: run.rider.landings, falls: run.falls.length, sugar: run.crystals.size, lantern: run.lantern, thumps: run.rider.thumps, bumps: run.rider.bumps, visits: run.hazards.gull.visits, clock: run.hazards.clock };
    for (const k of Object.keys(this.city) as (keyof typeof this.city)[]) this.city[k] += now;
    // The echo goes to the world bus: it belongs to the street, not to the mouse.
    this.echo.connect(this.buses.world);
    this.loop('rumble', this.buses.effects, 900);
    this.loop('crunch', this.buses.effects, 5000);
    this.loop('windL', this.buses.world, 1200, -0.7);
    this.loop('windR', this.buses.world, 1200, 0.7);
    this.loop('city', this.buses.world);
    if (run.track.saucers.length) this.loop('china', this.buses.effects, 3200);
    if (run.track.pours.length) this.loop('pour', this.buses.effects, 3000);
  }

  private loop(name: string, out: AudioNode, tone?: number, pan = 0): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.bank[name]!;
    src.loop = true;
    const gain = this.ctx.createGain();
    gain.gain.value = 0;
    let end: AudioNode = src;
    let filter: BiquadFilterNode | undefined;
    if (tone) {
      filter = this.ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = tone;
      end = end.connect(filter);
    }
    if (pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = pan;
      end = end.connect(p);
    }
    end.connect(gain).connect(out);
    src.start();
    this.loops[name] = { gain, rate: src.playbackRate, ...(filter ? { tone: filter } : {}) };
  }

  private play(name: string, at: number, gain: number, options: { rate?: number; pan?: number; echo?: number; out?: AudioNode } = {}): void {
    const src = this.ctx.createBufferSource();
    src.buffer = this.bank[name]!;
    src.playbackRate.value = options.rate ?? 1;
    const g = this.ctx.createGain();
    g.gain.value = gain;
    let end: AudioNode = src.connect(g);
    if (options.pan) {
      const p = this.ctx.createStereoPanner();
      p.pan.value = clamp(options.pan, -1, 1);
      end = end.connect(p);
    }
    end.connect(options.out ?? this.buses.effects);
    if (options.echo) {
      const e = this.ctx.createGain();
      e.gain.value = options.echo;
      end.connect(e).connect(this.echo);
    }
    src.start(Math.max(0, at));
  }

  /** One of several takes, never the same one twice running. */
  private take(name: keyof typeof COUNTS): string {
    const n = COUNTS[name];
    let i = Math.floor(this.rng() * n);
    if (i === this.last[name]) i = (i + 1) % n;
    this.last[name] = i;
    return `${name}${i}`;
  }
  private span(a: number, b: number): number {
    return lerp(a, b, this.rng());
  }

  /** Call once a frame. `now` is the audio clock. */
  follow(run: Run, now: number): void {
    if (!this.started) this.start(run, now);
    this.roll(run, now);
    this.moments(run, now);
    this.perils(run, now);
    this.outside(run, now);
    this.music(run, now);
  }

  private set(name: string, gain: number, now: number, rate = 1, tone?: number): void {
    const l = this.loops[name]!;
    l.gain.gain.setTargetAtTime(gain, now, CLOSE * 2);
    l.rate.setTargetAtTime(rate, now, CLOSE * 3);
    if (tone) l.tone?.frequency.setTargetAtTime(tone, now, CLOSE * 3);
  }

  private roll(run: Run, now: number): void {
    const r = run.rider;
    const rolling = run.phase !== 'down' && r.grounded;
    const pace = clamp(r.v / tuning.speed.top, 0, 1);
    const on = rolling ? smoothstep(0.1, 1.6, r.v) : 0;
    this.set('rumble', on * (0.045 + 0.13 * pace), now, 0.75 + 0.75 * pace, 260 + 900 * pace);
    // Leaning grinds the rim into the waffle.
    this.set('crunch', on * (0.03 + 0.09 * pace) * (1 + Math.abs(r.phi) * 1.8), now, 0.8 + 0.5 * pace, 2200 + 3200 * pace);

    if (!rolling || r.v < 0.3) {
      this.nextTap = this.nextStep = -1;
      return;
    }
    const pitch = tuning.track.wafflePitch;
    const surface = run.track.at(r.s).surface;
    const tap = Math.floor(r.s / pitch) + 1;
    const until = (tap * pitch - r.s) / r.v;
    if (surface === 'waffle' && tap > this.nextTap && until < AHEAD) {
      this.nextTap = tap;
      this.play(this.take('tap'), now + until, (0.045 + 0.1 * pace) * this.span(0.5, 1.1), { rate: this.span(0.92, 1.1) * (0.94 + 0.16 * pace), pan: r.e * 0.06 });
    }
    if (surface === 'wafer' && tap > this.nextTap && until < AHEAD) {
      this.nextTap = tap;
      for (const late of [0, 0.5]) this.play(this.take('wafer'), now + until + (late * pitch) / r.v, (0.05 + 0.09 * pace) * this.span(0.5, 1.1), { rate: this.span(0.9, 1.12), pan: r.e * 0.06 });
    }
    // A foot comes down twice in every stride. The stride is measured on the biscuit, so it always fits the picture.
    const half = FOOT_SWEEP / STANCE;
    const step = Math.floor(r.wheelAngle / half) + 1;
    const lands = ((step * half - r.wheelAngle) * tuning.wheel.radius) / r.v;
    if (step > this.nextStep && lands < AHEAD) {
      this.nextStep = step;
      this.play(this.take('step'), now + lands, this.span(0.05, 0.1), { rate: this.span(0.92, 1.12), pan: step % 2 ? 0.12 : -0.12 });
    }
    if (now > this.nextCrumb) {
      this.nextCrumb = now + this.span(0.15, 1.1) / (0.4 + pace);
      this.play(this.take('crumb'), now + this.rng() * 0.03, this.span(0.03, 0.12), { rate: this.span(0.8, 1.2), pan: this.span(-0.3, 0.3), echo: 0.05 });
    }
  }

  private moments(run: Run, now: number): void {
    const r = run.rider;
    const s = this.seen;
    if (run.spawns !== s.spawns) {
      s.spawns = run.spawns;
      s.landings = r.landings;
      s.hopped = false;
      this.nextTap = this.nextStep = -1;
      this.breath.gain.setTargetAtTime(1, now + 0.15, 0.35);
      this.nextSqueak = now + 0.6;
      if (run.lantern < s.lantern) s.lantern = run.lantern;
      if (run.time < 0.1) {
        s.finished = false;
        s.falls = 0;
        s.sugar = 0;
      }
    }
    if (r.hopped && !s.hopped) this.play('hop', now, 0.32, { rate: this.span(0.94, 1.08), echo: 0.05 });
    s.hopped = r.hopped;
    if (r.bumps < s.bumps) s.bumps = r.bumps;
    if (r.bumps > s.bumps) {
      s.bumps = r.bumps;
      this.play(this.take('thump'), now, 0.2, { rate: this.span(1.15, 1.3), pan: Math.sign(r.e) * 0.25 });
    }
    if (r.landings > s.landings) {
      s.landings = r.landings;
      const hard = clamp(r.impact / 5, 0.1, 1);
      this.play(this.take('land'), now, 0.2 + 0.45 * hard, { rate: this.span(0.92, 1.05) * (1.1 - 0.15 * hard), echo: 0.07 });
    }
    if (run.falls.length > s.falls) {
      s.falls = run.falls.length;
      this.play(this.take('fall'), now + 0.03, 0.23, { rate: this.span(0.94, 1.06), echo: 0.22 });
      // Everything holds its breath.
      this.breath.gain.cancelScheduledValues(now);
      this.breath.gain.setTargetAtTime(0, now, 0.05);
    } else if (run.phase === 'riding' && run.danger > 0.7 && now > this.nextSqueak) {
      this.nextSqueak = now + this.span(1.7, 2.9);
      this.play(this.take('squeak'), now, this.span(0.13, 0.2), { rate: this.span(0.93, 1.08), echo: 0.08 });
    }
    if (run.crystals.size > s.sugar) {
      s.sugar = run.crystals.size;
      this.streak = now - this.lastSugar < 1.6 ? Math.min(this.streak + 1, 7) : 0;
      this.lastSugar = now;
      // A line of crystals climbs a scale that fits the tune.
      const steps = [0, 2, 4, 7, 9, 12, 14, 16];
      this.play('clink', now, 0.17, { rate: (1174.66 / 1568) * 2 ** (steps[this.streak]! / 12), echo: 0.12, pan: r.e * 0.1 });
    }
    if (run.lantern > s.lantern) {
      s.lantern = run.lantern;
      this.play('match', now, 0.3, { pan: -0.4, echo: 0.06 });
      [74, 78, 81].forEach((midi, i) => this.note({ at: 0.22 + i * 0.09, instrument: 'box', midi, gain: 0.5, pan: -0.2 }, now, this.buses.effects));
    }
    if (run.phase === 'finished' && !s.finished) {
      s.finished = true;
      this.nextBar = now + 5;
      // At the top of the clock tower the bells ring down the scale, twice.
      if (run.track.hands.length) for (let i = 0; i < 12; i++) this.play('peal', now + 1.5 + i * 0.42 + (i > 5 ? 0.35 : 0), 0.17, { rate: 2 ** ([14, 12, 9, 7, 5, 2][i % 6]! / 12) * (587.33 / 524), pan: 0.5 - (i % 6) * 0.2, echo: 0.2, out: this.buses.world });
      for (const n of ending()) this.note(n, now + 0.1, this.buses.music);
    }
  }

  /** Whatever can push, bite or break is heard before it is felt. */
  private perils(run: Run, now: number): void {
    const s = this.seen;
    const r = run.rider;
    const h = run.hazards;
    const { track } = run;
    if (r.thumps < s.thumps) s.thumps = r.thumps;
    if (r.thumps > s.thumps) {
      s.thumps = r.thumps;
      this.play(this.take('thump'), now, clamp(0.16 + r.thump * 0.075, 0.16, 0.5), { rate: this.span(0.96, 1.05), echo: 0.03 });
    }
    // --- The gull: two wingbeats and a call from its side, then the rush of the swoop.
    const g = h.gull;
    const G = tuning.hazard.gull;
    const pan = clamp(g.side * (g.t < G.strike ? 0.85 - 0.3 * g.t : -0.7), -1, 1);
    if (g.visits !== s.visits) {
      s.visits = g.visits;
      s.gull = 0;
      this.nextFlap = now;
    }
    if (g.phase !== 'away') {
      const passed = (t: number): boolean => s.gull < t && g.t >= t;
      if (passed(G.call)) this.play(this.take('gull'), now, 0.42, { rate: this.span(0.96, 1.04), pan, echo: 0.2 });
      if (passed(G.strike - 0.68)) this.play('swoop', now, 0.42, { pan, echo: 0.05 });
      const gliding = g.t > 0.95 && g.t < G.strike - 0.35;
      if (!gliding && now >= this.nextFlap) {
        const close = g.t < G.strike ? smoothstep(0, G.strike, g.t) : 1 - smoothstep(G.strike, G.strike + G.leave, g.t);
        this.play(this.take('flap'), now, 0.08 + 0.3 * close, { rate: this.span(0.92, 1.08), pan });
        this.nextFlap = now + (g.t < G.strike ? 0.56 : 0.42);
      }
      if (g.hit && !s.hit) this.play('chomp', now, 0.5, { pan: 0.05, echo: 0.08 });
      s.gull = g.t;
    }
    s.hit = g.phase !== 'away' && g.hit;
    // --- Wafer: ticks as it takes the weight, more of them as it gives, then the snap.
    track.planks.forEach((p, i) => {
      const wear = h.wear(i);
      const stage = wear <= 0 ? 0 : wear >= 1 ? 9 : 1 + Math.floor(wear * wear * 4);
      const before = this.cracked[i] ?? 0;
      if (stage > before) {
        const near = clamp(1.2 - Math.abs((p.from + p.to) / 2 - r.s) / 16, 0.15, 1);
        if (stage === 9) this.play(this.take('snap'), now, 0.42 * near, { rate: this.span(0.92, 1.08), echo: 0.1 });
        else this.play(this.take('crack'), now, (0.08 + 0.07 * stage) * near, { rate: this.span(0.9, 1.15), pan: this.span(-0.3, 0.3), echo: 0.04 });
      }
      this.cracked[i] = stage;
    });
    // --- Spoons: air as they cross the road, a small ring each time they turn.
    const pendulums = track.hands.length > 0;
    for (const sp of track.spoons) {
      const near = clamp(1 - (sp.s - r.s) / 18, 0, 1) * smoothstep(-5, 0, sp.s - r.s);
      if (near <= 0) continue;
      const [a, b] = [spoonAt(sp, s.clock), spoonAt(sp, h.clock)];
      if (a.e * b.e < 0) this.play('swish', now, 0.05 + 0.2 * near * near, { rate: this.span(0.94, 1.06), pan: Math.sign(b.v) * -0.3 });
      if (a.v * b.v < 0 && pendulums) this.play(this.take('tick'), now, 0.05 + 0.2 * near, { rate: b.v > 0 ? 0.62 : 0.52, pan: clamp(b.e * 0.4, -0.8, 0.8), echo: 0.06 });
      else if (a.v * b.v < 0) this.play(this.take('ting'), now, 0.02 + 0.075 * near * near, { rate: this.span(0.97, 1.03), pan: clamp(b.e * 0.4, -0.8, 0.8), echo: 0.05 });
      const body = r.e + tuning.balance.comHeight * Math.sin(r.phi);
      if (Math.abs(sp.s - r.s) < tuning.hazard.spoon.length && Math.abs(body - b.e) < tuning.hazard.spoon.width && now > this.nextTing) {
        this.nextTing = now + 0.5;
        this.play(this.take('ting'), now, 0.26, { rate: 0.9, pan: b.e * 0.2, echo: 0.08 });
      }
    }
    // --- Clock hands: three ticks before one goes, its gears while it turns, and a clunk as it lands.
    for (const q of track.hands) {
      const off = q.s - r.s;
      const near = off > 0 ? smoothstep(34, 5, off) : smoothstep(-16, -2, off);
      if (near <= 0) continue;
      const [was, is] = [handAt(q, s.clock), handAt(q, h.clock)];
      const beat = (soon: number): number => (soon > 0 && soon < 1 ? 1 + Math.floor(soon * 3) : 0);
      if (!is.turning && beat(is.soon) > (was.turning ? 0 : beat(was.soon))) this.play(this.take('tick'), now, (0.14 + 0.05 * beat(is.soon)) * near, { rate: 0.94 + 0.06 * beat(is.soon), pan: -0.12, echo: 0.08 });
      if (is.turning && !was.turning) this.play('gears', now, 0.34 * near, { rate: 2 / tuning.hazard.hand.turn, pan: -0.15, echo: 0.06 });
      if (was.turning && !is.turning) this.play(this.take('clunk'), now, 0.36 * near, { rate: this.span(0.95, 1.05), pan: -0.1, echo: 0.12 });
    }
    // --- Saucers: a hum as one comes near, and a clear ring once the biscuit is on it.
    if (track.saucers.length) {
      const q = track.saucers.reduce((a, b) => (Math.abs(b.s - r.s) < Math.abs(a.s - r.s) ? b : a));
      const off = Math.abs(q.s - r.s);
      const on = off < q.r && r.grounded && run.phase === 'riding';
      this.set('china', 0.07 * smoothstep(16, q.r, off) + (on ? 0.16 * smoothstep(0, 3, r.v) : 0), now, on ? 0.85 + (0.4 * r.v) / tuning.speed.top : 0.6, on ? 4200 : 1500);
      if (on && !this.onChina) this.play(this.take('ting'), now, 0.16, { rate: 0.62, echo: 0.08 });
      this.onChina = on;
    }
    // --- Pots: the lid chatters all the time one is tipping, so you hear the tea coming before it falls.
    let falling = 0;
    for (const p of track.pours) {
      const near = smoothstep(26, 5, Math.abs(p.s - r.s));
      if (near <= 0) continue;
      const [was, is] = [pourAt(p, s.clock), pourAt(p, h.clock)];
      falling = Math.max(falling, near * is.flow);
      if (is.tip > was.tip && is.tip < 0.98 && now > this.nextLid) {
        this.nextLid = now + this.span(0.09, 0.17);
        this.play(this.take('lid'), now, (0.1 + 0.16 * is.tip) * near, { rate: this.span(0.92, 1.08), pan: Math.sign(p.e) * 0.35, echo: 0.05 });
      }
    }
    if (track.pours.length) this.set('pour', 0.3 * falling, now, 1, 3000);
    const wet = run.phase === 'riding' && r.grounded && (track.wet(r.s, r.e) || !!h.poured(r, h.clock));
    if (wet && !this.wet) this.play(this.take('splash'), now, 0.2 + (0.2 * r.v) / tuning.speed.top, { rate: this.span(0.94, 1.06), echo: 0.04 });
    this.wet = wet;
    s.clock = h.clock;
  }
  private onChina = false;
  private nextTing = 0;

  private outside(run: Run, now: number): void {
    const { track, rider } = run;
    const along = clamp(rider.s / track.length, 0, 1);
    // The bakery wall shelters the start. Further up the street, and over the alley, the wind finds you.
    const open = smoothstep(20, 70, rider.s) * (0.45 + 0.55 * along);
    const alley = track.marks.alley;
    const gap = alley ? smoothstep(alley.from - 6, alley.from + 4, rider.s) * (1 - smoothstep(alley.to - 4, alley.to + 6, rider.s)) : 0;
    const rush = clamp(rider.v / tuning.speed.top, 0, 1) ** 2;
    const wind = 0.05 + 0.14 * open + 0.12 * gap + 0.1 * rush + (rider.grounded ? 0 : 0.05);
    const tone = 420 + 700 * open + 900 * rush;
    // A gust swells on the side it comes from, before it arrives.
    const gust = windNear(track, rider.s, run.hazards.clock);
    const side = (from: number): number => Math.max(0, gust * from) * 0.4 + Math.abs(gust) * 0.09;
    this.set('windL', wind + side(1), now, 0.95 + 0.12 * rush + 0.35 * Math.abs(gust), tone + 1500 * Math.abs(gust));
    this.set('windR', wind + side(-1), now, 1 + 0.12 * rush + 0.35 * Math.abs(gust), tone + 1500 * Math.abs(gust));
    this.set('city', 0.1, now);

    const c = this.city;
    const far = (name: string, gain: number, pan: number, rate: number, delay = 0): void => this.play(name, now + delay, gain, { rate, pan, echo: gain * 1.6, out: this.buses.world });
    if (now > c.bell) {
      // A few bells ringing down the scale, never quite even.
      const pan = this.span(-0.8, 0.8);
      const n = 3 + Math.floor(this.rng() * 3);
      for (let i = 0, t = 0; i < n; i++, t += this.span(1.05, 1.25)) far('bell', 0.09, pan, [1.335, 1.189, 1.0595, 1, 0.891][i % 5]!, t);
      c.bell = now + this.span(38, 60);
    }
    if (now > c.train) {
      far('train', 0.2, this.span(-0.6, 0.6), this.span(0.95, 1.05));
      c.train = now + this.span(55, 90);
    }
    if (now > c.song) {
      far(this.take('song'), this.span(0.035, 0.075), this.span(-0.9, 0.9), this.span(0.93, 1.05));
      c.song = now + this.span(5, 13);
    }
    if (now > c.chirp) {
      far(this.take('chirp'), this.span(0.018, 0.04), this.span(-0.9, 0.9), this.span(0.9, 1.08));
      c.chirp = now + this.span(6, 16);
    }
    if (now > c.coo) {
      far('coo', this.span(0.05, 0.09), this.span(-0.8, 0.8), this.span(0.95, 1.05));
      c.coo = now + this.span(16, 34);
    }
  }

  private music(run: Run, now: number): void {
    const lit = run.track.lanterns.filter((l) => l <= run.lantern).length;
    // After a hidden tab the clock may have run on; pick up from here rather than playing every missed bar at once.
    if (this.nextBar < now - 0.5) this.nextBar = now + 0.1;
    while (this.nextBar < now + 0.25) {
      if (run.phase !== 'finished') for (const n of barNotes(this.bar, this.rng)) if (lit >= LAYERS[n.instrument]) this.note(n, this.nextBar, this.breath);
      this.bar++;
      this.nextBar += BAR;
    }
  }

  private note(n: Note, from: number, out: AudioNode): void {
    const LEVEL: Record<Instrument, number> = { box: 0.3, pluck: 0.32, bass: 0.36, pad: 0.1, shake: 0.09, reed: 0.1 };
    this.play(n.instrument, from + n.at, n.gain * LEVEL[n.instrument], { rate: 2 ** ((n.midi - ROOT[n.instrument]) / 12), pan: n.pan ?? 0, echo: n.gain * LEVEL[n.instrument] * 0.5, out });
  }
}
