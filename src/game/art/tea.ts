/** Level 4: the table somebody has laid for tea on a roof terrace, and the pots and saucers on it that will not keep still. */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pourAt } from '../../sim/hazards.ts';
import { makeRng, smoothstep } from '../../sim/math.ts';
import type { Run } from '../../sim/run.ts';
import type { Track } from '../../sim/track.ts';
import type { Assets, Textures } from './assets.ts';
import { NO_AO_LAYER } from './post.ts';
import type { Place } from './places.ts';
import type { Scatter } from './scatter.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const { vec2, vec3, float, mix, smoothstep: soft, texture, attribute, uv, max, sin, step, time, positionWorld, positionLocal, normalView, positionViewDirection, dot, pow, normalize, transformNormalToView, uniform, fract } = T;

/** A table is 60 long. This is the space it takes, with the next one pushed up to it. */
export const TABLE_PITCH = 62.4;
export const TABLE_HALF = 13;
/** How far the floor is below the table top. */
export const TABLE_TALL = 14.6;
const CUP_TALL = 1.53;
/** How far under the road the foot of a turning saucer is. */
const PLATE_UNDER = 0.38;
/** The board a pot stands on, above the road, and how far it is from the board's front edge to the stream. */
const BOARD = 3.9;
const REACH = 3.34;
const TIP = 0.74;

/** Paint, roughness and metal all come from the model, so one material does for the whole tea service. */
export function teaware(maps: Textures): THREE.Material {
  const m = new THREE.MeshStandardNodeMaterial();
  const paint: Node = attribute('color', 'vec3');
  // glTF counts v downwards, so what the model wrote as 0 arrives as 1.
  const kind: Node = float(1).sub(uv().y);
  const metal: Node = step(0.95, kind);
  const painted: Node = step(0.1, kind).mul(step(kind, 0.9));
  const rough: Node = mix(uv().x, 0.1, painted);
  const ink: Node = texture(maps.spray_m!, vec2(uv().x, uv().y.sub(0.15).div(0.7))).r.mul(painted);
  const fine: Node = texture(maps.stone_m, positionLocal.xz.add(positionLocal.yy.mul(vec2(0.7, 0.3))).mul(0.9)).r;
  // Cloth and cake get a grain. China stays clean, and lets a little light through at its thin edges.
  const matt = soft(0.6, 0.9, rough);
  const edge = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 3);
  // Folded cloth and hollow cups are seen from both sides.
  m.side = THREE.DoubleSide;
  m.colorNode = mix(paint, vec3(0.19, 0.23, 0.3), ink.mul(0.78)).mul(mix(1, mix(0.72, 1.18, fine), matt)).add(vec3(0.1, 0.085, 0.07).mul(edge).mul(float(1).sub(metal)).mul(float(1).sub(matt)));
  m.roughnessNode = mix(rough, rough.mul(mix(0.85, 1.2, fine)), matt);
  m.metalnessNode = metal;
  return m;
}

/** The flat side of the table a pot stands on: the side with more cloth to spare. */
const potSide = (place: Place, z: number): 1 | -1 => (z > place.table!.z ? -1 : 1);

/** Pools that were there from the start, not the ones under a pouring pot. */
const spills = (track: Track): Track['puddles'] => track.puddles.filter((p) => !track.pours.some((q) => Math.abs(q.s - p.s) < 0.1));

type At = (x: number, y: number, z: number, turn?: [number, number, number], scale?: number | [number, number, number]) => THREE.Matrix4;
type Between = (a: THREE.Vector3, b: THREE.Vector3, thick?: number) => void;

/** Everything on the terrace that stays where it is. */
export function layTable(track: Track, place: Place, field: Scatter, at: At, between: Between, festive: boolean): void {
  const t = place.table!;
  const rng = makeRng(404);
  const span = (a: number, b: number): number => a + (b - a) * rng();
  const end = t.from + t.count * TABLE_PITCH;
  const floor = t.top - TABLE_TALL;
  field.add('table', Array.from({ length: t.count }, (_, i) => at(t.from + (i + 0.5) * TABLE_PITCH - 0.2, t.top, t.z)), { cast: true, far: null, within: 130 });
  const chairs: THREE.Matrix4[] = [];
  for (let x = t.from + 9; x < end - 4; x += 20.8) for (const side of [-1, 1]) chairs.push(at(x + span(-1.5, 1.5), floor, t.z + side * (TABLE_HALF + 4.6 + span(0, 1.6)), [0, (side * Math.PI) / 2 + span(-0.2, 0.2), 0]));
  field.add('chair', chairs, { cast: true, far: null, within: 120 });
  const rail: THREE.Matrix4[] = [];
  for (const side of [-1, 1]) for (let x = t.from - 8; x < end + 20; x += 20) rail.push(at(x, floor, t.z + side * 44));
  for (let z = -40; z < 44; z += 20) rail.push(at(end + 32, floor, t.z + z + 20, [0, Math.PI / 2, 0]));
  field.add('balustrade', rail, { cast: true, far: null, within: 260 });

  // --- What the saucers and pots stand on.
  const towers: THREE.Matrix4[] = [];
  for (const q of track.saucers) {
    const p = track.at(q.s);
    const tall = p.y - PLATE_UNDER - t.top;
    const n = Math.max(1, Math.round(tall / (CUP_TALL * 1.3)));
    const each = tall / n;
    for (let i = 0; i < n; i++) towers.push(at(p.x, t.top + (i + 1) * each, p.z, [Math.PI, span(0, 6), 0], [each / CUP_TALL, each / CUP_TALL, each / CUP_TALL]));
  }
  const taken: { x: number; z: number; r: number }[] = [];
  // Somebody knocked over a cup by each pool, so you can see where the tea is long before you can see the tea.
  for (const p of spills(track)) {
    const q = track.at(p.s);
    const side = Math.sign(p.e) || 1;
    const size = 0.86;
    const stand = track.point(p.s, side * (q.width / 2 + 1.75));
    const tall = q.y - 0.12 - t.top;
    towers.push(at(stand.x, t.top + tall, stand.z, [Math.PI, 1, 0], [1.25, tall / CUP_TALL, 1.25]));
    const foot = track.point(p.s, side * (q.width / 2 + 2.35));
    towers.push(at(foot.x, q.y + 1.42, foot.z, [side * -1.86, 0, 0], size));
    taken.push({ x: stand.x, z: stand.z, r: 2.3 });
  }
  field.add('cup', towers, { cast: true, far: null, within: 90, key: 'tower' });
  const boards: THREE.Matrix4[] = [];
  for (const pour of track.pours) {
    const q = track.at(pour.s);
    const side = potSide(place, q.z);
    const spot = (e: number, along: number, y: number): THREE.Vector3 => {
      const p = track.point(pour.s + along, e);
      return new THREE.Vector3(p.x, y, p.z);
    };
    const [near, far] = [side * (Math.abs(pour.e) + REACH - 0.35), side * (Math.abs(pour.e) + REACH + 3)];
    const middle = spot((near + far) / 2, 0, q.y + BOARD - 0.09);
    boards.push(at(middle.x, middle.y, middle.z, [0, -q.heading, 0], [3.7, 0.18, Math.abs(far - near) + 0.3]));
    const legs = [near, far].flatMap((e) => [-1.5, 1.5].map((a) => [spot(e + side * (e === far ? 0.5 : 0.15), a * 1.2, t.top), spot(e, a, q.y + BOARD - 0.12)] as const));
    for (const [foot, head] of legs) between(foot, head, 1.5);
    between(legs[0]![0].clone().lerp(legs[0]![1], 0.2), legs[1]![0].clone().lerp(legs[1]![1], 0.85), 1);
    between(legs[3]![0].clone().lerp(legs[3]![1], 0.2), legs[2]![0].clone().lerp(legs[2]![1], 0.85), 1);
    between(legs[2]![0].clone().lerp(legs[2]![1], 0.2), legs[0]![0].clone().lerp(legs[0]![1], 0.85), 1);
    between(legs[1]![0].clone().lerp(legs[1]![1], 0.2), legs[3]![0].clone().lerp(legs[3]![1], 0.85), 1);
    taken.push({ x: middle.x, z: middle.z, r: 3.4 });
  }
  field.give('board', [{ geometry: board(), material: 'wood' }]);
  field.add('board', boards, { cast: true });

  // --- The tea itself, set down wherever the road leaves room.
  const wares: [name: string, r: number, chance: number, size: [number, number]][] = [
    ['cupfull', 2.1, 5, [1.15, 1.4]], ['cakestand', 3.2, 2.2, [1.05, 1.3]], ['jug', 1.7, 1.3, [1.2, 1.45]], ['sugarbowl', 1.9, 1.3, [1.1, 1.3]],
    ['pies', 2.5, 2, [1, 1.15]], ['teapot', 3.3, 1.5, [1.2, 1.45]], ['candle', 1.2, 1.6, [1, 1.2]],
    ...(festive ? [['pudding', 2.6, 1.8, [1.05, 1.3]], ['cracker', 2.5, 2.6, [0.9, 1.05]]] as [string, number, number, [number, number]][] : []),
  ];
  const whole = wares.reduce((n, w) => n + w[2], 0);
  const laid: Record<string, THREE.Matrix4[]> = {};
  const saucers: THREE.Matrix4[] = [];
  const road = track.samples.filter((_, i) => i % 5 === 0);
  let last = '';
  for (let x = t.from + 3; x < end - 3; x += 3.1) for (let tries = 0; tries < 5; tries++) {
    let pick = rng() * whole;
    const [name, r, , size] = wares.find((w) => (pick -= w[2]) < 0) ?? wares[0]!;
    const scale = span(...size);
    const p = { x: x + span(-1.5, 1.5), z: t.z + span(-TABLE_HALF + 1.6 + r, TABLE_HALF - 1.6 - r), r: r * scale };
    if (name === last && name !== 'cupfull') continue;
    if (taken.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.r + p.r + 0.3)) continue;
    // Tall things keep further back, so they never hide the road round a bend.
    const clear = p.r + (['cakestand', 'candle'].includes(name) ? 1.6 : 0.7);
    if (road.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < q.width / 2 + clear)) continue;
    taken.push(p);
    last = name;
    const turn = span(0, 6.28);
    const saucer = name === 'cupfull';
    (laid[name] ??= []).push(at(p.x, t.top + 0.03 + (saucer ? 0.13 * scale : 0), p.z, [0, turn, 0], scale));
    if (saucer) saucers.push(at(p.x, t.top + 0.03, p.z, [0, turn, 0], scale));
    break;
  }
  const FAR: Record<string, string> = { cupfull: 'cupFar', cakestand: 'cakestandFar', jug: 'cupFar', sugarbowl: 'cupFar', pies: 'piesFar', pudding: 'puddingFar', teapot: 'teapotFar', candle: 'candle', cracker: 'cracker' };
  for (const [name, list] of Object.entries(laid)) field.crowd(name, FAR[name]!, list, { cast: true, within: name === 'cakestand' ? 46 : 34 });
  field.add('saucer', saucers, { cast: true, far: null, within: 40 });
}

function board(): THREE.BufferGeometry {
  return new THREE.BoxGeometry(1, 1, 1);
}

export interface TeaArt { group: THREE.Group; update: (run: Run, dt: number) => void; /** How many pots are pouring in sight, for the checks. */ streams: () => number }

/** The things that move: turning saucers, tipping pots, streams, splashes, and the pools they leave. */
export function makeTea(track: Track, place: Place | undefined, assets: Assets, ware: THREE.Material): TeaArt {
  const group = new THREE.Group();
  const maps = assets.textures;
  const solid = (name: string): THREE.Mesh => {
    const m = new THREE.Mesh(assets.props[name]![0]!.geometry, ware);
    m.castShadow = m.receiveShadow = true;
    return m;
  };
  const plates = track.saucers.map((q) => {
    const m = solid('turnplate');
    const p = track.at(q.s);
    m.position.set(p.x, p.y, p.z);
    // The swirl trails behind the turn, so you can tell which way it goes even in a still picture.
    m.scale.z = Math.sign(q.spin);
    group.add(m);
    return { q, m };
  });

  // --- Tea lies in the pockets with the ridges standing out of it, and has soaked into the waffle round about.
  const tea = vec3(0.075, 0.017, 0.003);
  if (track.puddles.length) {
    const parts = track.puddles.flatMap((p, k) => [[0, -0.022], [1, 0.02]].map(([soaked, y]) => {
      const rings = 9;
      const around = 56;
      const position: number[] = [];
      const kind: number[] = [];
      const index: number[] = [];
      for (let i = 0; i <= rings; i++) for (let j = 0; j <= around; j++) {
        const a = (j / around) * Math.PI * 2;
        const wobble = 1 + 0.07 * Math.sin(a * 3 + k) + 0.05 * Math.sin(a * 5 + k * 2.3) + 0.03 * Math.sin(a * 9 + k);
        const r = (i / rings) * p.r * wobble * (soaked ? 1.3 : 1.03);
        const q = track.point(p.s + Math.cos(a) * r, p.e + Math.sin(a) * r);
        position.push(q.x, q.y + y!, q.z);
        kind.push(soaked!, i / rings);
        if (i < rings && j < around) {
          const n = i * (around + 1) + j;
          index.push(n, n + 1, n + around + 1, n + 1, n + around + 2, n + around + 1);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(kind, 2));
      g.setIndex(index);
      g.computeVertexNormals();
      return g;
    }));
    const m = new THREE.MeshPhysicalNodeMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, specularIntensity: 0.16 });
    const soaked: Node = uv().x;
    const rim: Node = uv().y;
    const grain = texture(maps.fog, positionWorld.xz.mul(0.23)).r;
    const st = positionWorld.xz;
    m.colorNode = mix(tea.mul(mix(1.5, 0.8, soft(1, 0.4, rim))), vec3(0.03, 0.008, 0.002), soaked);
    m.roughnessNode = mix(float(0.09), float(0.6), soaked);
    m.opacityNode = mix(soft(1, 0.93, rim).mul(0.98), soft(1, 0.78, rim.add(grain.sub(0.5).mul(0.25))).mul(0.86), soaked);
    const ripple = vec3(sin(st.x.mul(9).add(time.mul(2.1))).add(sin(st.y.mul(13).sub(time.mul(1.7)))).mul(0.02), 1, sin(st.y.mul(10).add(time.mul(1.9))).mul(0.02));
    m.normalNode = normalize(transformNormalToView(ripple));
    const mesh = new THREE.Mesh(mergeGeometries(parts), m);
    mesh.receiveShadow = true;
    mesh.layers.set(NO_AO_LAYER);
    mesh.renderOrder = 1;
    group.add(mesh);
  }

  // --- Pots.
  const flowing = uniform(1);
  const stream = new THREE.MeshStandardNodeMaterial({ transparent: true, depthWrite: false, roughness: 0.03 });
  const down: Node = uv().y;
  stream.positionNode = positionLocal.mul(vec3(sin(down.mul(26).add(time.mul(31))).mul(0.1).add(1), 1, sin(down.mul(21).add(time.mul(27))).mul(0.12).add(1)));
  const glint = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2);
  stream.colorNode = mix(vec3(0.16, 0.04, 0.006), vec3(0.42, 0.16, 0.04), max(glint, soft(0.7, 1, fract(down.mul(3).add(time.mul(3.7)))).mul(0.4)));
  stream.emissiveNode = vec3(0.07, 0.018, 0.002);
  stream.opacityNode = float(0.97).mul(flowing);
  const column = new THREE.CylinderGeometry(0.15, 0.1, 1, 14, 10, true).translate(0, -0.5, 0);
  const pots = track.pours.map((p) => {
    const q = track.at(p.s);
    const side = place?.table ? potSide(place, q.z) : 1;
    const edge = side * (Math.abs(p.e) + REACH);
    const stand = track.point(p.s, edge);
    const pivot = new THREE.Group();
    pivot.position.set(stand.x, q.y + BOARD, stand.z);
    pivot.rotation.order = 'YZX';
    // The spout points back across the road.
    pivot.rotation.y = Math.atan2(side * Math.cos(q.heading), side * Math.sin(q.heading));
    const pot = solid('teapot');
    pot.position.x = -1.2;
    pivot.add(pot);
    const flow = new THREE.Mesh(column, stream);
    const land = track.point(p.s, p.e);
    flow.position.set(land.x, 0, land.z);
    flow.layers.set(NO_AO_LAYER);
    flow.renderOrder = 4;
    group.add(pivot, flow);
    return { p, pivot, flow, ground: q.y, land };
  });

  // --- Drops thrown up where it lands.
  const DROPS = 26;
  const drops = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 7, 5), new THREE.MeshStandardNodeMaterial({ color: 0x8a4312, roughness: 0.05 }), DROPS);
  drops.frustumCulled = false;
  const rng = makeRng(88);
  const flying = Array.from({ length: DROPS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 9, size: 0.03 }));
  const o = new THREE.Object3D();
  let next = 0;
  let owed = 0;
  if (pots.length) group.add(drops);

  return {
    group,
    streams: () => pots.filter((q) => q.flow.visible).length,
    update(run, dt) {
      const t = run.hazards.clock;
      const s = run.rider.s;
      for (const { q, m } of plates) {
        m.visible = Math.abs(q.s - s) < 130;
        // Turning right means turning towards +z, which three.js counts as negative.
        m.rotation.y = -q.spin * t;
      }
      let pouring: (typeof pots)[number] | null = null;
      for (const pot of pots) {
        const { p, pivot, flow, ground } = pot;
        pivot.visible = Math.abs(p.s - s) < 150;
        const { tip } = pourAt(p, t);
        const round = (((t / p.period + p.phase) % 1) + 1) % 1;
        pivot.rotation.z = -TIP * tip + 0.012 * Math.sin(t * 23) * tip;
        const mouth = ground + BOARD + (-(REACH - 1.2) * Math.sin(TIP) + 2.6 * Math.cos(TIP));
        // It takes a moment to fall, both when it starts and when it stops.
        const from = (round - 0.42) * p.period + 0.2;
        const after = (round - 0.745) * p.period;
        const long = mouth - ground;
        const head = Math.min(long, 26 * Math.max(0, from) ** 2 + 6 * Math.max(0, from));
        const tail = Math.min(long, 26 * Math.max(0, after) ** 2);
        flow.visible = pivot.visible && from > 0 && head - tail > 0.02;
        if (!flow.visible) continue;
        flow.position.y = mouth - tail;
        const thin = 1 - 0.45 * smoothstep(0, 0.2, after);
        flow.scale.set(thin, head - tail, thin);
        if (head >= long && (!pouring || Math.abs(p.s - s) < Math.abs(pouring.p.s - s))) pouring = pot;
      }
      owed = pouring ? owed + dt * 60 : 0;
      for (; pouring && owed > 1; owed--) {
        const b = flying[next++ % DROPS]!;
        const a = rng() * Math.PI * 2;
        const out = 0.5 + rng() * 1.5;
        b.p.set(pouring.land.x, pouring.ground + 0.02, pouring.land.z);
        b.v.set(Math.cos(a) * out, 1.2 + rng() * 2.4, Math.sin(a) * out);
        b.age = 0;
        b.size = 0.018 + 0.035 * rng() ** 2;
      }
      drops.visible = flying.some((b) => b.age < 0.7);
      if (!drops.visible) return;
      flying.forEach((b, i) => {
        b.age += dt;
        b.v.y -= 9.8 * dt;
        b.p.addScaledVector(b.v, dt);
        o.position.copy(b.p);
        o.scale.setScalar(b.age < 0.7 ? b.size * smoothstep(0.7, 0.45, b.age) : 0);
        o.updateMatrix();
        drops.setMatrixAt(i, o.matrix);
      });
      drops.instanceMatrix.needsUpdate = true;
    },
  };
}
