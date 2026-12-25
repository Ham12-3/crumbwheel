/** What moves and breaks on levels 2 and 3, drawn from the simulation's own clock: the gull, spoons, wafer planks and gusts. */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { spoonAt, windNear } from '../../sim/hazards.ts';
import { clamp, lerp, makeRng, smoothstep } from '../../sim/math.ts';
import type { Run } from '../../sim/run.ts';
import type { Track } from '../../sim/track.ts';
import { tuning } from '../../sim/tuning.ts';
import type { Assets, Textures } from './assets.ts';
import { relief } from './materials.ts';
import type { Materials } from './materials.ts';
import { complete } from './scatter.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const { vec2, vec3, float, mix, smoothstep: soft, texture, positionGeometry, positionLocal, normalGeometry, attribute, uv, abs, max, sin, cos, hash, varying, uniform, frontFacing, faceDirection, transformNormalToView, normalize, time, step, sqrt, fract, floor } = T;

/** How high above the road a spoon's line runs, and how far below it the middle of the bowl hangs. */
export const LINE_HIGH = 5.5;
const BOWL_DOWN = 4.15;
const SPOON_LONG = 2.8;
const GULL_SIZE = 0.8;
/** Where the tip of the bill is, on the model. */
const BILL = new THREE.Vector3(6.22, 0.5, 0);

/** Shared by the road (which the shadow crosses) and the gull (which throws it). */
export interface GullShade { at: Node; dir: Node; dark: Node }
export const makeGullShade = (): GullShade => ({ at: uniform(new THREE.Vector2()), dir: uniform(new THREE.Vector2(1, 0)), dark: uniform(0) });
/** 1 in the open, darker where the gull is between the road and the sky. */
export function underGull(shade: GullShade, xz: Node): Node {
  const d = xz.sub(shade.at);
  const x = d.dot(shade.dir);
  const z = abs(d.dot(vec2(shade.dir.y.negate(), shade.dir.x)));
  const body = soft(1.15, 0.6, vec2(x.div(5.4), z.div(1.4)).length());
  // Wings swept back from the wrist, narrowing to the tip.
  const line = float(1.1).sub(max(z.sub(4), 0).mul(0.55));
  const chord = sqrt(max(float(1).sub(z.div(10)), 0)).mul(2.6);
  const wing = soft(1.25, 0.7, abs(x.sub(line).add(0.4)).div(max(chord, 0.05))).mul(soft(10, 9, z));
  return float(1).sub(max(body, wing).mul(shade.dark));
}

/** A biscuit with flat spots. Each bite is a direction on the biscuit and how far out it still reaches. */
export interface Bites { list: { value: THREE.Vector3 }[]; wet: { value: number } }
export function bitten(maps: Textures, source: { cocoa: THREE.Material; cream: THREE.Material }): { cocoa: THREE.Material; cream: THREE.Material; bites: Bites } {
  const list = Array.from({ length: tuning.hazard.gull.most }, () => uniform(new THREE.Vector3(1, 0, 9)));
  const wet = uniform(0);
  const cut = (from: THREE.Material): THREE.Material => {
    const m = from.clone() as THREE.MeshStandardNodeMaterial;
    const old = from as THREE.MeshStandardNodeMaterial;
    let p: Node = positionGeometry;
    let n: Node = normalGeometry;
    let torn: Node = float(0);
    for (const b of list) {
      const dir = vec2(b.x, b.y);
      const across = p.xy.dot(vec2(b.y.negate(), b.x));
      // Three nips side by side, and a crumbly face.
      const edge = b.z.sub(abs(cos(across.mul(15))).mul(0.055)).add(sin(p.z.mul(70).add(across.mul(40))).mul(0.005));
      const over = max(p.xy.dot(dir).sub(edge), 0);
      const hit = step(0.0005, over);
      p = vec3(p.xy.sub(dir.mul(over)), p.z);
      n = normalize(mix(n, vec3(dir, 0), hit));
      torn = max(torn, hit);
    }
    m.positionNode = p;
    // Drawn a little deeper than it rolls, with the marks of the bill in it.
    const t = varying(torn);
    const st = positionGeometry.xy.add(positionGeometry.zz).mul(2.3);
    const inside = texture(maps.crumb_m, st);
    const crumbly = from === source.cocoa ? mix(vec3(0.1, 0.042, 0.022), vec3(0.3, 0.155, 0.085), inside.r) : vec3(0.74, 0.62, 0.43);
    m.colorNode = mix(old.colorNode as Node, crumbly, t).mul(mix(1, 0.42, wet));
    m.normalNode = mix(old.normalNode as Node, relief(texture(maps.crumb_n, st), st, float(0.9)), t);
    // The bite has its own way of facing, so the light falls on it as a flat face.
    const flat = varying(transformNormalToView(n));
    m.normalNode = normalize(mix(m.normalNode as Node, flat, t.mul(0.75)));
    m.roughnessNode = mix(old.roughnessNode as Node, 0.28, wet.mul(0.8));
    return m;
  };
  return { cocoa: cut(source.cocoa), cream: cut(source.cream), bites: { list, wet } as unknown as Bites };
}

export interface WingBend { lift: Node; wrist: Node; sweep: Node }
export function perilMaterials(maps: Textures): { named: Record<string, THREE.Material>; bend: WingBend } {
  const tint = attribute('color', 'vec3');
  const map = (name: keyof Textures, st: Node): Node => texture(maps[name], st);
  const p = positionGeometry;
  const std = (color: Node, roughness: Node | number, extra: { normal?: Node; metal?: number } = {}): THREE.MeshStandardNodeMaterial => {
    const m = new THREE.MeshStandardNodeMaterial();
    m.colorNode = color;
    m.roughnessNode = float(roughness);
    if (extra.normal) m.normalNode = extra.normal;
    if (extra.metal !== undefined) m.metalnessNode = float(extra.metal);
    return m;
  };
  // Warmer than they look, because the shade they are seen in is blue.
  const white = vec3(0.92, 0.83, 0.71);
  const grey = vec3(0.4, 0.335, 0.28);

  // --- Body feathers: small, soft and overlapping, like tiles.
  const round = T.atan(p.z, p.y.add(0.1));
  const fst = vec2(p.x.mul(0.9), round.mul(1.1));
  // Rows run along the body, each feather nudged a little, so no ring goes all the way round.
  const lane = floor(round.mul(3.2));
  const along = p.x.mul(1.7).add(hash(lane.add(40)).mul(3));
  const cell = vec2(fract(along), fract(round.mul(3.2)).sub(0.5));
  const lap = soft(0.0, 0.32, cell.x.sub(cell.y.mul(cell.y).mul(0.9)).add(0.12)).mul(soft(0.5, 0.34, abs(cell.y)).mul(0.5).add(0.5));
  const down = map('fog', fst.mul(0.23)).r;
  const plumage = std(mix(white, grey, tint.x).mul(mix(0.9, 1.02, lap)).mul(mix(0.88, 1.05, down)).mul(mix(0.93, 1.03, map('wood_m', vec2(round.mul(2.2), p.x.mul(0.16))).r)).mul(tint.z), 0.82, { normal: relief(map('wood_n', vec2(round.mul(2.2), p.x.mul(0.16))), vec2(round, p.x), float(0.35)) });

  // --- Wings: bent at the shoulder and the wrist. Grey above, white below, black tips with white spots.
  const bend: WingBend = { lift: uniform(0.2), wrist: uniform(-0.2), sweep: uniform(0) };
  const outer = soft(4.2, 5.8, p.z);
  const turn = (y: Node, z: Node, a: Node): [Node, Node] => [y.mul(cos(a)).add(z.mul(sin(a))), z.mul(cos(a)).sub(y.mul(sin(a)))];
  const a1 = bend.lift;
  const a2 = bend.lift.add(bend.wrist);
  const [y1, z1] = turn(p.y, p.z, a1);
  const [y2, z2] = turn(p.y, p.z.sub(5), a2);
  const back = max(p.z.sub(5), 0).mul(bend.sweep);
  const wingfeather = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide });
  wingfeather.positionNode = vec3(p.x.sub(back), mix(y1, y2.add(sin(a1).mul(5)), outer), mix(z1, z2.add(cos(a1).mul(5)), outer));
  const ng = normalGeometry;
  const turned = mix(a1, a2, outer);
  const [ny, nz] = turn(ng.y, ng.z, turned);
  const st = uv();
  const vane = abs(st.x.sub(0.5));
  const barbs = sin(st.y.mul(150).sub(vane.mul(90))).mul(0.03).add(0.98);
  const quill = soft(0.055, 0.02, vane);
  const top = frontFacing.select(float(1), float(0));
  const base = mix(vec3(0.86, 0.78, 0.67), mix(white, grey, tint.x), top);
  const feather = mix(base.mul(barbs).mul(tint.z).mul(quill.mul(0.14).add(1)), vec3(0.022, 0.021, 0.024), tint.y);
  wingfeather.colorNode = feather;
  wingfeather.roughnessNode = float(0.72);
  wingfeather.normalNode = normalize(transformNormalToView(vec3(ng.x, ny, nz)).mul(faceDirection));
  wingfeather.thicknessColorNode = mix(vec3(0.5, 0.42, 0.32), vec3(0.01), tint.y).mul(tint.z);
  wingfeather.thicknessDistortionNode = float(0.2);
  wingfeather.thicknessAmbientNode = float(0);
  wingfeather.thicknessAttenuationNode = float(0.6);
  wingfeather.thicknessPowerNode = float(2);
  wingfeather.thicknessScaleNode = float(1);

  const horn = map('fog', p.xy.mul(0.4)).r;
  const bill = std(mix(mix(vec3(0.82, 0.5, 0.075).mul(mix(0.75, 1.1, horn)), vec3(0.62, 0.045, 0.02), tint.x), vec3(0.72, 0.13, 0.055), tint.y), mix(0.34, 0.22, tint.y));
  const eyering = std(vec3(0.75, 0.24, 0.03), 0.5);
  const gulleye = std(vec3(0.85, 0.74, 0.32), 0.08);

  // --- Old silver plate, worn to brass at the rim.
  const worn = map('stone_m', p.yz.mul(0.7)).r;
  const silver = std(mix(vec3(0.74, 0.72, 0.68), vec3(0.42, 0.33, 0.2), soft(0.8, 0.95, worn).mul(0.6)), mix(0.16, 0.4, worn), { metal: 1 });

  // --- Pink wafer: five thin layers, a fine pressed grid on top. `wear` is 0 fresh, 1 about to snap.
  const wear = varying(attribute('wear', 'float'));
  const own = varying(hash(attribute('seed', 'float').add(3.3)));
  const wst = p.xz.add(vec2(own.mul(5), own.mul(9)));
  const grid = abs(fract(wst.mul(4)).sub(0.5));
  const ribs = soft(0.36, 0.46, max(grid.x, grid.y)).mul(step(0.5, normalGeometry.y));
  const bake = map('crumb_m', wst.mul(0.7));
  const shell = mix(vec3(0.74, 0.3, 0.27), vec3(0.86, 0.45, 0.38), bake.r.mul(0.6).add(ribs.mul(0.5))).mul(mix(0.72, 1.05, bake.g)).mul(mix(1, 0.72, soft(0.4, 0.2, max(grid.x, grid.y)).mul(step(0.5, normalGeometry.y)).mul(0.7)));
  const filling = vec3(0.86, 0.74, 0.54).mul(mix(0.85, 1.05, bake.b));
  // Cracks run out from where it will break, and crumbs show white along them.
  const split = map('stone_m', wst.mul(vec2(0.5, 0.21))).r.sub(0.5).mul(0.5);
  const away = abs(uv().x.add(split.mul(uv().x)));
  const veins = map('crust_m', wst.mul(0.42)).r;
  const crack = max(soft(wear.mul(0.075).add(0.002), 0, away), soft(0.035, 0.0, abs(veins.sub(0.5))).mul(soft(wear.mul(1.5), wear.mul(0.5), away))).mul(soft(0.02, 0.2, wear));
  const pale = soft(wear.mul(0.2).add(0.005), 0, away).mul(soft(0.02, 0.3, wear)).mul(0.6);
  const wafer = std(mix(mix(mix(shell, filling, step(0.5, tint.x)), vec3(0.95, 0.72, 0.62), pale), vec3(0.09, 0.025, 0.02), crack), 0.86, { normal: relief(map('crumb_n', wst.mul(0.9)), wst, float(0.55)) });

  // --- Washing, lit through from behind, swaying from its line.
  const weave = mix(0.86, 1.05, map('wood_m', p.xy.mul(vec2(0.4, 1.1))).r);
  const sway = varying(hash(attribute('seed', 'float').add(8.1)));
  const laundry = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide });
  laundry.colorNode = tint.mul(weave);
  laundry.roughnessNode = float(0.92);
  laundry.thicknessColorNode = tint.mul(weave).mul(0.4);
  laundry.thicknessDistortionNode = float(0.2);
  laundry.thicknessAmbientNode = float(0);
  laundry.thicknessAttenuationNode = float(0.7);
  laundry.thicknessPowerNode = float(2);
  laundry.thicknessScaleNode = float(1);
  const lazy = time.mul(1.0).add(sway.mul(9));
  laundry.positionNode = positionLocal.add(vec3(0, 0, sin(lazy.add(p.y.mul(0.2)).add(p.x.mul(0.1))).add(sin(lazy.mul(1.9).add(p.x.mul(0.3))).mul(0.4)).mul(p.y.mul(-0.05))));
  const veined = tint.x;
  const autumn = mix(vec3(0.25, 0.1, 0.025), vec3(0.14, 0.05, 0.015), map('fog', p.xz.mul(0.4)).r);
  const blownleaf = new THREE.MeshSSSNodeMaterial({ side: THREE.DoubleSide });
  blownleaf.colorNode = mix(autumn, vec3(0.34, 0.19, 0.07), soft(0.93, 1, veined));
  blownleaf.roughnessNode = float(0.7);
  blownleaf.thicknessColorNode = autumn.mul(0.6);
  blownleaf.thicknessDistortionNode = float(0.2);
  blownleaf.thicknessAmbientNode = float(0);
  blownleaf.thicknessAttenuationNode = float(0.7);
  blownleaf.thicknessPowerNode = float(2);
  blownleaf.thicknessScaleNode = float(1);
  return { named: { blownleaf, plumage, wingfeather, bill, eyering, gulleye, silver, wafer, laundry }, bend };
}

export interface Perils { group: THREE.Group; shade: GullShade; wind: { value: number }; update: (run: Run, dt: number) => void }

export function makePerils(track: Track, assets: Assets, looks: Materials, bend: WingBend, wind: { value: number }, shade: GullShade): Perils {
  const group = new THREE.Group();
  const { props } = assets;
  const named = looks.named;
  const rng = makeRng(61);
  const span = (a: number, b: number): number => lerp(a, b, rng());
  const up = new THREE.Vector3(0, 1, 0);
  const place = (s: number, e: number, high: number, to = new THREE.Vector3()): THREE.Vector3 => {
    const p = track.point(s, e);
    return to.set(p.x, p.y + high, p.z);
  };
  const solid = (name: string, cast = true): THREE.Mesh[] => props[name]!.map((q) => {
    const m = new THREE.Mesh(q.geometry, named[q.material]!);
    if (!named[q.material]) throw new Error(`no material called ${q.material}`);
    m.castShadow = cast;
    m.receiveShadow = true;
    return m;
  });

  // --- Wafer planks, each in two halves that part along a jagged line.
  const { planks } = track;
  const halves = planks.length ? [-1, 1].map((side) => {
    const piece = props[side < 0 ? 'waferA' : 'waferB']![0]!;
    const g = piece.geometry.clone();
    const wear = new THREE.InstancedBufferAttribute(new Float32Array(planks.length), 1);
    g.setAttribute('wear', wear);
    const seeds = new THREE.InstancedBufferAttribute(new Float32Array(planks.length), 1);
    g.setAttribute('seed', seeds);
    const mesh = new THREE.InstancedMesh(g, named.wafer!, planks.length);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return { side, mesh, wear, seeds };
  }) : [];
  const beds = planks.map((p) => {
    const mid = (p.from + p.to) / 2;
    const q = track.at(mid);
    return new THREE.Matrix4().compose(new THREE.Vector3(q.x, q.y, q.z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, -q.heading, Math.atan(q.grade), 'YZX')), new THREE.Vector3((p.to - p.from) / 3, 1, q.width / 4));
  });
  const spill = planks.map(() => [span(0.6, 1.5), span(0.6, 1.5), span(-0.5, 0.5)] as const);
  const [m1, m2, turn] = [new THREE.Matrix4(), new THREE.Matrix4(), new THREE.Euler()];
  let shown = '';
  const layPlanks = (run: Run): void => {
    const h = run.hazards;
    const s = run.rider.s;
    const first = planks.findIndex((p) => p.to > s - 9);
    const near = first < 0 ? [] : planks.slice(first).filter((p) => p.from < s + 120);
    const busy = h.touched.some((t) => t < Infinity);
    const key = `${busy} ${first} ${near.length}`;
    if (!busy && shown === key) return;
    shown = key;
    for (const { side, mesh, wear, seeds } of halves) {
      mesh.count = near.length;
      mesh.visible = near.length > 0;
      near.forEach((p, k) => {
        const i = first + k;
        const w = h.wear(i);
        const since = Math.max(0, w - 1) * p.fuse;
        // It dips where it will break, then both halves swing down and drop.
        const dip = 0.05 * Math.min(w, 1) ** 2 + Math.min(1.9, since * since * 9 * spill[i]![side < 0 ? 0 : 1]);
        const fall = since > 0.12 ? 9 * (since - 0.12) ** 2 : 0;
        m1.copy(beds[i]!);
        m1.elements[13]! -= fall;
        m1.multiply(m2.makeTranslation(side * 1.5, 0, 0)).multiply(m2.makeRotationFromEuler(turn.set(since * spill[i]![2] * 2, 0, side * dip))).multiply(m2.makeTranslation(-side * 1.5, 0, 0));
        if (since > 2.2) m1.makeScale(0, 0, 0);
        mesh.setMatrixAt(k, m1);
        wear.setX(k, Math.min(w, 1.2));
        seeds.setX(k, i * 7 + 2);
      });
      mesh.instanceMatrix.needsUpdate = true;
      wear.needsUpdate = seeds.needsUpdate = true;
    }
  };

  // --- Spoons on their strings.
  const spoons = track.spoons.map((sp) => {
    const g = new THREE.Group();
    const q = track.at(sp.s);
    place(sp.s, 0, LINE_HIGH, g.position);
    g.rotation.order = 'YXZ';
    g.rotation.y = -q.heading;
    return { sp, g };
  });
  // All of them in two draws: the silver, and the twine with its string.
  const drop = BOWL_DOWN - (SPOON_LONG - 0.5);
  // In the clock tower it is pendulums that swing across the road, on stiff rods.
  const pendulums = !!props.pendulum;
  const cutlery = spoons.length ? (props.pendulum ?? props.spoon!).map((q) => {
    let g = pendulums ? q.geometry : q.geometry.clone().translate(0, -drop, 0);
    if (q.material === 'twine') {
      const string = complete(new THREE.CylinderGeometry(0.022, 0.022, drop, 6).translate(0, -drop / 2, 0));
      const plain = complete(new THREE.BufferGeometry().copy(q.geometry));
      const parts = [plain.clone().translate(0, -drop, 0), string].map((x) => {
        const flat = x.toNonIndexed();
        for (const name of Object.keys(flat.attributes)) if (!['position', 'normal', 'uv', 'color', 'seed'].includes(name)) flat.deleteAttribute(name);
        for (const [name, a] of Object.entries(flat.attributes)) {
          const wide = name === 'color' ? 3 : a.itemSize;
          const list = new Float32Array(a.count * wide);
          for (let i = 0; i < a.count; i++) for (let c = 0; c < wide; c++) list[i * wide + c] = a.getComponent(i, c);
          flat.setAttribute(name, new THREE.BufferAttribute(list, wide));
        }
        return flat;
      });
      g = mergeGeometries(parts);
    }
    const mesh = new THREE.InstancedMesh(g, named[q.material]!, spoons.length);
    mesh.castShadow = mesh.receiveShadow = true;
    mesh.frustumCulled = false;
    group.add(mesh);
    return mesh;
  }) : [];

  // --- Crumbs thrown up when something snaps or is bitten.
  const BITS = 60;
  const bits = new THREE.InstancedMesh(props.crumb0![0]!.geometry, new THREE.MeshStandardNodeMaterial({ roughness: 0.9 }), BITS);
  bits.castShadow = true;
  bits.frustumCulled = false;
  const loose = Array.from({ length: BITS }, () => ({ p: new THREE.Vector3(), v: new THREE.Vector3(), age: 9, size: 0.05, spin: span(-9, 9) }));
  let nextBit = 0;
  const COCOA = new THREE.Color(0.12, 0.05, 0.026);
  const PINK = new THREE.Color(0.78, 0.36, 0.31);
  const CREAM = new THREE.Color(0.8, 0.68, 0.48);
  for (let i = 0; i < BITS; i++) bits.setColorAt(i, COCOA);
  const burst = (from: THREE.Vector3, n: number, wide: number, push: number, color: THREE.Color): void => {
    for (let i = 0; i < n; i++) {
      const b = loose[nextBit++ % BITS]!;
      b.p.copy(from).add(new THREE.Vector3(span(-wide, wide) * 0.4, 0, span(-wide, wide)));
      b.v.set(span(-1, 1) * push, span(0.4, 1.5) * push, span(-1, 1) * push);
      b.age = 0;
      b.size = 0.012 + 0.04 * rng() ** 2;
      bits.setColorAt((nextBit - 1) % BITS, rng() < 0.2 ? CREAM : color);
    }
    bits.instanceColor!.needsUpdate = true;
  };
  const o = new THREE.Object3D();
  const fly = (dt: number): void => {
    if (!loose.some((b) => b.age < 1.6)) { bits.visible = false; return; }
    bits.visible = true;
    loose.forEach((b, i) => {
      b.age += dt;
      b.v.y -= 9.8 * dt;
      b.p.addScaledVector(b.v, dt);
      o.position.copy(b.p);
      o.rotation.set(b.age * b.spin, b.age * b.spin * 0.7, 0);
      o.scale.setScalar(b.age < 1.6 ? b.size : 0);
      o.updateMatrix();
      bits.setMatrixAt(i, o.matrix);
    });
    bits.instanceMatrix.needsUpdate = true;
  };
  if (planks.length || track.gulls.length) group.add(bits);
  bits.visible = false;

  // --- Leaves the gusts carry over the road.
  const LEAVES = 22;
  const leaves = track.winds.length ? new THREE.InstancedMesh(props.leafLow![0]!.geometry, named.blownleaf!, LEAVES) : null;
  const blown = Array.from({ length: LEAVES }, () => ({ s: span(-4, 26), high: span(0.4, 5.5), at: span(-14, 14), pace: span(11, 19), size: span(0.22, 0.5), spin: span(3, 8) }));
  if (leaves) {
    leaves.frustumCulled = false;
    leaves.castShadow = true;
    group.add(leaves);
  }

  // --- The gull.
  const gull = new THREE.Group();
  gull.name = 'gull';
  const wings: THREE.Mesh[] = [];
  const jaw = new THREE.Group();
  const crumb = new THREE.Mesh(props.crumb1?.[0]?.geometry, looks.crumbs);
  if (track.gulls.length) {
    gull.add(...solid('gullbody'), jaw);
    jaw.position.set(5.0, 0.62, 0);
    jaw.add(...solid('gulljaw'));
    crumb.position.set(6.1, 0.46, 0);
    crumb.scale.set(0.34, 0.2, 0.3);
    crumb.castShadow = true;
    gull.add(crumb);
    for (const side of [1, -1]) {
      const [w] = solid('gullwing') as [THREE.Mesh];
      w.position.set(0.75, 0.62, side * 0.8);
      w.scale.z = side;
      w.frustumCulled = false;
      wings.push(w);
      gull.add(w);
    }
    // At Christmas it wears a hat, the mouse's own but bigger.
    const hat = assets.props.mousehat?.[0];
    if (hat) {
      const worn = new THREE.Mesh(hat.geometry, looks.named.festive);
      worn.scale.setScalar(7);
      worn.position.set(3.9, 0.35, 0);
      worn.castShadow = worn.receiveShadow = true;
      gull.add(worn);
    }
    gull.scale.setScalar(GULL_SIZE);
    gull.visible = false;
    group.add(gull);
  }
  const curve = [0, 1, 2].map(() => new THREE.Vector3());
  const [here, soon, fwd, side3, high, basis] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
  const bow = (t: number, to: THREE.Vector3): THREE.Vector3 => to.set(0, 0, 0).addScaledVector(curve[0]!, (1 - t) ** 2).addScaledVector(curve[1]!, 2 * t * (1 - t)).addScaledVector(curve[2]!, t * t);
  /** Where the bill is, in the road's own directions: ahead, up, right. */
  const path = (t: number, side: number): ((k: number, to: THREE.Vector3) => THREE.Vector3) => {
    const h = tuning.hazard.gull;
    if (t < h.strike) {
      // Far ahead and to one side, inside the picture from the moment it calls.
      curve[0]!.set(92, 19, side * 46);
      curve[1]!.set(24, 6.5, side * 12);
      curve[2]!.set(0.42, 0.78, 0);
      return (k, to) => bow(clamp((k / h.strike) ** 1.12, 0, 1), to);
    }
    curve[0]!.set(0.42, 0.78, 0);
    curve[1]!.set(3, 2.5, -side * 11);
    curve[2]!.set(34, 34, -side * 52);
    return (k, to) => bow(clamp((k - h.strike) / h.leave, 0, 1) ** 1.15, to);
  };
  let beat = 0;
  const soar = (run: Run, dt: number): void => {
    const g = run.hazards.gull;
    const h = tuning.hazard.gull;
    gull.visible = g.phase !== 'away';
    if (!gull.visible) { shade.dark.value = 0; return; }
    const s = Math.min(run.rider.s, track.length - 2);
    const q = track.at(s);
    const world = (p: THREE.Vector3): THREE.Vector3 => {
      const [a, y, e] = [p.x, p.y, p.z + g.aim];
      return p.set(q.x + Math.cos(q.heading) * a - Math.sin(q.heading) * e, q.y + y, q.z + Math.sin(q.heading) * a + Math.cos(q.heading) * e);
    };
    const where = path(g.t, g.side);
    const near = g.t < h.strike;
    world(where(near ? Math.min(g.t, h.strike - 0.03) : g.t, here));
    world(where(near ? Math.min(g.t, h.strike - 0.03) + 0.03 : g.t + 0.03, soon));
    fwd.copy(soon).sub(here).normalize();
    if (near) world(where(g.t, here));
    // It bows its head to bite, then pulls up.
    const reach = smoothstep(h.strike - 0.55, h.strike, g.t) * (1 - smoothstep(h.strike + 0.05, h.strike + 0.5, g.t));
    fwd.y = clamp(fwd.y, -0.5, 0.55) - reach * 0.12;
    fwd.normalize();
    side3.crossVectors(fwd, up).normalize();
    high.crossVectors(side3, fwd);
    // Banks into the turn, wings level again for the strike.
    const bank = g.side * (near ? 0.55 * smoothstep(0.2, 1.1, g.t) * (1 - smoothstep(h.strike - 0.8, h.strike - 0.1, g.t)) : -0.35 * smoothstep(0.1, 0.8, g.t - h.strike));
    gull.quaternion.setFromRotationMatrix(basis.makeBasis(fwd, high, side3)).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), bank));
    gull.position.copy(here).sub(high.copy(BILL).multiplyScalar(GULL_SIZE).applyQuaternion(gull.quaternion));
    // Beats on the way in, a glide, wings thrown up to brake, then hard beats to climb away.
    const glide = smoothstep(0.7, 1.1, g.t) * (1 - smoothstep(h.strike - 0.6, h.strike - 0.35, g.t));
    beat += dt * (near ? 11 : 15);
    const work = (near ? 0.5 : 0.75) * (1 - glide * 0.85) * (1 - reach * 0.8);
    bend.lift.value = lerp(lerp(0.22, 0.16, glide) + work * Math.sin(beat), 1.0, reach);
    bend.wrist.value = lerp(-0.24 + work * 0.7 * Math.sin(beat - 1.1), -0.42, reach);
    bend.sweep.value = lerp(0.12 + glide * 0.45, 0.25, reach);
    // The call, then the snap.
    const call = smoothstep(h.call - 0.1, h.call + 0.1, g.t) * (1 - smoothstep(h.call + 0.75, h.call + 0.95, g.t)) * (0.75 + 0.25 * Math.sin(g.t * 26));
    const snap = smoothstep(h.strike - 0.5, h.strike - 0.25, g.t) * (1 - smoothstep(h.strike - 0.04, h.strike + 0.02, g.t));
    jaw.rotation.z = -0.72 * Math.max(call, snap);
    crumb.visible = g.hit && !near;
    // The shadow comes first and alone, sweeping down the road; later it is under the bird.
    const first = clamp(g.t / 1.15, 0, 1);
    if (first < 1) {
      // Slow enough across the near road to be noticed, then gone behind.
      const e = g.side * lerp(4, -3, first);
      const p = world(soon.set(lerp(21, -5, first), 0, e - g.aim));
      shade.at.value.set(p.x, p.z);
      shade.dir.value.set(-Math.cos(q.heading) + 0.25 * g.side * Math.sin(q.heading), -Math.sin(q.heading) - 0.25 * g.side * Math.cos(q.heading)).normalize();
      shade.dark.value = 0.8 * smoothstep(0, 0.12, first) * (1 - smoothstep(0.85, 1, first));
    } else {
      shade.at.value.set(gull.position.x, gull.position.z);
      shade.dir.value.set(fwd.x, fwd.z).normalize();
      shade.dark.value = 0.7 * smoothstep(16, 5, gull.position.y - q.y);
    }
  };

  // --- A fresh biscuit waits by each lantern, held up by a clothes peg.
  const stands = track.gulls.length + track.puddles.length ? track.lanterns.slice(1).map((s) => {
    const g = new THREE.Group();
    const q = track.at(s);
    const biscuit = new THREE.Group();
    biscuit.add(...solid('biscuit'));
    biscuit.position.set(0, 0.5, 0);
    biscuit.rotation.set(0, Math.PI / 2 - 0.35, 0);
    const peg = new THREE.Group();
    peg.add(...solid('peg'));
    peg.position.set(-0.72, 0.1, -0.24);
    peg.rotation.set(Math.PI / 2, 0, -0.35);
    g.add(biscuit, peg);
    place(s, q.width / 2 - 0.42, 0, g.position);
    g.rotation.y = -q.heading;
    group.add(g);
    return { s, g, biscuit, gone: -1 };
  }) : [];

  let fresh = 0;
  let snapped = 0;
  let bites = 0;
  return {
    group, wind, shade,
    update(run, dt) {
      const h = run.hazards;
      const r = run.rider;
      const t = h.clock;
      layPlanks(run);
      if (h.snapped > snapped) for (let i = 0; i < planks.length; i++) {
        const w = h.wear(i);
        if (w >= 1 && (w - 1) * planks[i]!.fuse < dt * 2 + 0.02) burst(place((planks[i]!.from + planks[i]!.to) / 2, 0, 0.05), 20, 1.6, 1.6, PINK);
      }
      snapped = h.snapped;
      let hung = 0;
      for (const { sp, g } of spoons) {
        if (sp.s < r.s - 14 || sp.s > r.s + 110) continue;
        const { e, v } = spoonAt(sp, t);
        // Positive x turn carries something hanging down towards the left, so the sign is turned round.
        g.rotation.x = -Math.asin(clamp(e / BOWL_DOWN, -1, 1));
        g.updateMatrix();
        // Each turns a little on its string.
        m1.copy(g.matrix);
        if (!pendulums) m1.multiply(m2.makeRotationY(0.25 * Math.sin(t * 1.3 + sp.phase * 9) + v * 0.04));
        for (const mesh of cutlery) mesh.setMatrixAt(hung, m1);
        hung++;
      }
      for (const mesh of cutlery) {
        mesh.count = hung;
        mesh.visible = hung > 0;
        mesh.instanceMatrix.needsUpdate = true;
      }
      const aim = windNear(track, r.s, t);
      wind.value += (aim - wind.value) * (1 - Math.exp(-5 * dt));
      if (leaves) {
        leaves.visible = Math.abs(wind.value) > 0.03;
        if (leaves.visible) {
          blown.forEach((b, i) => {
            b.at += Math.sign(wind.value) * b.pace * Math.abs(wind.value) * dt;
            if (Math.abs(b.at) > 14) {
              b.at = -Math.sign(b.at) * 14;
              b.s = span(-4, 26);
              b.high = span(0.4, 5.5);
            }
            place(clamp(r.s + b.s, 0, track.length), b.at, b.high + Math.sin(b.at * 0.7 + i) * 0.5, o.position);
            o.rotation.set(b.at * 0.5 * b.spin * 0.2, i, b.at * 0.3 * b.spin * 0.3);
            o.scale.setScalar(b.size * smoothstep(14, 10, Math.abs(b.at)) * smoothstep(0.03, 0.2, Math.abs(wind.value)));
            o.updateMatrix();
            leaves.setMatrixAt(i, o.matrix);
          });
          leaves.instanceMatrix.needsUpdate = true;
        }
      }
      if (wings.length) soar(run, dt);
      if (r.bites.length > bites) burst(here.set(r.x + Math.cos(r.psi) * 0.45, r.y + 0.75, r.z + Math.sin(r.psi) * 0.45), 26, 0.16, 2.2, COCOA);
      bites = r.bites.length;
      looks.bites?.list.forEach((u, i) => {
        const b = r.bites[i];
        if (b) u.value.set(Math.sin(b.at), -Math.cos(b.at), tuning.wheel.radius * Math.cos(b.half));
        else u.value.set(1, 0, 9);
      });
      if (looks.bites) looks.bites.wet.value = clamp(r.soggy, 0, 1);
      if (run.fresh !== fresh) {
        const st = run.fresh > fresh ? stands.find((q) => q.s === run.lantern) : undefined;
        if (st) st.gone = 0;
        fresh = run.fresh;
        if (!fresh) for (const q of stands) q.gone = -1;
      }
      for (const st of stands) {
        st.g.visible = Math.abs(st.s - r.s) < 42;
        if (st.gone < 0) { st.biscuit.visible = true; st.biscuit.position.set(0, 0.5, 0); continue; }
        // It hops from the peg to the mouse as the old one crumbles away.
        st.gone += dt / 0.28;
        st.biscuit.visible = st.gone < 1;
        const to = st.g.worldToLocal(here.set(r.x, r.y + 0.5, r.z));
        const k = Math.min(1, st.gone);
        st.biscuit.position.set(to.x * k, lerp(0.5, to.y, k) + Math.sin(k * Math.PI) * 0.5, to.z * k);
      }
      fly(dt);
    },
  };
}
