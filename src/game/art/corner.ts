/** The beauty corner: a waffle road leaving a slate ridge, with the terraces of London standing in fog. One unit is about 5 cm. */
import * as THREE from 'three/webgpu';
import { makeRng } from '../../sim/math.ts';
import type { Track } from '../../sim/track.ts';
import type { World } from '../world.ts';
import type { Assets } from './assets.ts';
import { FOG_TOP, air, fogRipple, sunDir } from './light.ts';
import { lanternLook } from './materials.ts';
import type { Materials } from './materials.ts';
import { NO_AO_LAYER } from './post.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';
import { SLAB_LENGTH, THICKNESS, buildWaffle, noise2 } from './waffle.ts';

const RIDGE_Y = -2.5;
const PITCH = (37 * Math.PI) / 180;
const EAVES = 73;
/** Height of our own roof under any point. */
const roofY = (z: number): number => RIDGE_Y - 1.0 - Math.abs(z) * Math.tan(PITCH);

export interface Stage { detail: boolean; effects: boolean }

export function buildCorner(track: Track, assets: Assets, mats: Materials, stage: Stage): World {
  const group = new THREE.Group();
  const { props, textures } = assets;
  const rng = makeRng(20);
  const span = (a: number, b: number): number => a + (b - a) * rng();
  const o = new THREE.Object3D();
  o.rotation.order = 'YZX';

  /** Many copies of one prop. */
  const scatter = (name: string, matrices: THREE.Matrix4[], cast: boolean, material?: THREE.Material): void => {
    if (!matrices.length) return;
    for (const p of props[name]!) {
      const mesh = new THREE.InstancedMesh(p.geometry, material ?? mats.named[p.material]!, matrices.length);
      matrices.forEach((m, i) => mesh.setMatrixAt(i, m));
      mesh.castShadow = cast;
      mesh.receiveShadow = true;
      mesh.computeBoundingSphere();
      group.add(mesh);
    }
  };
  const at = (x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0], scale: number | [number, number, number] = 1): THREE.Matrix4 => {
    o.position.set(x, y, z);
    o.rotation.set(...turn);
    if (typeof scale === 'number') o.scale.setScalar(scale);
    else o.scale.set(...scale);
    o.updateMatrix();
    return o.matrix.clone();
  };

  group.add(buildWaffle(track, mats.waffle));

  // --- Our roof: overlapping slates, laid course by course, with slips and gaps.
  const near = (x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0; i < track.samples.length; i += 10) best = Math.min(best, Math.hypot(track.samples[i]!.x - x, track.samples[i]!.z - z));
    return best;
  };
  const slates: THREE.Matrix4[][] = Array.from({ length: 12 }, () => []);
  const WIDE = 5.62;
  const GAUGE = 4.35;
  const SLATE = 9.8;
  const x0 = -24;
  const x1 = 96;
  const mosses: THREE.Matrix4[][] = [[], [], [], []];
  for (const side of [-1, 1]) for (let row = 0; row * GAUGE < EAVES; row++) for (let c = 0; ; c++) {
    const x = x0 + (c + (row % 2) * 0.5) * WIDE;
    if (x > x1) break;
    const down = row * GAUGE + 0.6;
    const sag = noise2(x * 0.05, row * 0.3 + side * 9, 3) * 0.28;
    const slip = rng() < 0.035 ? span(0.5, 1.6) : span(-0.08, 0.1);
    const y = RIDGE_Y - 0.62 - (down + slip) * Math.sin(PITCH) + sag;
    const z = side * (down + slip) * Math.cos(PITCH);
    // Local x runs down the slope; each slate rides up on the course below it.
    const m = at(x, y, z, [0, (-side * Math.PI) / 2, 0]);
    const tilt = new THREE.Matrix4().makeRotationZ(-PITCH + 0.094 + span(-0.006, 0.016));
    const spin = new THREE.Matrix4().makeRotationY(span(-0.013, 0.013) + (slip > 0.4 ? span(-0.07, 0.07) : 0));
    m.multiply(tilt).multiply(spin);
    const close = near(x, z) < 20;
    // Slates past the end of the view, or below the fog, are never seen.
    if (y < -38) continue;
    slates[Math.floor(rng() * 6) + (close ? 0 : 6)]!.push(m);
    if (stage.detail && close && row > 0 && rng() < 0.72) {
      // Moss grows where water lingers: along the lower lip, most of all at the corners.
      const n = 1 + Math.floor(rng() * 2.6);
      for (let i = 0; i < n; i++) {
        const wide = span(0.22, 0.6) * (rng() < 0.15 ? 1.7 : 1);
        const across = rng() < 0.6 ? Math.sign(rng() - 0.5) * (2.6 - wide * 0.8) : span(-2, 2);
        const spot = at(SLATE - span(0.35, 0.6), 0.16, across, [0, span(-0.12, 0.12), -0.1], [span(0.28, 0.5), span(0.09, 0.16), wide]);
        mosses[Math.floor(rng() * 4)]!.push(m.clone().multiply(spot));
      }
    }
  }
  slates.forEach((list, i) => scatter(`slate${i % 6}`, list, i < 6));
  mosses.forEach((list, i) => scatter(`moss${i}`, list, true));
  const ridges: THREE.Matrix4[] = [];
  for (let x = x0; x < x1; x += 8.9) ridges.push(at(x, RIDGE_Y - 0.08 + noise2(x * 0.05, 9, 3) * 0.2, 0, [span(-0.03, 0.03), span(-0.012, 0.012), span(-0.008, 0.008)]));
  scatter('ridge', ridges, true, mats.named.ridge);
  // The dark underside, so no light shows between slates.
  const felt = new THREE.Mesh(new THREE.BufferGeometry(), mats.named.soot!);
  const drop = EAVES * Math.sin(PITCH);
  const outw = EAVES * Math.cos(PITCH);
  const fy = RIDGE_Y - 1.5;
  felt.geometry.setAttribute('position', new THREE.Float32BufferAttribute([x0, fy, 0, x1, fy, 0, x1, fy - drop, outw, x0, fy - drop, outw, x1, fy - drop, -outw, x0, fy - drop, -outw], 3));
  felt.geometry.setIndex([0, 3, 2, 0, 2, 1, 0, 1, 4, 0, 4, 5]);
  felt.geometry.computeVertexNormals();
  group.add(felt);

  // --- Chimney stacks: one on the corner, more marching away along the ridge.
  scatter('stack', [at(47, -30, 24), at(97, -23, -3, [0, 0.01, 0]), at(-21, -30, -34, [0, 0.02, 0])], true);

  // --- Terraces standing in the fog. Each row runs along x, so the houses are turned a quarter.
  const houses: THREE.Matrix4[] = [];
  const distant: THREE.Matrix4[] = [];
  const quarter = Math.PI / 2;
  for (let x = 146; x < 1000; x += 100) (x < 300 ? houses : distant).push(at(x, -4 - span(0, 7), 0, [0, quarter + span(-0.01, 0.01), 0]));
  for (const z of [-330, -560, -830, 320, 580]) {
    const step = span(-10, 6);
    for (let x = -160 + span(0, 90); x < 1700; x += 100.5) {
      if (rng() < 0.05) continue;
      // Window bars and frames cannot be seen from the far rows.
      (Math.abs(z) < 400 && x > 60 && x < 460 ? houses : distant).push(at(x, -9 + step + span(-7, 5) - Math.abs(z) * 0.006, z + span(-3, 3), [0, quarter + (z < 0 ? 0 : Math.PI), 0], [1, 1, 1]));
    }
  }
  scatter('terrace', houses, false);
  props.terraceFar = props.terrace!.filter((p) => ['farslate', 'wall', 'stone', 'pot'].includes(p.material));
  scatter('terraceFar', distant, false);
  scatter('spire', [at(690, -34, -655, [0, 0.3, 0], 1.25), at(1180, -40, 330, [0, 0.2, 0], 1.1)], false);
  const aerials: THREE.Matrix4[] = [at(66, RIDGE_Y - 8, -11, [0.03, 0.5, -0.05], 0.62)];
  houses.forEach((h, i) => {
    if (i % 2) return;
    const p = new THREE.Vector3(span(-14, 14), 30, 50).applyMatrix4(h);
    aerials.push(at(p.x, p.y, p.z, [span(-0.06, 0.06), span(0, 6), span(-0.06, 0.06)], span(0.8, 1.3)));
  });
  if (stage.detail) scatter('aerial', aerials, false);

  // --- Chopstick trestles, lashed with twine, hold every joint up.
  const stick = new THREE.CylinderGeometry(0.062, 0.078, 1, 12, 1).translate(0, 0.5, 0);
  stick.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(stick.getAttribute('position').count * 3).fill(1), 3));
  const sticks: THREE.Matrix4[] = [];
  const knots: THREE.Matrix4[] = [];
  const between = (a: THREE.Vector3, b: THREE.Vector3, thick = 1): void => {
    const d = b.clone().sub(a);
    o.position.copy(a);
    o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
    o.scale.set(thick, d.length(), thick);
    o.updateMatrix();
    sticks.push(o.matrix.clone());
  };
  for (let s = 0; s <= track.length + 0.01; s += SLAB_LENGTH) {
    const q = track.at(Math.min(s, track.length - 0.2));
    const place = (e: number, y: number, lean = 0): THREE.Vector3 => new THREE.Vector3(q.x - Math.sin(q.heading) * e + Math.cos(q.heading) * lean, y, q.z + Math.cos(q.heading) * e + Math.sin(q.heading) * lean);
    const under = q.y - THICKNESS - 0.02;
    between(place(-2.25, under, span(-0.05, 0.05)), place(2.25, under + span(-0.02, 0.02), span(-0.05, 0.05)), 1.1);
    const feet = [-1, 1].map((side) => {
      const head = place(side * 1.55, under + 0.16, 0.13);
      const foot = place(side * 1.95, 0, 0.13 + span(-0.1, 0.1));
      foot.y = roofY(foot.z) - 0.25;
      between(foot, head);
      const k = place(side * 1.56, under - 0.02, 0.06);
      knots.push(at(k.x, k.y, k.z, [0, -q.heading, 0]));
      return { foot, head };
    });
    const tall = under - Math.min(feet[0]!.foot.y, feet[1]!.foot.y);
    if (tall > 3.2) {
      const mid = (f: { foot: THREE.Vector3; head: THREE.Vector3 }, t: number): THREE.Vector3 => f.foot.clone().lerp(f.head, t);
      between(mid(feet[0]!, 0.35), mid(feet[1]!, 0.9), 0.8);
      between(mid(feet[1]!, 0.35), mid(feet[0]!, 0.9), 0.8);
    }
  }
  const legs = new THREE.InstancedMesh(stick, mats.named.wood!, sticks.length);
  sticks.forEach((m, i) => legs.setMatrixAt(i, m));
  legs.castShadow = legs.receiveShadow = true;
  legs.computeBoundingSphere();
  group.add(legs);
  const wrap = new THREE.TorusGeometry(0.105, 0.02, 6, 14);
  const lash = new THREE.InstancedMesh(wrap, mats.named.twine!, knots.length * 5);
  knots.forEach((m, i) => {
    for (let k = 0; k < 5; k++) {
      const local = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k % 2 ? 0.75 : -0.75, k > 2 ? 1.2 : 0, 0)).setPosition(0, (k - 2) * 0.028, 0);
      lash.setMatrixAt(i * 5 + k, m.clone().multiply(local));
    }
  });
  wrap.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(wrap.getAttribute('position').count * 3).fill(1), 3));
  lash.castShadow = lash.receiveShadow = true;
  lash.computeBoundingSphere();
  group.add(lash);

  // --- Lanterns.
  const lanterns: World['lanterns'] = track.lanterns.map((s) => {
    const q = track.at(s);
    const p = track.point(s, -q.width / 2 + 0.17);
    const look = lanternLook(mats);
    const g = new THREE.Group();
    for (const piece of props.lantern!) {
      const mesh = new THREE.Mesh(piece.geometry, look.materials[piece.material]!);
      const solid = !['glass', 'flame'].includes(piece.material);
      mesh.castShadow = mesh.receiveShadow = solid;
      if (!solid) mesh.layers.set(NO_AO_LAYER);
      if (piece.material === 'glass') mesh.renderOrder = 3;
      g.add(mesh);
    }
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = -q.heading + 0.25;
    if (stage.detail) group.add(g);
    const lamp = new THREE.Vector3(0, 2.02, -0.5).applyEuler(g.rotation).add(g.position);
    return { s, position: new THREE.Vector3(p.x, p.y + 1.4, p.z), lamp, light: (on: number) => (look.lit.value = on), fade: (a: number) => (look.fade.value = a) };
  });
  const candle = new THREE.PointLight(0xff9a45, 0, 9, 2);
  group.add(candle);

  if (stage.detail) dress(track, group, mats, assets, scatter, at, rng);
  const fogSheets = stage.effects ? makeFogSea(assets) : [];
  fogSheets.forEach((m) => group.add(m));
  if (stage.effects) group.add(makeMotes());
  void textures;

  return {
    group, lanterns,
    update: (_dt, _x, _z, lantern) => {
      const l = (lanterns as (World['lanterns'][number] & { lamp: THREE.Vector3 })[])[lantern < 0 ? 0 : lanterns.findIndex((q) => q.s === lantern)] ?? null;
      if (l && stage.detail) {
        candle.position.copy(l.lamp);
        candle.intensity = 5 + Math.sin(performance.now() * 0.011) * 0.3;
      }
    },
  };
}

/** Crumbs, sugar, dew, a feather and a ticket stub: the things that say how small this is. */
function dress(
  track: Track, group: THREE.Group, mats: Materials, assets: Assets,
  scatter: (name: string, m: THREE.Matrix4[], cast: boolean, material?: THREE.Material) => void,
  at: (x: number, y: number, z: number, turn?: [number, number, number], scale?: number | [number, number, number]) => THREE.Matrix4,
  rng: () => number,
): void {
  const span = (a: number, b: number): number => a + (b - a) * rng();
  const spin = (): [number, number, number] => [span(0, 6), span(0, 6), span(0, 6)];
  const inPocket = (u: number): number => Math.floor(u / 0.5) * 0.5 + 0.25 + span(-0.11, 0.11);
  const crumbs: THREE.Matrix4[][] = [[], [], [], []];
  const grains: THREE.Matrix4[] = [];
  for (let i = 0; i < 520; i++) {
    const heap = Math.floor(rng() * 14);
    const s = i % 3 ? span(0.5, track.length - 0.5) : 3 + heap * 3.7 + span(-0.8, 0.8);
    const side = rng() < 0.5 ? -1 : 1;
    const e = i % 3 ? span(-1.7, 1.7) : side * (1.05 + rng() * 0.65);
    const size = 0.01 + 0.036 * rng() ** 3;
    // Loose bits roll down into the pockets, or rest along the edge.
    const low = rng() < 0.75;
    const p = track.point(low ? inPocket(s) : s, low ? inPocket(e) : side * span(1.62, 1.72));
    crumbs[i % 4]!.push(at(p.x, p.y + (low ? -0.2 : 0.0) + size * 0.55, p.z, spin(), size));
  }
  for (let i = 0; i < 2600; i++) {
    const s = span(0.5, track.length - 0.5);
    const e = span(-1.8, 1.8);
    if (noise2(s * 0.55, e * 0.8, 31) < 0.05) continue;
    const onRidge = rng() < 0.4;
    const p = track.point(onRidge ? Math.round(s / 0.5) * 0.5 + span(-0.04, 0.04) : inPocket(s), onRidge ? e : inPocket(e));
    const size = span(0.007, 0.0135);
    grains.push(at(p.x, p.y + (onRidge ? 0.008 : -0.2) + size, p.z, spin(), size));
  }
  crumbs.forEach((m, i) => scatter(`crumb${i}`, m, true, mats.crumbs));
  const many = (g: THREE.BufferGeometry, m: THREE.Material, list: THREE.Matrix4[], cast: boolean): void => {
    const mesh = new THREE.InstancedMesh(g, m, list.length);
    list.forEach((x, i) => mesh.setMatrixAt(i, x));
    mesh.castShadow = cast;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    group.add(mesh);
  };
  many(new THREE.BoxGeometry(1.6, 1.6, 1.6), mats.sugar, grains, false);
  // Dew beads on the ridge tiles and slates.
  const dew: THREE.Matrix4[] = [];
  for (let i = 0; i < 700; i++) {
    const x = span(-4, 40);
    const a = span(-1.0, 1.0);
    const size = 0.02 + 0.055 * rng() ** 2;
    const w = 3.05 * 1.12;
    dew.push(at(x, RIDGE_Y - 0.08 + (Math.cos(a) - 1) * 3.05 * 1.25 + 3.05 * 0.16 + 0.015, Math.sin(a) * w, [a, 0, 0], [size, size * 0.6, size]));
  }
  const drops = new THREE.SphereGeometry(1, 10, 8);
  many(drops, mats.dew, dew, false);
  group.children.at(-1)!.layers.set(NO_AO_LAYER);

  const lay = (name: string, s: number, e: number, y: number, turn: [number, number, number], scale = 1): void => {
    const q = track.at(s);
    const p = track.point(s, e);
    scatter(name, [at(p.x, p.y + y, p.z, [turn[0], turn[1] - q.heading, turn[2]], scale)], true);
  };
  // Both lie at the edge, clear of the riding line.
  // The feather has come to rest on the ridge tiles, on the shady side.
  scatter('feather', [at(16.4, RIDGE_Y - 0.2, 1.85, [0.62, -0.32, -0.03], 1.1)], true);
  lay('ticket', 11.2, -1.62, 0.035, [0.05, 0.45, 0.03], 0.95);
  void assets;
}

/** The sea of fog: soft sheets sliding over one another, each lit from the sun's side. */
function makeFogSea(assets: Assets): THREE.Mesh[] {
  const { positionWorld, positionLocal, cameraPosition, texture, vec2, vec3, float, mix, smoothstep, normalize, time, dot, max, pow } = T;
  const maps = assets.textures;
  const plane = new THREE.PlaneGeometry(4400, 4400, 110, 110).rotateX(-Math.PI / 2).translate(900, 0, 0);
  return [-54, -49, -45, -41.5, -38.5, -36].map((y, i) => {
    const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
    const xz: Node = positionWorld.xz;
    const ray = positionWorld.sub(cameraPosition);
    const dir = normalize(ray);
    const far = ray.length();
    const flow = vec2(time.mul(0.0035 + i * 0.0007), time.mul(0.0012 * (i % 2 ? -1 : 1)));
    const look = (p: Node): Node => texture(maps.fog, p.mul(1 / (250 + i * 47)).add(flow).add(i * 0.37)).r.mul(0.6)
      .add(texture(maps.fog, p.mul(1 / (73 + i * 11)).sub(flow.mul(1.7)).add(i * 0.21)).b.mul(0.4));
    const n = look(xz);
    // Compare with the fog a little nearer the sun: where that is thinner, light gets in.
    const lit = n.sub(look(xz.add(vec2(sunDir.x, sunDir.z).mul(9)))).mul(2.6);
    const lift = fogRipple(maps, xz).mul(0.18);
    // The sheet heaves with the same swell as the fog itself, so it never cuts a straight line across a wall.
    m.positionNode = positionLocal.add(vec3(0, fogRipple(maps, positionLocal.xz, true).mul(17), 0));
    const cover = smoothstep(0.34 + i * 0.055, 0.72 + i * 0.035, n.add(lift));
    const warm = pow(max(dot(dir, sunDir).mul(0.5).add(0.5), 0), 5);
    m.colorNode = mix(air(dir), air(dir).mul(1.12), 0.5).add(mix(vec3(0.07, 0.08, 0.1), vec3(0.5, 0.29, 0.15), warm).mul(lit)).max(vec3(0.05));
    m.opacityNode = cover.mul(mix(0.92, 0.5, float(i / 5))).mul(smoothstep(6, 60, far));
    const mesh = new THREE.Mesh(plane, m);
    mesh.position.y = y - (FOG_TOP + 43);
    mesh.renderOrder = -5 + i * 0.1;
    mesh.frustumCulled = false;
    mesh.layers.set(NO_AO_LAYER);
    return mesh;
  });
}

/** Dust hanging in the sunlight. A fixed cloud that wraps round the camera. */
function makeMotes(): THREE.Mesh {
  const { hash, instanceIndex, vec3, vec4, time, sin, mod, cameraPosition, cameraViewMatrix, cameraProjectionMatrix, positionGeometry, varying, smoothstep, uv, dot, normalize, max, pow } = T;
  const g = new THREE.InstancedBufferGeometry();
  const quad = new THREE.PlaneGeometry(1, 1);
  g.index = quad.index;
  g.setAttribute('position', quad.getAttribute('position'));
  g.setAttribute('uv', quad.getAttribute('uv'));
  g.setAttribute('normal', quad.getAttribute('normal'));
  g.instanceCount = 420;
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending });
  const id: Node = instanceIndex.toFloat();
  const seed = vec3(hash(id), hash(id.add(500)), hash(id.add(1000)));
  const box = vec3(15, 8, 15);
  const drift = vec3(time.mul(0.12).add(sin(time.mul(0.5).add(seed.x.mul(30))).mul(0.3)), time.mul(-0.03).add(sin(time.mul(0.7).add(seed.y.mul(30))).mul(0.2)), time.mul(0.07));
  const place = mod(seed.mul(box).add(drift).sub(cameraPosition), box).sub(box.mul(0.5)).add(cameraPosition);
  const view = cameraViewMatrix.mul(vec4(place, 1));
  const size = seed.z.mul(seed.z).mul(0.02).add(0.007);
  m.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionGeometry.xy.mul(size), 0, 0)));
  const toward = varying(pow(max(dot(normalize(place.sub(cameraPosition)), sunDir), 0), 3).mul(1.6).add(0.22));
  const depth = varying(smoothstep(0.8, 2.5, view.z.negate()).mul(smoothstep(8, 5, view.z.negate())));
  const glint = varying(sin(time.mul(1.4).add(seed.x.mul(50))).mul(0.35).add(0.65));
  m.colorNode = vec3(1.0, 0.72, 0.46);
  m.opacityNode = smoothstep(0.5, 0.05, uv().sub(0.5).length()).mul(toward).mul(depth).mul(glint).mul(0.6);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 6;
  mesh.layers.set(NO_AO_LAYER);
  return mesh;
}
