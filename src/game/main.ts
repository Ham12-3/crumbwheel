import * as THREE from 'three/webgpu';
import { Bot } from '../sim/bot.ts';
import { rad } from '../sim/math.ts';
import { NO_INPUT, spawnRider } from '../sim/rider.ts';
import { phoneThrottle } from '../sim/pace.ts';
import type { Rider, RiderInput } from '../sim/rider.ts';
import { Run } from '../sim/run.ts';
import { LEVELS, TRACKS } from '../sim/tracks.ts';
import type { TrackId } from '../sim/tracks.ts';
import { DT, tuning } from '../sim/tuning.ts';
import type { AssistMode } from '../sim/tuning.ts';
import { RideCamera, fadeBlockers } from './camera.ts';
import { DebugPanel } from './debug.ts';
import { Hud, TOUCH } from './hud.ts';
import type { Result } from './hud.ts';
import { Input } from './input.ts';
import { Sound } from '../audio/sound.ts';
import { MouseRig } from './mouse.ts';
import { makeMouseArt } from './art/body.ts';
import * as places from './art/places.ts';
import { buildRooftops } from './art/rooftops.ts';
import { makePerils } from './art/perils.ts';
import { makeGhost } from './art/ghost.ts';
import { makeTea, teaware } from './art/tea.ts';
import { makeTower } from './art/tower.ts';
import { makeSugar } from './art/sugar.ts';
import { loadAssets } from './art/assets.ts';
import { makeFog, makeLight } from './art/light.ts';
import { makeMaterials } from './art/materials.ts';
import { makePost } from './art/post.ts';
import { T } from './art/tsl.ts';
import { AutoScale, pickQuality } from './art/quality.ts';
import { CORNER_VIEWS, SCENES, contactSheet } from './shots.ts';
import { Tumbles } from './tumble.ts';
import { GhostWriter, keepBest, loadBest, medalFor, nextMedal, roadMark } from './records.ts';
import type { Best, Medal } from './records.ts';
import { UserTest } from './usertest.ts';
import { blendPose } from './view.ts';
import type { Pose } from './view.ts';
import { buildWorld } from './world.ts';

const query = new URLSearchParams(location.search);
const asked = query.get('track') ?? (CORNER_VIEWS.has(query.get('shot') ?? '') ? 'corner' : 'sill');
const trackId = (asked in TRACKS ? asked : 'sill') as TrackId;
const track = TRACKS[trackId]();
const mode = query.get('mode');
const run = new Run(track, (['cosy', 'classic', 'pure'] as string[]).includes(mode ?? '') ? (mode as AssistMode) : 'classic');

const canvas = document.querySelector<HTMLCanvasElement>('#view')!;
const renderer = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: query.has('webgl') });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.info.autoReset = false;
await renderer.init();

/** All three levels are dressed for Christmas. ?plain shows them without. */
const festive = (LEVELS as readonly string[]).includes(trackId) && !query.has('plain');
const quality = pickQuality(query.get('quality'));
/** Whether anything here moves or breaks. */
const danger = trackId in places && track.planks.length + track.spoons.length + track.gulls.length + track.winds.length + track.puddles.length > 0;
const assets = await loadAssets(renderer, { festive, perils: danger, tea: track.saucers.length > 0, tower: track.hands.length > 0 });
const looks = makeMaterials(assets.textures, festive, danger);
looks.named.teaware = teaware(assets.textures);
const place = (places as Partial<Record<TrackId, places.Place>>)[trackId];
const light = makeLight(assets.textures, quality, place?.sunrise);
const scene = new THREE.Scene();
scene.add(light.dome, light.sun, light.sun.target);
light.bake(renderer, scene);
(scene as THREE.Scene & { fogNode: unknown }).fogNode = makeFog(assets.textures);

/** ?upto=light|materials|detail shows the picture as it was after each step of building it. */
const upto = query.get('upto') ?? 'effects';
const stages = { detail: upto === 'detail' || upto === 'effects', effects: upto === 'effects', festive, ...(track.winds.length ? { wind: T.uniform(0) } : {}) };
const world = place ? buildRooftops(track, place, assets, looks, stages) : buildWorld(track);
const perils = danger && looks.bend && looks.shade ? makePerils(track, assets, looks, looks.bend, stages.wind ?? { value: 0 }, looks.shade) : null;
const mouseArt = makeMouseArt(assets, looks, quality);
const rig = new MouseRig(mouseArt);
const tumbles = new Tumbles(track, mouseArt, place?.tower);
const sugar = makeSugar(track, assets, looks);
const ghost = makeGhost(track);
scene.add(world.group, sugar.group, ghost.group, rig.root, tumbles.group);
if (perils) scene.add(perils.group);
const clockwork = place?.tower ? makeTower(track, assets, looks.named.teaware) : null;
if (clockwork) scene.add(clockwork.group);
const service = place?.table ? makeTea(track, place, assets, looks.named.teaware) : null;
if (service) scene.add(service.group);
if (upto === 'light') {
  const clay = new THREE.MeshStandardNodeMaterial({ color: 0x9a958e, roughness: 0.9 });
  scene.traverse((o) => {
    const m = o as THREE.Mesh;
    if (m.isMesh && o !== light.dome) {
      if (m.material === mouseArt.mats.fur) m.visible = false;
      else m.material = clay;
    }
  });
}
const blockers = world.lanterns;

const view = new RideCamera();
const input = new Input(canvas);
input.onGlass = TOUCH;
let bot = query.has('bot') ? new Bot(Number(query.get('bot')) || 1) : null;

const post = makePost(renderer, scene, view.camera, stages.effects ? quality : { ...quality, focus: false });
const auto = new AutoScale(1000 / 60);
const draw = (): void => {
  renderer.info.reset();
  post.render();
};

/** How far up the sun is, 0 to 1, on the level where it climbs. */
let risen = 0;
let before: Rider = { ...run.rider };
let spawns = run.spawns;
let landings = 0;
let fallsSeen = 0;
let pose: Pose = blendPose(before, run.rider, 1, 0, 0);

function resize(): void {
  renderer.setPixelRatio(Math.min(devicePixelRatio, quality.maxRatio) * auto.scale);
  renderer.setSize(innerWidth, innerHeight, false);
  view.camera.aspect = innerWidth / innerHeight;
  view.camera.updateProjectionMatrix();
  light.resized();
}
addEventListener('resize', resize);

/** Best rides are kept for real levels ridden by a person. */
const road = roadMark(track);
const ranked = (LEVELS as readonly string[]).includes(trackId);
const onTouch = TOUCH;
const writer = new GhostWriter();
let best: Best | null = null;
/** The ghost raced this time. A new best takes its place on the next ride, not halfway through this one. */
let rival: Best | null = null;
let filed = false;
let result: Result | null = null;
let ghosts = true;
try {
  ghosts = localStorage.getItem('crumbwheel.ghost') !== 'off';
  if (ranked) rival = best = loadBest(localStorage, trackId, road);
} catch {
  // No storage, no ghost.
}
function file(): void {
  filed = true;
  if (!ranked) return;
  const seconds = run.time;
  const before = best;
  if (!bot) {
    try {
      keepBest(localStorage, trackId, road, seconds, writer.ghost);
    } catch {
      // Then it is only on the card.
    }
    if (!best || seconds < best.seconds) best = { seconds, road, ghost: writer.ghost };
  }
  result = { medal: medalFor(trackId, seconds, onTouch), next: nextMedal(trackId, seconds, onTouch), before: before?.seconds ?? null };
}

/** One fixed simulation step, plus the one-off events the picture needs to know about. */
function tick(keys: RiderInput): void {
  before = { ...run.rider };
  const wasHopped = run.rider.hopped;
  run.step(keys);
  writer.step(run);
  if (run.phase === 'finished' && !filed) file();
  if (run.phase !== 'finished') filed = false;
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
  if (run.falls.length > fallsSeen && tumbles.start(r, rig.snapshot(), run.hazards.clock)) rig.root.visible = false;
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
  for (const l of world.lanterns) l.light(l.s <= run.lantern ? 1 : 0);
  world.update?.(dt, pose.x, pose.y, pose.z, run.lantern);
  perils?.update(run, dt);
  service?.update(run, dt);
  clockwork?.update(run);
  if (run.time < 0.1) rival = best;
  ghost.update(ghosts && run.phase !== 'finished' ? rival?.ghost ?? null : null, run.time, run.rider.s);
  sugar.update(run, dt);
  const target = new THREE.Vector3(pose.x, pose.y + 1.2, pose.z);
  fadeBlockers(view.camera.position, target, blockers);
  if (place?.sunrise) {
    // It never goes back down, except when you start again, and it moves too slowly to see it happen.
    const t = Math.min(1, run.rider.s / track.finish);
    risen = dt === 0 || run.time < 0.1 ? t : Math.max(risen, Math.min(t, risen + dt * 0.03));
    light.rise(risen);
  }
  light.follow(pose.x, pose.y, pose.z);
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

const MOTION = 'crumbwheel.motion';
function setReducedMotion(on: boolean): void {
  view.reducedMotion = on;
  try {
    localStorage.setItem(MOTION, on ? 'reduced' : 'full');
  } catch {
    // Storage can be refused in private windows. It still holds for this visit.
  }
}
try {
  const wish = localStorage.getItem(MOTION);
  if (wish) view.reducedMotion = wish === 'reduced';
} catch {
  // Then the system setting decides.
}
const GHOST = 'crumbwheel.ghost';
function setGhosts(on: boolean): void {
  ghosts = on;
  try {
    localStorage.setItem(GHOST, on ? 'on' : 'off');
  } catch {
    // It holds for this visit.
  }
}
const HELP = 'crumbwheel.help';
function setHelp(help: AssistMode): void {
  run.mode = help;
  try {
    localStorage.setItem(HELP, help);
  } catch {
    // It holds for this visit.
  }
}
try {
  const wish = localStorage.getItem(HELP);
  if (!mode && wish && ['cosy', 'classic', 'pure'].includes(wish)) run.mode = wish as AssistMode;
} catch {
  // Then it is Normal.
}
const panel = new DebugPanel({
  run, stats,
  reducedMotion: () => view.reducedMotion,
  setReducedMotion,
});
const sound = new Sound();
/** The same address with another level in it, so other choices carry over. */
const levels = LEVELS.map((id) => {
  const q = new URLSearchParams(query);
  for (const k of ['shot', 'sheet', 'bot']) q.delete(k);
  q.set('track', id);
  const t = TRACKS[id]();
  /** Read each time, because this ride may change it. */
  const medal = (): Medal | null => {
    try {
      const b = loadBest(localStorage, id, roadMark(t));
      return b && medalFor(id, b.seconds, onTouch);
    } catch {
      return null;
    }
  };
  return { name: t.name, href: `?${q}`, here: id === trackId, medal };
});
const hud = new Hud({ run, sound, festive, levels, again: () => run.restart(), reducedMotion: () => view.reducedMotion, setReducedMotion, setHelp, input, ghosts: () => ghosts, setGhosts, result: () => result });
/** ?test: a usability session, for people trying the game for the first time. */
const userTest = query.has('test') ? new UserTest(trackId, levels[levels.findIndex((l) => l.here) + 1]?.href, run, hud, input) : null;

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
  const pressed = { ...keys };
  if (input.takePause()) hud.pause(!hud.paused);
  const retry = input.takeRetry();
  const still = hud.paused || hud.waiting;
  if (still) {
    input.hopUsed();
    keys.hop = false;
  } else if (run.phase === 'finished') {
    // A hop or a tap rides again, once the card has been up long enough to read.
    if (retry || (keys.hop && run.phaseTime > 1.4) || (bot && run.phaseTime > 6)) run.restart();
    input.hopUsed();
    keys.hop = false;
  } else if (retry) run.respawn();
  if (!still) debt += dt;
  while (debt >= DT) {
    const minding = !bot && keys.throttle === 0 && (input.onGlass || input.tilt.lean !== null);
    tick(bot ? bot.next(run) : minding ? { ...keys, throttle: phoneThrottle(track, run.hazards.clock, run.rider) } : keys);
    if (keys.hop) {
      keys.hop = false;
      input.hopUsed();
    }
    debt -= DT;
  }
  present(debt / DT, still ? 0 : dt);
  sound.follow(run);
  userTest?.follow(run, pressed, elapsed);
  draw();
  if (!query.has('fixed') && auto.frame(elapsed)) resize();
  cost.push(performance.now() - started);
  if (cost.length > 20000) cost.splice(0, 10000);
  hud.update(now / 1000, bot ? null : pressed);
  panel.update();
}

const stageKit = { perils, service, clockwork, light, view, run, track, stage, advance, tumbles, rad, rig, tick, present, render: draw, canvas };
export type StageKit = typeof stageKit;

/**
 * Whatever the graphics card sees for the first time, it has to build, and that takes long enough to feel.
 * So before the ride starts it is shown everything in the level at once, near and far versions alike.
 */
async function warmUp(): Promise<void> {
  const { device } = renderer.backend as unknown as { device?: { queue: { onSubmittedWorkDone(): Promise<void> } } };
  // One fall as well, or the first real one would stutter.
  await rapierReady;
  if (tumbles.start(run.rider, rig.snapshot(), run.hazards.clock)) tumbles.update(1 / 60);
  const was = new Map<THREE.Object3D, [boolean, boolean]>();
  scene.traverse((o) => {
    if (o === light.sun || o === light.sun.target) return;
    was.set(o, [o.visible, o.frustumCulled]);
    o.visible = true;
    o.frustumCulled = false;
  });
  for (let i = 0; i < 3; i++) {
    if (i === 1) for (const [o, [visible, culled]] of was) {
      o.visible = visible;
      o.frustumCulled = culled;
    }
    if (i === 2) tumbles.clear();
    draw();
    await device?.queue.onSubmittedWorkDone();
    await new Promise((r) => setTimeout(r, 0));
  }
}

resize();
const rapierReady = tumbles.load();
const shot = query.get('shot');
const sheet = query.get('sheet');
if (shot && SCENES[shot]) {
  await rapierReady;
  hud.hide();
  SCENES[shot](stageKit);
  renderer.setAnimationLoop(draw);
} else if (sheet) {
  await rapierReady;
  hud.hide();
  renderer.setAnimationLoop(() => {});
  await contactSheet(sheet, stageKit);
} else {
  view.cut(pose, track);
  present(1, 0);
  await warmUp();
  if (userTest && !bot) void userTest.intro().then(() => hud.welcome());
  else if (!bot) void hud.welcome();
  renderer.setAnimationLoop(frame);
}
document.documentElement.dataset.ready = 'yes';
Object.assign(window, {
  crumbwheel: {
    ...stageKit, namedMats: looks.named, tuning, view, hud, input, sound, frames, cost, stats, renderer, scene, auto, quality,
    setBot: (seed: number | null) => (bot = seed === null ? null : new Bot(seed)),
  },
});
