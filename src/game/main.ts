import * as THREE from 'three/webgpu';
import { Bot } from '../sim/bot.ts';
import { rad } from '../sim/math.ts';
import { NO_INPUT, spawnRider } from '../sim/rider.ts';
import type { Rider, RiderInput } from '../sim/rider.ts';
import { Run } from '../sim/run.ts';
import { TRACKS } from '../sim/tracks.ts';
import type { TrackId } from '../sim/tracks.ts';
import { DT, tuning } from '../sim/tuning.ts';
import type { AssistMode } from '../sim/tuning.ts';
import { RideCamera, fadeBlockers } from './camera.ts';
import { DebugPanel } from './debug.ts';
import { Input } from './input.ts';
import { MouseRig } from './mouse.ts';
import { SCENES, contactSheet } from './shots.ts';
import { Tumbles } from './tumble.ts';
import { blendPose } from './view.ts';
import type { Pose } from './view.ts';
import { buildWorld } from './world.ts';

const query = new URLSearchParams(location.search);
const trackId = query.get('track') ?? 'm1';
const track = TRACKS[(trackId in TRACKS ? trackId : 'm1') as TrackId]();
const mode = query.get('mode');
const run = new Run(track, (['cosy', 'classic', 'pure'] as string[]).includes(mode ?? '') ? (mode as AssistMode) : 'classic');

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const clock = document.querySelector<HTMLDivElement>('#time')!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: query.has('webgl') });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const scene = new THREE.Scene();
const sky = new THREE.Color(0xc9cfd4);
scene.background = sky;
scene.fog = new THREE.Fog(sky, 25, 130);
scene.add(new THREE.HemisphereLight(0xe8eef4, 0x8a857e, 1.7));
const sun = new THREE.DirectionalLight(0xffffff, 2.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -16, right: 16, top: 16, bottom: -16, near: 1, far: 70 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const world = buildWorld(track);
const rig = new MouseRig();
const tumbles = new Tumbles(track);
scene.add(world.group, rig.root, tumbles.group);
const blockers = world.lanterns.map((l) => ({ position: l.position, materials: [l.lamp, l.post] }));

const view = new RideCamera();
const input = new Input(canvas);
let bot = query.has('bot') ? new Bot(Number(query.get('bot')) || 1) : null;

let before: Rider = { ...run.rider };
let spawns = run.spawns;
let landings = 0;
let fallsSeen = 0;
let pose: Pose = blendPose(before, run.rider, 1, 0, 0);

function resize(): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  renderer.setSize(innerWidth, innerHeight, false);
  view.camera.aspect = innerWidth / innerHeight;
  view.camera.updateProjectionMatrix();
}
addEventListener('resize', resize);

/** One fixed simulation step, plus the one-off events the picture needs to know about. */
function tick(keys: RiderInput): void {
  before = { ...run.rider };
  const wasHopped = run.rider.hopped;
  run.step(keys);
  const r = run.rider;
  if (run.spawns !== spawns) {
    spawns = run.spawns;
    before = { ...r };
    landings = r.landings;
    rig.root.visible = true;
    rig.reset(r.v);
    bot?.reset();
    pose = blendPose(r, r, 1, track.at(r.s).grade, 0);
    view.cut(pose, track);
  }
  if (r.hopped && !wasHopped) rig.hop();
  if (r.landings > landings) {
    landings = r.landings;
    rig.land(r.impact);
  }
  if (run.falls.length > fallsSeen && tumbles.start(r)) rig.root.visible = false;
  fallsSeen = run.falls.length;
}

function present(alpha: number, dt: number): void {
  if (run.phase !== 'down') {
    pose = blendPose(before, run.rider, alpha, track.at(run.rider.s).grade, run.danger);
    view.update(pose, track, dt);
  } else if (tumbles.focus) {
    // Watch the mouse go, without chasing it off the roof.
    const f = tumbles.focus;
    const k = 1 - Math.exp(-3 * dt);
    pose = { ...pose, x: pose.x + (f.x - pose.x) * k, y: pose.y + (Math.max(f.y - 1.2, before.y - 3) - pose.y) * k * 0.4, z: pose.z + (f.z - pose.z) * k, phi: 0 };
    view.update(pose, track, dt);
  }
  if (rig.root.visible) rig.update(pose, dt);
  tumbles.update(dt);
  for (const l of world.lanterns) l.lamp.emissiveIntensity = l.s <= run.lantern ? 1.6 : 0;
  const target = new THREE.Vector3(pose.x, pose.y + 1.2, pose.z);
  fadeBlockers(view.camera.position, target, blockers);
  sun.target.position.set(pose.x, pose.y, pose.z);
  sun.position.set(pose.x - 14, pose.y + 26, pose.z + 11);
}

/** For the pictures: put the rider somewhere exact. */
function stage(s: number, set: Partial<Rider> = {}): void {
  run.rider = { ...spawnRider(track, s, 5), ...set };
  const p = track.point(s, run.rider.e);
  run.rider.x = p.x;
  run.rider.z = p.z;
  run.phase = 'riding';
  before = { ...run.rider };
  fallsSeen = run.falls.length;
  landings = run.rider.landings;
  rig.root.visible = true;
  rig.reset(run.rider.v);
  pose = blendPose(run.rider, run.rider, 1, track.at(s).grade, 0);
  view.cut(pose, track);
  present(1, 0);
}
function advance(seconds: number, keys: (t: number) => RiderInput = () => NO_INPUT): void {
  for (let i = 0; i < Math.round(seconds / DT); i += 2) {
    tick(keys(i * DT));
    tick({ ...keys((i + 1) * DT), hop: false });
    present(1, DT * 2);
  }
}

const frames: number[] = [];
const cost: number[] = [];
function stats(): string {
  const last = [...frames.slice(-240)].sort((a, b) => b - a);
  const mean = last.reduce((a, b) => a + b, 0) / Math.max(1, last.length);
  const r = run.rider;
  return [
    `${(1000 / mean).toFixed(0)} fps   worst 1% ${(last[Math.floor(last.length / 100)] ?? 0).toFixed(1)} ms   ${renderer.info.render.drawCalls} draws   ${(renderer.info.render.triangles / 1000).toFixed(0)}k tris`,
    `speed ${r.v.toFixed(1)}   lean ${((r.phi * 180) / Math.PI).toFixed(0)}   off centre ${r.e.toFixed(2)}   at ${r.s.toFixed(0)} m`,
    `trouble ${run.danger.toFixed(2)}   falls ${run.falls.length}   ${run.falls.at(-1) ? `last: ${run.falls.at(-1)!.cause}` : ''}`,
  ].join('\n');
}

const panel = new DebugPanel({
  run, stats,
  reducedMotion: () => view.reducedMotion,
  setReducedMotion: (on) => (view.reducedMotion = on),
});

let previous = 0;
let debt = 0;
function frame(now: number): void {
  const elapsed = previous ? now - previous : 16.7;
  previous = now;
  if (elapsed < 1000) frames.push(elapsed);
  if (frames.length > 20000) frames.splice(0, 10000);
  const started = performance.now();
  // After a long pause (a hidden tab), carry on rather than jump.
  const dt = Math.min(elapsed / 1000, 0.1);
  const keys = input.read();
  if (input.takeRetry()) {
    if (run.phase === 'finished') run.restart();
    else run.respawn();
  }
  if (run.phase === 'finished' && run.phaseTime > 3) run.restart();
  debt += dt;
  while (debt >= DT) {
    tick(bot ? bot.next(run) : keys);
    if (keys.hop) {
      keys.hop = false;
      input.hopUsed();
    }
    debt -= DT;
  }
  present(debt / DT, dt);
  renderer.render(scene, view.camera);
  cost.push(performance.now() - started);
  if (cost.length > 20000) cost.splice(0, 10000);
  const t = run.time;
  clock.textContent = `${Math.floor(t / 60)}:${(t % 60).toFixed(1).padStart(4, '0')}`;
  // The time fades once you are under way and comes back at the finish.
  clock.style.opacity = run.phase === 'finished' || t % 30 < 4 ? '1' : '0.25';
  panel.update();
}

const stageKit = { run, track, stage, advance, tumbles, rad, rig, tick, present, render: () => renderer.render(scene, view.camera), canvas };
export type StageKit = typeof stageKit;

resize();
const rapierReady = tumbles.load();
await renderer.init();
const shot = query.get('shot');
const sheet = query.get('sheet');
if (shot && SCENES[shot]) {
  await rapierReady;
  clock.hidden = true;
  SCENES[shot](stageKit);
  renderer.setAnimationLoop(() => renderer.render(scene, view.camera));
} else if (sheet) {
  await rapierReady;
  clock.hidden = true;
  renderer.setAnimationLoop(() => {});
  await contactSheet(sheet, stageKit);
} else {
  view.cut(pose, track);
  renderer.setAnimationLoop(frame);
}
document.documentElement.dataset.ready = 'yes';
Object.assign(window, {
  crumbwheel: {
    ...stageKit, tuning, view, frames, cost, stats, renderer,
    setBot: (seed: number | null) => (bot = seed === null ? null : new Bot(seed)),
  },
});
