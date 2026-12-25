/** Christmas on all three levels: what the decorations are made of, where they hang, and the snow. Leave it all off with ?plain */
import * as THREE from 'three/webgpu';
import { makeRng } from '../../sim/math.ts';
import type { Track } from '../../sim/track.ts';
import type { Assets, Textures } from './assets.ts';
import { relief } from './materials.ts';
import type { Place } from './places.ts';
import { NO_AO_LAYER } from './post.ts';
import type { Scatter } from './scatter.ts';
import { trimTower } from './tower.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const {
  vec2, vec3, float, mix, smoothstep, texture, positionWorld, positionLocal, positionGeometry, normalWorld, normalView, positionViewDirection, attribute, uv, hash, floor, fract, sin, cos, time, dot, varying, pow, clamp, step, max,
} = T;

/** Same order as KINDS in art/blender/festive.py. */
const KINDS = ['paint', 'felt', 'fluff', 'glass', 'gold', 'bulb', 'leaf', 'satin', 'candy', 'skin', 'anyglass', 'anywrap', 'anyfelt'] as const;

/** One material for every decoration, so each model costs a single draw. `grain` is how many times the cloth weave repeats per unit. */
export function festiveLook(maps: Textures, grain: number, move?: (at: Node, weight: Node) => Node): THREE.MeshStandardNodeMaterial {
  const tint = attribute('color', 'vec3');
  const seed = attribute('seed', 'float');
  const own = varying(hash(seed.add(5.3)));
  const own2 = varying(hash(seed.add(47.9)));
  const code = floor(uv().x.mul(16));
  const is = (...names: (typeof KINDS)[number][]): Node => names.map((n) => step(code.sub(KINDS.indexOf(n)).abs(), 0.5)).reduce((a, b) => a.add(b));
  // The exporter turns v upside down.
  const second = uv().y.oneMinus();
  const p = positionGeometry;
  const st = p.xy.add(p.zz.mul(vec2(0.71, 0.43))).mul(grain);
  const wool = texture(maps.crumb_m, st);
  const loft = texture(maps.crumb_m, st.mul(0.43).add(0.3));
  const velvet = pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), 2.4);

  const choose = (x: Node, colours: [number, number, number][]): Node => colours.map((c, i) => vec3(...c).mul(step(floor(x.mul(0.9999).mul(colours.length)).sub(i).abs(), 0.5))).reduce((a, b) => a.add(b));
  const glassTint = choose(own, [[0.55, 0.018, 0.018], [0.8, 0.5, 0.16], [0.03, 0.26, 0.09], [0.05, 0.15, 0.42], [0.62, 0.62, 0.66]]);
  const card = choose(own, [[0.46, 0.02, 0.02], [0.02, 0.16, 0.07], [0.03, 0.1, 0.26], [0.42, 0.29, 0.16]]);
  const spots = smoothstep(0.25, 0.2, fract(p.xy.add(p.zz.mul(vec2(1, 0))).mul(6)).sub(0.5).length());
  const bars = smoothstep(0.1, 0.13, fract(p.x.add(p.y).add(p.z).mul(4.2)).sub(0.5).abs().sub(0.12));
  const wrap = mix(card, vec3(0.8, 0.74, 0.62), mix(spots, bars.oneMinus(), step(0.5, own2)).mul(0.8));
  const sock = mix(vec3(0.45, 0.017, 0.015), vec3(0.018, 0.13, 0.05), step(0.25, fract(seed.mul(0.5))));
  const twist = fract(second);
  const stripe = smoothstep(0.02, 0.06, twist).mul(smoothstep(0.46, 0.42, twist)).add(smoothstep(0.6, 0.63, twist).mul(smoothstep(0.71, 0.68, twist))).min(1);

  const cloth = is('felt', 'anyfelt');
  const fluff = is('fluff');
  const glass = is('glass', 'anyglass');
  const gold = is('gold');
  const bulb = is('bulb');
  const leaf = is('leaf');
  let color = mix(tint, glassTint, is('anyglass'));
  color = mix(color, wrap, is('anywrap'));
  color = mix(color, sock, is('anyfelt'));
  color = mix(color, mix(vec3(0.86, 0.82, 0.76), vec3(0.52, 0.016, 0.016), stripe), is('candy'));
  color = color.mul(mix(1, mix(0.55, 1.25, wool.r).mul(mix(0.8, 1.1, loft.b)), cloth)).mul(mix(1, mix(0.62, 1.08, loft.b), fluff)).add(color.mul(velvet).mul(cloth).mul(0.7));
  // Snow has settled on whatever faces up, but not on the lights or the glass.
  const flaky = texture(maps.crumb_m, positionWorld.xz.mul(0.31).add(positionWorld.y.mul(0.13))).b;
  const settled = smoothstep(0.62, 0.8, normalWorld.y.add(flaky.sub(0.5).mul(0.9))).mul(leaf.mul(0.75).add(is('paint').mul(0.3)));
  color = mix(color, vec3(0.8, 0.85, 0.92), settled);

  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.DoubleSide });
  m.colorNode = mix(color, tint.mul(0.4), bulb);
  m.metalnessNode = glass.mul(0.88).add(gold);
  m.roughnessNode = float(0.52).add(cloth.mul(0.46)).add(fluff.mul(0.46)).add(glass.mul(-0.4)).add(gold.mul(-0.26)).add(bulb.mul(-0.3)).add(is('candy').mul(-0.32)).add(is('satin').mul(-0.12)).add(is('anywrap').mul(-0.08));
  m.normalNode = relief(mix(texture(maps.crumb_n, st), texture(maps.crumb_n, st.mul(0.43).add(0.3)), fluff), st, cloth.mul(0.5).add(fluff.mul(1.5)).add(is('skin').mul(0.12)));
  // Old-fashioned bulbs, each fading up and down in its own time.
  const beat = sin(time.mul(1.7).add(second.mul(44)).add(own.mul(19))).mul(0.5).add(0.5);
  m.emissiveNode = tint.mul(bulb).mul(mix(1.1, 3.4, smoothstep(0.1, 0.8, beat))).add(color.mul(fluff).mul(0.05));
  if (move) m.positionNode = move(positionLocal, second);
  return m;
}

/** Swings a part about an axis through `pivot`: `x` rolls it sideways, `z` tips it forward and back. */
const swing = (pivot: [number, number, number], axis: 'x' | 'z', by: (weight: Node) => Node) => (at: Node, weight: Node): Node => {
  const q = at.sub(vec3(...pivot));
  const a = by(weight);
  const [c, s] = [cos(a), sin(a)];
  return vec3(...pivot).add(axis === 'x' ? vec3(q.x, q.y.mul(c).sub(q.z.mul(s)), q.y.mul(s).add(q.z.mul(c))) : vec3(q.x.mul(c).sub(q.y.mul(s)), q.x.mul(s).add(q.y.mul(c)), q.z));
};

export function festiveMaterials(maps: Textures): Record<string, THREE.Material> {
  return {
    festive: festiveLook(maps, 0.55),
    // Father Christmas waves; whoever went down head first is still kicking.
    santa: festiveLook(maps, 0.55, swing([0, 6.1, 1.25], 'x', (w) => w.mul(sin(time.mul(4.2)).mul(0.24).sub(0.05)))),
    legs: festiveLook(maps, 0.55, swing([0, 0, 0], 'z', (w) => w.mul(sin(time.mul(5.6))).mul(0.42).add(w.abs().mul(sin(time.mul(1.3))).mul(0.12)))),
  };
}

/** The mouse's hat. Its tail trails behind the head, using the same push that combs the fur. */
export function hatLook(maps: Textures, sway: Node): THREE.Material {
  return festiveLook(maps, 5, (at) => {
    const loose = smoothstep(0.08, 0.34, at.sub(vec3(0.045, 0.165, 0)).length());
    return at.add(sway.mul(vec3(0.3, 0.16, 0.5)).mul(loose).mul(loose));
  });
}

type At = (x: number, y: number, z: number, turn?: [number, number, number], scale?: number | [number, number, number]) => THREE.Matrix4;
interface Pot { x: number; rim: number; z: number; r: number }

/** Place along z, height and radius of the pots in each row. Must match art/blender/props.py. */
const ROWS: Record<'A' | 'B' | 'C', [number, number, number][]> = {
  A: [[-13.2, 15.5, 2.55], [-6.7, 13.2, 2.6], [0.2, 17.5, 2.4], [6.6, 13.4, 2.65], [13.1, 15.2, 2.5]],
  B: [[-12.6, 10.6, 3.0], [-4.4, 19.6, 2.25], [3.4, 12.6, 2.75], [12.2, 16.4, 2.3]],
  C: [[-13.7, 17.6, 2.25], [-8.1, 17.0, 2.3], [0.2, 13.6, 2.95], [12.6, 11.2, 2.6]],
};
/** Top of the brickwork above a stack's own origin, and half its thickness. */
const BRICK_TOP = 28.12;
const HALF_THICK = 5.2;

export interface Festive { update: (dt: number, rider: THREE.Vector3) => void }

export function decorate(track: Track, place: Place, assets: Assets, named: Record<string, THREE.Material>, field: Scatter, group: THREE.Group, at: At): Festive {
  const rng = makeRng(2512);
  const span = (a: number, b: number): number => a + (b - a) * rng();
  /** `within` leaves things out until they are near enough to make out. */
  const put = (name: string, list: THREE.Matrix4[], within?: number): void => {
    if (list.length) field.add(name, list, { cast: true, key: `${name}${list[0]!.elements[12]}`, ...(within ? { far: null, within } : {}) });
  };

  // --- Lights on candy canes, down both sides of the road. None across a gap, where they would hide the hop.
  // None on planks that break, in a spoon's way, or where the gull comes down: there the road's edges must stay easy to read.
  const swags: THREE.Matrix4[] = [];
  const ends: THREE.Matrix4[] = [];
  const runs: [number, number][] = [];
  const bare: [number, number][] = [
    ...track.gaps.map((g): [number, number] => [g.from - 1.4, g.to + 1.4]),
    ...track.hands.map((h): [number, number] => [h.s - h.r - 1, h.s + h.r + 1]),
    ...track.planks.map((p): [number, number] => [p.from - 0.6, p.to + 0.6]),
    ...track.spoons.map((p): [number, number] => [p.s - 1.2, p.s + 1.2]),
    ...track.gulls.map((g): [number, number] => [g.s + 7, g.s + 19]),
    ...track.saucers.map((q): [number, number] => [q.s - q.r - 0.4, q.s + q.r + 0.4]),
    ...track.pours.map((p): [number, number] => [p.s - 2.4, p.s + 2.4]),
    ...track.puddles.map((p): [number, number] => [p.s - 2.2, p.s + 2.2]),
  ].sort((a, b) => a[0] - b[0]);
  let from = 1.5;
  for (const [a, b] of [...bare, [track.finish - 1.2, Infinity] as [number, number]]) {
    if (a - from > 2.5) runs.push([from, a]);
    from = Math.max(from, b);
  }
  const flat = new THREE.Vector3(0, 1, 0);
  const edge = (s: number, side: number): THREE.Vector3 => {
    const p = track.point(s, side * (track.at(s).width / 2 - 0.07));
    return new THREE.Vector3(p.x, p.y, p.z);
  };
  for (const [a, b] of runs) for (const side of [-1, 1]) {
    const n = Math.max(1, Math.round((b - a) / 5));
    let first = true;
    for (let i = 0; i < n; i++) {
      const [s0, s1] = [a + ((b - a) * i) / n, a + ((b - a) * (i + 1)) / n];
      // The bakery's own sill has a garland instead.
      if (side > 0 && place.bakery && edge(s0, 1).x < 29) continue;
      // The model's outside is +z, so on the left it runs the other way.
      const [p, q] = side > 0 ? [edge(s0, 1), edge(s1, 1)] : [edge(s1, -1), edge(s0, -1)];
      const x = q.clone().sub(p);
      const long = x.length();
      x.normalize();
      const z = new THREE.Vector3().crossVectors(x, flat).normalize();
      const m = new THREE.Matrix4().makeBasis(x, new THREE.Vector3().crossVectors(z, x), z).setPosition(p).scale(new THREE.Vector3(long / 5, 1, 1));
      swags.push(m);
      const last = side > 0 ? i === n - 1 : first;
      first = false;
      if (last) {
        const c = side > 0 ? q : edge(s0, -1);
        ends.push(at(c.x, c.y, c.z, [0, -track.at(s0).heading + (side > 0 ? 0 : Math.PI), 0]));
      }
    }
  }
  field.crowd('swag', 'swagFar', swags, { cast: true, within: 26 });
  put('cane', ends);

  // --- Chimney stacks: garland along the brick, lights from pot to pot, wreaths, and trees growing out of pots.
  const potsOf = (i: number): Pot[] => {
    const [x, y, z, turn = 0, row = 'A'] = place.stacks[i]!;
    return ROWS[row].map(([along, h, r]) => ({ x: x + Math.sin(turn) * along, rim: y + 28.82 + h, z: z + Math.cos(turn) * along, r }));
  };
  const roadAt = (x: number): number => track.samples.find((q) => q.x > x)?.z ?? 0;
  /** Which way a stack's long side runs, and which way its decorated side faces: back at you, or across at the road if the road runs along it. */
  const sideOf = (i: number): { along: THREE.Vector3; out: THREE.Vector3; beside: boolean } => {
    const [x, , z, turn = 0] = place.stacks[i]!;
    const beside = Math.abs(Math.sin(turn)) > 0.5;
    const along = new THREE.Vector3(Math.sin(turn), 0, Math.cos(turn));
    if (!beside && along.z < 0) along.negate();
    const out = new THREE.Vector3(-along.z, 0, along.x);
    if (beside && Math.sign(out.z) !== Math.sign(roadAt(x) - z)) out.negate();
    return { along, out, beside };
  };
  const garlands: THREE.Matrix4[] = [];
  const strands: THREE.Matrix4[] = [];
  const wreaths: THREE.Matrix4[] = [];
  const gifts: THREE.Matrix4[] = [];
  const baubles: THREE.Matrix4[] = [];
  const trees: THREE.Matrix4[] = [];
  const dir = new THREE.Vector3();
  const last = place.stacks.length - 1;
  const xmas = place.xmas ?? { waving: [], climbing: [], stuck: [], trees: [] };
  const busy = new Set([...xmas.waving, ...xmas.climbing, ...xmas.stuck].map((q) => q[0]));
  place.stacks.forEach(([x, y, z], i) => {
    if (Math.abs(z) > 40) return;
    const { along, out, beside } = sideOf(i);
    const off = (a: number, o: number): [number, number] => [x + along.x * a + out.x * o, z + along.z * a + out.z * o];
    // A garland's front is -z in its own model, and it runs along +x.
    const face = Math.atan2(-out.x, -out.z);
    const way = Math.sign(Math.cos(face) * along.x - Math.sin(face) * along.z);
    for (let k = 0; k < 5; k++) {
      const [gx, gz] = off(way * (k * 6.8 - 17), HALF_THICK + 0.85);
      garlands.push(at(gx, y + BRICK_TOP - 0.7, gz, [0, face, 0], [6.8 / 6.2, 1.25, 1.2]));
    }
    const reach = (p: Pot): number => (p.x - x) * along.x + (p.z - z) * along.z;
    const row = potsOf(i).sort((a, b) => reach(a) - reach(b));
    for (let k = 0; k + 1 < row.length; k++) {
      const [a, b] = [row[k]!, row[k + 1]!];
      const p = new THREE.Vector3(a.x + out.x * a.r, a.rim - 1.6, a.z + out.z * a.r);
      dir.set(b.x + out.x * b.r, b.rim - 1.6, b.z + out.z * b.r).sub(p);
      const long = dir.length();
      strands.push(at(p.x, p.y, p.z, [0, Math.atan2(dir.x, dir.z), 0]).multiply(at(0, 0, 0, [-Math.asin(dir.y / long), 0, 0], [1, 1, long / 6])));
    }
    // Wreaths hang on the pots beside the road, where you see them coming. On a row along the road they are turned halfway towards you.
    const hang = (pot: Pot): void => {
      const to = beside ? new THREE.Vector3(-1, 0, 0).add(out).normalize() : out;
      wreaths.push(at(pot.x + to.x * (pot.r + 0.25), pot.rim - 6.2, pot.z + to.z * (pot.r + 0.25), [0, Math.atan2(-to.z, to.x), 0], 0.82));
    };
    const road = roadAt(x - 20);
    const taken = busy.has(i) ? 1 : 0;
    const byRoad = [...row].sort((a, b) => Math.abs(a.z - road) - Math.abs(b.z - road));
    if (beside) [row[0]!, row[2]!].forEach(hang);
    else for (const pot of [byRoad[taken + 1]!, ...(i === last ? [byRoad[2]!] : [])]) hang(pot);
    for (let k = 0; k < 4; k++) {
      const size = span(1.5, 2.6);
      const list = rng() < 0.65 ? gifts : baubles;
      const [gx, gz] = off(span(-14, 14), 3.7);
      list.push(at(gx, y + BRICK_TOP + 0.45, gz, [0, span(0, 6), span(-0.05, 0.05)], size * (rng() < 0.5 ? 1 : 0.7)));
    }
  });
  const treeIn = (stack: number, pot: number, size: number): void => {
    const p = potsOf(stack)[pot];
    if (p) trees.push(at(p.x, p.rim - 0.9, p.z, [0, span(0, 6), 0], size));
  };
  for (const t of xmas.trees) treeIn(...t);

  // --- Presents and baubles somebody left along the ridge, wherever the road swings clear of it.
  const allPots = place.stacks.flatMap((_, i) => potsOf(i));
  for (const house of place.houses) for (let x = Math.max(34, house.from + 5); x < house.to - 5; x += span(6.5, 11)) {
    const road = track.samples.reduce((d, q) => (Math.abs(q.x - x) < 5 ? Math.min(d, Math.abs(q.z)) : d), 99);
    if (road < 5.2 || place.parapets.some((w) => Math.abs(w.x - x) < 6)) continue;
    // Some pots come up through the ridge itself.
    if (allPots.some((p) => Math.abs(p.x - x) < 8 && Math.abs(p.z) < p.r + 1.5)) continue;
    const top = house.ridge + 0.36;
    if (trees.length < 9 && rng() < 0.22) {
      trees.push(at(x, top - 0.6, 0, [0, span(0, 6), 0], span(0.55, 0.75)));
      gifts.push(at(x - 2.6, top - 0.1, span(-0.2, 0.2), [0, span(0, 6), 0], 1.5));
      continue;
    }
    let along = x;
    for (let k = 0; k < 1 + Math.floor(rng() * 3); k++) {
      const size = span(0.9, 2.1);
      const box = rng() < 0.6;
      (box ? gifts : baubles).push(at(along, top - 0.1, span(-0.25, 0.25), [span(-0.08, 0.08), span(0, 6), span(-0.08, 0.08)], box ? size : size * 0.55));
      along += size * 1.25;
    }
  }

  if (place.tower) trimTower(place.tower, track, at, { garlands, wreaths, trees, strands });

  // --- The bakery window dressed along its sill and its first crossbar.
  if (place.bakery) for (let k = 0; k < 4; k++) {
    garlands.push(at(0.1 + k * 6.2, 0.95, 4.0));
    garlands.push(at(0.1 + k * 6.2, 10.5, 4.65));
  }

  // --- Stockings on the washing line.
  const w = place.washing;
  if (w) {
    const height = (x: number): number => w.y - 1.6 * (1 - ((2 * (x - w.from)) / (w.to - w.from) - 1) ** 2);
    put('stocking', [262, 269, 276, 283, 290].map((x) => at(x, height(x) + 0.05, w.z, [span(-0.06, 0.06), span(-0.25, 0.25), span(-0.05, 0.05)], span(0.9, 1.05))), 170);
  }
  // --- A bow on every lantern post.
  put('bow', track.lanterns.map((s) => {
    const q = track.at(s);
    const p = track.point(s, -q.width / 2 + 0.17);
    return at(p.x - Math.cos(q.heading) * 0.05, p.y + 1.72, p.z - Math.sin(q.heading) * 0.05, [0, -q.heading, 0], 1.05);
  }));

  // --- Father Christmas: waving from a ledge, climbing into a chimney, stuck in another, and waiting at the finish.
  // These move, so each is a mesh of its own: the swing is worked out in the model's own space.
  const figures: { at: THREE.Vector3; sets: THREE.Mesh[] }[] = [];
  const alive = (name: 'santa' | 'legs', m: THREE.Matrix4): void => {
    const sets = (name === 'santa' ? ['santa', 'santaFar'] : ['legs']).map((n) => {
      const mesh = new THREE.Mesh(assets.props[n]![0]!.geometry, named[name]!);
      mesh.applyMatrix4(m);
      mesh.castShadow = mesh.receiveShadow = true;
      return mesh;
    });
    group.add(...sets);
    figures.push({ at: new THREE.Vector3().setFromMatrixPosition(m), sets });
  };
  for (const [i, along, turn] of xmas.waving) {
    const [x, y, z] = place.stacks[i]!;
    const step = y + BRICK_TOP + 0.4;
    alive('santa', at(x - 4.3, step, z + along, [0, turn, 0], 1.0));
    put('sack', [at(x - 3.9, step, z + along * 1.5, [0, 0.6, 0], 0.9)], 110);
  }
  for (const [i, pot] of xmas.climbing) {
    const p = potsOf(i)[pot]!;
    alive('santa', at(p.x + 0.7, p.rim - 2.9, p.z, [0, Math.PI - 0.1, 0], 1.3));
  }
  const end = track.length - 0.75;
  const spot = (s: number, e: number, turn: number, size: number, up = 0): THREE.Matrix4 => {
    const q = track.at(s);
    const p = track.point(s, e);
    return at(p.x, p.y + up, p.z, [0, turn - q.heading, 0], size);
  };
  alive('santa', spot(end, -0.15, Math.PI, 0.44));
  for (const [i, pot] of xmas.stuck) {
    const p = potsOf(i)[pot]!;
    alive('legs', at(p.x, p.rim, p.z, [0, Math.PI, 0], 1.1));
  }
  put('sack', [spot(end + 0.1, 1.35, 1.2, 0.36)], 90);
  gifts.push(spot(end - 0.9, 1.75, 0.3, 0.72), spot(end - 0.75, 1.05, 0.9, 0.5), spot(end - 0.5, -1.55, 0.5, 0.8), spot(end - 1.2, -1.75, 1.1, 0.5), spot(end - 0.5, -1.55, 0.2, 0.45, 0.62));
  baubles.push(spot(end - 1.5, 1.8, 0, 0.2), spot(end - 1.75, -1.75, 1, 0.24));
  for (const side of [-1, 1]) trees.push(spot(track.finish + 7.5, side * 2.1, side, 0.17));

  field.crowd('garland', 'garlandFar', garlands, { within: 34 });
  field.crowd('strand', 'strandFar', strands, { within: 44 });
  field.crowd('wreath', 'wreathFar', wreaths, { cast: true, within: 64 });
  field.crowd('gift', 'giftFar', gifts, { cast: true, within: 30 });
  field.crowd('bauble', 'baubleFar', baubles, { cast: true, within: 34 });
  field.crowd('tree', 'treeFar', trees, { cast: true, within: 44 });

  // --- Eight reindeer and a sleigh, a long way off, going the same way as you.
  const sleigh = new THREE.Mesh(assets.props.sleigh![0]!.geometry, named.festive!);
  sleigh.frustumCulled = false;
  group.add(sleigh);
  let day = 0;
  return {
    update: (dt, rider) => {
      day += dt;
      for (const f of figures) {
        const near = f.at.distanceTo(rider) < 60;
        f.sets[0]!.visible = near;
        if (f.sets[1]) f.sets[1].visible = !near;
        else f.sets[0]!.visible = f.at.distanceTo(rider) < 170;
      }
      const gone = (day * 13 + 440) % 1300;
      const bob = Math.sin(day * 0.5);
      sleigh.position.set(gone - 80, 38 + bob * 4 + gone * 0.03, -205);
      sleigh.rotation.set(0, 0, 0.05 + Math.cos(day * 0.5) * 0.03);
      sleigh.scale.setScalar(0.8);
    },
  };
}

/** Falling snow: a box of flakes that wraps round the camera, so it never runs out and costs one draw. `carried` is how far gusts have blown it. */
export function makeSnowfall(maps: Textures, count: number, carried: Node = float(0)): THREE.Mesh {
  const { instanceIndex, vec4, mod, cameraPosition, cameraViewMatrix, cameraProjectionMatrix } = T;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  for (const name of ['position', 'uv', 'normal']) g.setAttribute(name, quad.getAttribute(name));
  g.instanceCount = count;
  const id: Node = instanceIndex.toFloat();
  const seed = vec3(hash(id), hash(id.add(5000)), hash(id.add(10000)));
  const box = vec3(34, 18, 34);
  const own = hash(id.add(15000));
  const drift = vec3(time.mul(0.55).add(sin(time.mul(0.8).add(seed.x.mul(40))).mul(0.45)), time.mul(own.mul(-0.7).sub(0.9)), time.mul(0.3).add(sin(time.mul(0.9).add(seed.z.mul(40))).mul(0.45)).add(carried.mul(own.mul(0.5).add(0.75))));
  const spot = mod(seed.mul(box).add(drift).sub(cameraPosition), box).sub(box.mul(0.5)).add(cameraPosition);
  const view = cameraViewMatrix.mul(vec4(spot, 1));
  const away = view.z.negate();
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  m.vertexNode = cameraProjectionMatrix.mul(view.add(vec4(positionGeometry.xy.mul(own.mul(own).mul(0.05).add(0.035)), 0, 0)));
  // None right in front of your eyes, and none so far off that they become a grey veil.
  const seen = varying(smoothstep(1.6, 4, away).mul(smoothstep(17, 12, away)).mul(max(own, 0.45)));
  const st = uv().sub(0.5);
  m.colorNode = vec3(0.92, 0.93, 1.0);
  m.opacityNode = smoothstep(0.5, 0.12, st.length()).mul(seen).mul(texture(maps.fog, st.add(varying(seed.xy))).r.mul(0.5).add(0.55)).mul(0.9);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 7;
  mesh.layers.set(NO_AO_LAYER);
  return mesh;
}

/** Lays snow on anything that faces up. `hold` is how easily it settles: slates 0.3, flat tops more. */
export function snowed(maps: Textures, hold: number): { cover: Node; color: Node } {
  const xz = positionWorld.xz;
  const drifts = texture(maps.fog, xz.mul(0.043).add(positionWorld.y.mul(0.03))).r.mul(0.72).add(texture(maps.fog, xz.mul(0.31)).g.mul(0.22)).add(texture(maps.crumb_m, xz.mul(0.17)).b.mul(0.06));
  const cover = smoothstep(0, 0.2, normalWorld.y.add(drifts.sub(0.5).mul(1.1)).sub(float(1).sub(hold)));
  const fine = texture(maps.stone_m, xz.mul(0.4)).r;
  return { cover, color: vec3(0.74, 0.79, 0.88).mul(mix(0.88, 1.08, fine)) };
}
