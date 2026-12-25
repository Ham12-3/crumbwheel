/** Our street of rooftops: a waffle road over slate and clay, with the terraces of London standing in fog. One unit is about 5 cm. */
import * as THREE from 'three/webgpu';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeRng } from '../../sim/math.ts';
import type { Track } from '../../sim/track.ts';
import type { World } from '../world.ts';
import type { Assets } from './assets.ts';
import { makeSmoke } from './extras.ts';
import { decorate, makeSnowfall } from './festive.ts';
import { FOG_TOP, air, fogRipple, sunDir } from './light.ts';
import { lanternLook } from './materials.ts';
import type { Materials } from './materials.ts';
import type { House, OnRoof, Place } from './places.ts';
import { LINE_HIGH } from './perils.ts';
import { NO_AO_LAYER } from './post.ts';
import { TABLE_HALF, TABLE_PITCH, TABLE_TALL, layTable } from './tea.ts';
import { bracket, buildTower, hider } from './tower.ts';
import { Scatter, complete, seeded } from './scatter.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';
import { THICKNESS, buildWaffle, noise2 } from './waffle.ts';

const PITCH = (37 * Math.PI) / 180;
const EAVES = 73;
type Turn = [number, number, number];

export interface Stage { detail: boolean; effects: boolean; /** Dress it for Christmas. */ festive?: boolean; /** Bends the smoke: -1 to 1. */ wind?: Node }

export function buildRooftops(track: Track, place: Place, assets: Assets, mats: Materials, stage: Stage): World {
  const group = new THREE.Group();
  const { props } = assets;
  const rng = makeRng(20);
  const span = (a: number, b: number): number => a + (b - a) * rng();
  const o = new THREE.Object3D();
  o.rotation.order = 'YZX';
  const field = new Scatter(props, mats.named);
  group.add(field.group);
  if (place.tower) {
    field.hides = hider(place.tower);
    // The road climbs over its own first roof, so that roof goes in smaller pieces.
    field.cell = 24;
  }
  const at = (x: number, y: number, z: number, turn: Turn = [0, 0, 0], scale: number | [number, number, number] = 1): THREE.Matrix4 => {
    o.position.set(x, y, z);
    o.rotation.set(...turn);
    if (typeof scale === 'number') o.scale.setScalar(scale);
    else o.scale.set(...scale);
    o.updateMatrix();
    return o.matrix.clone();
  };
  const block = (material: string, shape: number[], index: number[], uvs?: number[]): THREE.Mesh => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(shape, 3));
    if (uvs) g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    g.setIndex(index);
    const flat = g.toNonIndexed();
    flat.computeVertexNormals();
    const mesh = new THREE.Mesh(complete(flat), mats.named[material]!);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
    return mesh;
  };

  const joints = buildWaffle(track, mats.waffle, field);

  /** What a trestle can stand on under a point, or null where there is only fog. */
  const ground = (x: number, z: number): number | null => {
    if (place.bakery && x < 28.5 && z > -3.2) return null;
    const { table } = place;
    if (table && x > table.from - 0.3 && Math.abs(z - table.z) < TABLE_HALF) return table.top + 0.2;
    const wall = place.parapets.find((w) => Math.abs(w.x - x) < 3.2);
    const house = place.houses.find((h) => x >= h.from && x <= h.to);
    const slope = Math.abs(z) * Math.tan(PITCH);
    if (wall) return wall.ridge + wall.rise + 0.9 - slope;
    return house ? house.ridge - 1.0 - slope : null;
  };

  // --- Our own roofs, laid course by course, with slips and gaps.
  const reach = (x: number, z: number): number => {
    let best = Infinity;
    for (let i = 0; i < track.samples.length; i += 10) best = Math.min(best, Math.hypot(track.samples[i]!.x - x, track.samples[i]!.z - z));
    return best;
  };
  const onSlope = (x: number, y: number, z: number, side: number, extra = 0): THREE.Matrix4 =>
    at(x, y, z, [0, (-side * Math.PI) / 2, 0]).multiply(new THREE.Matrix4().makeRotationZ(-PITCH + extra));
  const SIZES = { slate: { wide: 5.62, gauge: 4.35, long: 9.8, lift: 0.094, models: ['slate0', 'slate1', 'slate2', 'slate3'] }, tile: { wide: 4.12, gauge: 2.95, long: 6.3, lift: 0.1, models: ['tile0', 'tile1', 'tile2'] } };
  const mosses: THREE.Matrix4[] = [];
  const ridges: THREE.Matrix4[] = [];
  const inWindow = (x: number, side: number, down: number, long: number): boolean =>
    place.skylights.some((w) => w.side === side && Math.abs(x - w.x) < 8.6 && down > w.down - long + 0.6 && down < w.down + 16.4) ||
    place.dormers.some((w) => w.side === side && Math.abs(x - w.x) < 9.6 && down > w.down - 26 && down < w.down + 3);
  const cover = (house: House): void => {
    const size = SIZES[house.cover];
    const pieces: THREE.Matrix4[] = [];
    for (const side of [-1, 1] as const) for (let row = 0; row * size.gauge < EAVES; row++) for (let c = 0; ; c++) {
      const x = house.from + (c + (row % 2) * 0.5) * size.wide;
      if (x > house.to) break;
      const down = row * size.gauge + 0.6;
      const sag = noise2(x * 0.05, row * 0.3 * (size.gauge / 4.35) + side * 9, 3) * 0.28;
      const slip = rng() < 0.035 ? span(0.5, 1.6) : span(-0.08, 0.1);
      const y = house.ridge - 0.62 - (down + slip) * Math.sin(PITCH) + sag;
      const z = side * (down + slip) * Math.cos(PITCH);
      // Below the fog nothing is ever seen.
      if (y < -38 || inWindow(x, side, down, size.long)) continue;
      const m = onSlope(x, y, z, side, size.lift + span(-0.006, 0.016)).multiply(new THREE.Matrix4().makeRotationY(span(-0.013, 0.013) + (slip > 0.4 ? span(-0.07, 0.07) : 0)));
      pieces.push(m);
      if (stage.detail && row > 0 && rng() < 0.72 * (house.cover === 'tile' ? 0.45 : 1) && reach(x, z) < 20) {
        // Moss grows where water lingers: along the lower lip, most of all at the corners.
        const n = 1 + Math.floor(rng() * 2.6);
        for (let i = 0; i < n; i++) {
          const wide = span(0.22, 0.6) * (rng() < 0.15 ? 1.7 : 1);
          const across = rng() < 0.6 ? Math.sign(rng() - 0.5) * (size.wide * 0.46 - wide * 0.8) : span(-2, 2) * (size.wide / 5.62);
          const spot = at(size.long - span(0.35, 0.6), house.cover === 'tile' ? 0.24 : 0.16, across, [0, span(-0.12, 0.12), -0.1], [span(0.28, 0.5), span(0.09, 0.16), wide]);
          mosses.push(m.clone().multiply(spot));
        }
      }
    }
    field.add(size.models, pieces, { cast: true, far: `${house.cover}Far`, within: 24 });
    for (let x = house.from; x < house.to - 2; x += 8.9) ridges.push(at(x, house.ridge - 0.08 + noise2(x * 0.05, 9, 3) * 0.2, 0, [span(-0.03, 0.03), span(-0.012, 0.012), span(-0.008, 0.008)]));
    // The dark underside, so no light shows between slates.
    const drop = EAVES * Math.sin(PITCH);
    const out = EAVES * Math.cos(PITCH);
    const y = house.ridge - 1.5;
    const { from: a, to: b } = house;
    block('soot', [a, y, 0, b, y, 0, b, y - drop, out, a, y - drop, out, b, y - drop, -out, a, y - drop, -out], [0, 3, 2, 0, 2, 1, 0, 1, 4, 0, 4, 5]);
  };
  place.houses.forEach(cover);
  // Under snow there is no moss to see, and what it cost pays for the decorations.
  if (!stage.festive) field.add(['moss0', 'moss1'], mosses, { cast: true, far: null, within: place.bunting ? 22 : 34 });
  field.add('ridge', ridges, { cast: true, material: mats.named.ridge!, far: 'ridgeFar', within: 40 });

  // --- Party walls: rendered sides, coping stones laid down each slope.
  const coping: THREE.Matrix4[] = [];
  for (const w of place.parapets) {
    const top = w.ridge + w.rise;
    const low = top - EAVES * Math.sin(PITCH);
    const out = EAVES * Math.cos(PITCH);
    const shape: number[] = [];
    const uvs: number[] = [];
    for (const x of [w.x - 2.6, w.x + 2.6]) for (const [y, z] of [[top, 0], [low, out], [low - 14, out], [top - 14, 0], [low - 14, -out], [low, -out]] as const) {
      shape.push(x, y, z);
      uvs.push(z / 9, y / 9);
    }
    block('stone', shape, [0, 2, 1, 0, 3, 2, 0, 5, 4, 0, 4, 3, 6, 7, 8, 6, 8, 9, 6, 10, 11, 6, 9, 10], uvs);
    for (const side of [-1, 1]) for (let d = 4.4; d < EAVES; d += 8.95) coping.push(at(w.x + span(-0.06, 0.06), top - d * Math.sin(PITCH) + 0.02, side * d * Math.cos(PITCH), [side * PITCH, span(-0.006, 0.006), 0]));
  }
  field.add('coping', coping, { cast: true });

  // --- Loose bricks for walls that are seen close to. `turn` 0 faces the sun side, a quarter turn faces back down the street.
  const lay = (keep: (along: number, y: number) => boolean, from: number, to: number, low: number, high: number, put: (along: number, y: number, long: number) => THREE.Matrix4): void => {
    const bricks: THREE.Matrix4[] = [];
    for (let row = 0; low + row * 1.56 < high; row++) for (let a = from - (row % 2) * 2.375; a < to; a += 4.75) {
      const y = low + row * 1.56;
      const start = Math.max(a, from);
      const long = Math.min(a + 4.55, to) - start;
      if (long < 0.7 || !keep(start + long / 2, y + 0.7)) continue;
      bricks.push(put(start, y, long / 4.55).multiply(at(0, 0, span(-0.05, 0.05), [0, span(-0.006, 0.006), span(-0.006, 0.006)])));
    }
    field.add(['brick0', 'brick1', 'brick2'], bricks, { cast: true, far: 'brickFar', within: 60 });
  };
  if (place.gable) {
    const { x, ridge } = place.gable;
    const under = (z: number): number => ridge + 0.6 - Math.abs(z) * Math.tan(PITCH);
    lay((a, y) => y < under(-a) - 0.6, -56, 56, -44, ridge, (a, y, long) => at(x, y, -a, [0, Math.PI / 2, 0], [long, 1, 1]));
    const e = 58;
    block('mortar', [x + 0.16, ridge, 0, x + 0.16, under(e), e, x + 0.16, -60, e, x + 0.16, -60, -e, x + 0.16, under(e), -e], [0, 1, 2, 0, 2, 3, 0, 3, 4], [0, 0, 8, -6, 8, -9, -8, -9, -8, -6]);
  }
  if (place.bakery) {
    field.add('bakery', [at(0, 0, 0)], { cast: true, far: null, within: 70 });
    field.add('rack', [at(0, 0, 0)], { cast: true, far: null, within: 40 });
    const hole = (x: number, y: number): boolean => (x > 0 && x < 25 && y > -0.6 && y < 33.4) || (x < 28.3 && x > -9 && y > -2.4 && y < -0.8);
    // Bricks beside the window are cut to fit, so its edge is straight.
    lay((x, y) => !hole(x, y), -14.25, 0, -14, 47, (x, y, long) => at(x, y, 3.4, [0, 0, 0], [long, 1, 1]));
    lay((x, y) => !hole(x, y), 25, 32, -14, 47, (x, y, long) => at(x, y, 3.4, [0, 0, 0], [long, 1, 1]));
    lay((_, y) => y < -2.6 || y > 33.6, 0, 25, -14, 47, (x, y, long) => at(x, y, 3.4, [0, 0, 0], [long, 1, 1]));
    const slab = (x0: number, x1: number, y0: number, y1: number, z0: number, z1: number): void => {
      const mesh = block('mortar', [x0, y0, z0, x1, y0, z0, x1, y1, z0, x0, y1, z0, x0, y0, z1, x1, y0, z1, x1, y1, z1, x0, y1, z1],
        [0, 3, 2, 0, 2, 1, 1, 2, 6, 1, 6, 5, 4, 5, 6, 4, 6, 7, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3]);
      const p = mesh.geometry.getAttribute('position');
      const st = mesh.geometry.getAttribute('uv');
      for (let i = 0; i < p.count; i++) st.setXY(i, (p.getX(i) + p.getZ(i)) / 7, p.getY(i) / 7);
    };
    slab(-60, -0.02, -40, 47, 3.56, 5);
    slab(25.02, 32, -40, 47, 3.56, 5);
    slab(-0.02, 25.02, 33.5, 47, 3.56, 5);
    slab(-0.02, 25.02, -40, -2.2, 3.56, 5);
    slab(-60, 32, 46, 47, 5, 60);
    slab(31.6, 32, -40, 46, 5, 60);
  }

  // --- Chimney stacks, windows in the roof, aerials.
  for (const [x, y, z, turn = 0, pots = 'A'] of place.stacks) for (const part of ['stack', `pots${pots}`]) {
    field.add(part, [at(x, y, z, [0, turn, 0])], { cast: true, far: `${part}Far`, castFar: true, within: 42 });
  }
  const houseAt = (x: number): House => place.houses.find((h) => x >= h.from && x <= h.to)!;
  const slopeAt = (w: OnRoof, raise: number): [number, number, number] => [w.x, houseAt(w.x).ridge - 0.3 + raise - w.down * Math.sin(PITCH), w.side * w.down * Math.cos(PITCH)];
  field.add('skylight', place.skylights.map((w) => onSlope(...slopeAt(w, 0.1), w.side)), { cast: true });
  // Their little roofs are laid with real slates too.
  const caps: THREE.Matrix4[] = [];
  for (const w of place.dormers) for (const side of [-1, 1]) for (let row = 0; row < 3; row++) for (let c = 0; c < 9; c++) {
    const down = row * 4.1 + 0.3;
    const along = -30.5 + (c + (row % 2) * 0.5) * 3.95;
    if (along > 2.4) continue;
    const slope = 0.695;
    caps.push(at(...slopeAt(w, 0), [0, (-w.side * Math.PI) / 2, 0])
      .multiply(at(along, 25.6 - down * Math.sin(slope), side * down * Math.cos(slope), [0, (-side * Math.PI) / 2, 0]))
      .multiply(new THREE.Matrix4().makeRotationZ(-slope + 0.1 + span(-0.01, 0.014))).multiply(at(0, 0, 0, [0, span(-0.015, 0.015), 0], [0.62, 0.8, 0.7])));
  }
  field.add(['slate0', 'slate1', 'slate2', 'slate3'], caps, { cast: true, far: 'slateFar', within: 24 });
  field.add('dormer', place.dormers.map((w) => at(...slopeAt(w, 0), [0, (-w.side * Math.PI) / 2, 0])), { cast: true });
  if (place.smoking.length) group.add(makeSmoke(assets.textures, place.smoking.map((i) => new THREE.Vector3(place.stacks[i]![0], place.stacks[i]![1] + (place.stacks[i]![4] === 'C' ? 40 : 44), place.stacks[i]![2] + 0.2)), stage.wind));

  // --- Terraces standing in the fog. Each row runs along x, so the houses are turned a quarter.
  const houses: THREE.Matrix4[] = [];
  const quarter = Math.PI / 2;
  for (let x = place.terraceFrom; x < 1000 + place.terraceFrom; x += 100) houses.push(at(x, -4 - span(0, 7), 0, [0, quarter + span(-0.01, 0.01), 0]));
  for (const z of [-330, -560, -830, 320, 580]) {
    const step = span(-10, 6);
    for (let x = -160 + span(0, 90); x < 1700; x += 100.5) {
      if (rng() < 0.05) continue;
      houses.push(at(x, -9 + step + span(-7, 5) - Math.abs(z) * 0.006, z + span(-3, 3), [0, quarter + (z < 0 ? 0 : Math.PI), 0]));
    }
  }
  const near = houses.filter((h) => Math.abs(h.elements[14]!) < 400 && h.elements[12]! < track.at(track.length).x + 300);
  // Swapped three at a time: they stand in rows, so neighbours come close together.
  for (let i = 0; i < near.length; i += 3) field.add('terrace', near.slice(i, i + 3), { far: 'terraceFar', within: 200, key: 'all' });
  field.add('terraceFar', houses.filter((h) => !near.includes(h)));
  field.add('spire', [at(690, -34, -655, [0, 0.3, 0], 1.25), at(1180, -40, 330, [0, 0.2, 0], 1.1)]);
  const aerials: THREE.Matrix4[] = place.aerials.map(([x, y, z, size]) => at(x, y, z, [0.03, 0.5, -0.05], size));
  near.forEach((h, i) => {
    if (i % 2) return;
    const p = new THREE.Vector3(span(-14, 14), 30, 50).applyMatrix4(h);
    aerials.push(at(p.x, p.y, p.z, [span(-0.06, 0.06), span(0, 6), span(-0.06, 0.06)], span(0.8, 1.3)));
  });
  if (stage.detail) field.add('aerial', aerials);

  // --- Chopstick trestles, lashed with twine, hold every joint up.
  const stick = new THREE.CylinderGeometry(0.062, 0.078, 1, 12, 1).translate(0, 0.5, 0);
  complete(stick);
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
  const tie = (p: THREE.Vector3, heading: number): void => void knots.push(at(p.x, p.y, p.z, [0, -heading, 0]));
  for (const s of joints) {
    const q = track.at(s);
    if (place.tower && bracket(track, place.tower, s, between)) continue;
    if (place.bakery && ground(q.x, q.z) === null && q.x < 28.5) continue; // the cooling rack holds this part
    const half = q.width / 2;
    const spot = (e: number, y: number, lean = 0): THREE.Vector3 => new THREE.Vector3(q.x - Math.sin(q.heading) * e + Math.cos(q.heading) * lean, y, q.z + Math.cos(q.heading) * e + Math.sin(q.heading) * lean);
    const under = q.y - THICKNESS - 0.02;
    between(spot(-half - 0.35, under, span(-0.05, 0.05)), spot(half + 0.35, under + span(-0.02, 0.02), span(-0.05, 0.05)), 1.1);
    if (ground(q.x, q.z) === null) continue; // over the alley the canes do it
    const feet = [-1, 1].map((side) => {
      const head = spot(side * (half - 0.35), under + 0.16, 0.13);
      const foot = spot(side * (half + 0.05), 0, 0.13 + span(-0.1, 0.1));
      foot.y = (ground(foot.x, foot.z) ?? under - 3) - 0.25;
      if (head.y - foot.y > 6) {
        // Longer than one chopstick, so two are lashed together.
        const [low, high] = [foot.clone().lerp(head, 0.44), foot.clone().lerp(head, 0.57)];
        between(foot, high.clone().add(new THREE.Vector3(0.07, 0, 0.05)));
        between(low, head);
        tie(foot.clone().lerp(head, 0.47).add(new THREE.Vector3(0.03, 0, 0.02)), q.heading);
        tie(foot.clone().lerp(head, 0.54).add(new THREE.Vector3(0.03, 0, 0.02)), q.heading);
      } else between(foot, head);
      tie(spot(side * (half - 0.34), under - 0.02, 0.06), q.heading);
      return { foot, head };
    });
    const tall = under - Math.min(feet[0]!.foot.y, feet[1]!.foot.y);
    if (tall > 3.2) {
      const mid = (f: { foot: THREE.Vector3; head: THREE.Vector3 }, t: number): THREE.Vector3 => f.foot.clone().lerp(f.head, t);
      between(mid(feet[0]!, 0.35), mid(feet[1]!, 0.9), 0.8);
      between(mid(feet[1]!, 0.35), mid(feet[0]!, 0.9), 0.8);
    }
  }
  if (place.table) {
    layTable(track, place, field, at, between, !!stage.festive);
    // The terrace itself: paving, on walls that go down into the fog.
    const { from, count, z, top } = place.table;
    const [x0, x1, z0, z1, y1, y0] = [from - 4, from + count * TABLE_PITCH + 34, z - 46, z + 46, top - TABLE_TALL, -70];
    const uv = [x0, z0, x1, z0, x1, z1, x0, z1].map((u) => u / 9);
    block('stone', [x0, y1, z0, x1, y1, z0, x1, y1, z1, x0, y1, z1], [0, 2, 1, 0, 3, 2], uv);
    const up = y1 / 9;
    const low = y0 / 9;
    block('stone', [x0, y1, z1, x1, y1, z1, x1, y0, z1, x0, y0, z1], [0, 2, 1, 0, 3, 2], [x0 / 9, up, x1 / 9, up, x1 / 9, low, x0 / 9, low]);
    block('stone', [x0, y1, z0, x1, y1, z0, x1, y0, z0, x0, y0, z0], [0, 1, 2, 0, 2, 3], [x0 / 9, up, x1 / 9, up, x1 / 9, low, x0 / 9, low]);
  }
  if (place.alley) {
    // Two long canes under the road, resting on the party wall at each side.
    const { from, to } = place.alley;
    const inside = track.samples.filter((q) => q.x > from - 7 && q.x < to + 7);
    const [a, b] = [inside[0]!, inside.at(-1)!];
    for (const e of [-1.15, 1.15]) between(new THREE.Vector3(a.x, a.y - THICKNESS - 0.24, a.z + e), new THREE.Vector3(b.x, b.y - THICKNESS - 0.24, b.z + e), 2.1);
  }
  const washing = [...(place.washing ? [{ ...place.washing, items: place.washing.towels.map((x): [string, number] => ['towel', x]) }] : []), ...(place.lines ?? []).map((w) => (stage.festive && w.xmas ? { ...w, items: w.xmas } : w))];
  const highAt = (w: (typeof washing)[number], x: number): number => w.y - 1.6 * (1 - ((2 * (x - w.from)) / (w.to - w.from) - 1) ** 2);
  const WIDE: Record<string, number[]> = { towel: [-6.4, 0, 6.4], sheet: [-12.4, -4, 4, 12.4], shirt: [-7.8, 0, 7.8], socks: [-1.7, 1.7], stocking: [0], coat: [-3.4, 3.4], trousers: [-2.4, 2.4] };
  const pegs: THREE.Matrix4[] = [];
  const cords: THREE.BufferGeometry[] = [];
  for (const w of washing) {
    for (const [x, tip] of [[w.from, 0.4], [w.to, -0.4]] as const) {
      const foot = new THREE.Vector3(x - tip * 3, (ground(x - tip * 3, w.z) ?? -20) - 0.4, w.z);
      between(foot, new THREE.Vector3(x, w.y + 0.5, w.z), 3.4);
    }
    const line: THREE.Vector3[] = [];
    for (let i = 0; i <= 30; i++) line.push(new THREE.Vector3(w.from + ((w.to - w.from) * i) / 30, w.y - 1.6 * (1 - (i / 15 - 1) ** 2), w.z));
    cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(line), 60, 0.07, 6));
    const height = (x: number): number => highAt(w, x);
    for (const kind of new Set(w.items.map((q) => q[0]))) {
      if (stage.festive && kind === 'towel') continue; // stockings hang there instead
      field.add(kind, w.items.filter((q) => q[0] === kind).map(([, x]) => at(x, height(x) + 0.1, w.z, [0, 0, (height(x + 5) - height(x - 5)) / 10])), { cast: true });
    }
    pegs.push(...w.items.flatMap(([kind, x]) => WIDE[kind]!.map((d) => at(x + d, height(x + d) - 0.55, w.z - 0.1, [0, 0, -Math.PI / 2], 1.5))));
  }
  field.add('peg', pegs, place.lines ? { far: null, within: 60 } : {});
  // --- Lines across the road for the spoons, on two poles or tied to the washing lines beside it.
  const cord = (a: THREE.Vector3, b: THREE.Vector3, sag: number, thick = 0.035): void => {
    const points = Array.from({ length: 9 }, (_, i) => a.clone().lerp(b, i / 8).add(new THREE.Vector3(0, sag * ((i / 4 - 1) ** 2 - 1), 0)));
    cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, thick, 6));
  };
  if (place.tower) buildTower(track, place, field, at, block, group, assets, mats.named);
  else for (const sp of track.spoons) {
    const q = track.at(sp.s);
    const top = q.y + LINE_HIGH + 0.25;
    const ends = [-1, 1].map((side) => {
      const e = side * (q.width / 2 + 1.15);
      const [x, z] = [q.x - Math.sin(q.heading) * e, q.z + Math.cos(q.heading) * e];
      const floor = ground(x, z);
      const beside = washing.filter((w) => q.x > w.from && q.x < w.to && Math.sign(w.z - q.z) === side).sort((a, b) => Math.abs(a.z - q.z) - Math.abs(b.z - q.z))[0];
      if (floor === null && beside) return new THREE.Vector3(q.x, highAt(beside, q.x), beside.z);
      const foot = new THREE.Vector3(x, (floor ?? q.y - 6) - 0.4, z);
      const tip = new THREE.Vector3(x + span(-0.05, 0.05), top + 0.35, z + side * 0.12);
      const [low, high] = [foot.clone().lerp(tip, 0.45), foot.clone().lerp(tip, 0.55)];
      between(foot, high.clone().add(new THREE.Vector3(0.14, 0, 0)), 1.7);
      between(low, tip, 1.6);
      tie(foot.clone().lerp(tip, 0.47).add(new THREE.Vector3(0.07, 0, 0)), q.heading);
      tie(foot.clone().lerp(tip, 0.53).add(new THREE.Vector3(0.07, 0, 0)), q.heading);
      // A brace to the road's own beam, so it cannot fall over.
      between(new THREE.Vector3(q.x, q.y - THICKNESS - 0.1, q.z), new THREE.Vector3(x, q.y - THICKNESS + 0.1, z), 1);
      return new THREE.Vector3(x, top, z);
    });
    const middle = q.y + LINE_HIGH;
    cord(ends[0]!, ends[1]!, (ends[0]!.y + ends[1]!.y) / 2 - middle);
  }
  // --- Wafer planks lie on two ropes, pulled tight between the trestles at each end.
  for (let i = 0; i < track.planks.length; ) {
    let j = i;
    while (j + 1 < track.planks.length && track.planks[j + 1]!.from - track.planks[j]!.to < 0.01) j++;
    const [a, b] = [track.planks[i]!.from - 0.55, track.planks[j]!.to + 0.55];
    for (const side of [-1, 1]) {
      const e = side * track.at((a + b) / 2).width * 0.31;
      const run = Array.from({ length: Math.ceil((b - a) / 3) + 1 }, (_, k, all = Math.ceil((b - a) / 3)) => {
        const p = track.point(a + ((b - a) * k) / all, e);
        return new THREE.Vector3(p.x, p.y - 0.4, p.z);
      });
      cords.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(run), run.length * 6, 0.085, 7));
    }
    i = j + 1;
  }
  if (cords.length) {
    const ropes = new THREE.Mesh(complete(mergeGeometries(cords)), mats.named.twine!);
    ropes.castShadow = ropes.receiveShadow = true;
    group.add(ropes);
  }
  const legs = new THREE.InstancedMesh(stick, mats.named.wood!, sticks.length);
  sticks.forEach((m, i) => legs.setMatrixAt(i, m));
  legs.castShadow = legs.receiveShadow = true;
  legs.computeBoundingSphere();
  group.add(legs);
  // Each lashing is five turns of twine. From further off a plain collar does.
  const turns = Array.from({ length: 5 }, (_, k) => new THREE.TorusGeometry(0.105, 0.02, 6, 14)
    .applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(k % 2 ? 0.75 : -0.75, k > 2 ? 1.2 : 0, 0)).setPosition(0, (k - 2) * 0.028, 0)));
  field.give('lash', [{ geometry: complete(mergeGeometries(turns)), material: 'twine' }]);
  field.give('lashFar', [{ geometry: complete(new THREE.CylinderGeometry(0.115, 0.115, 0.2, 7, 1, true)), material: 'twine' }]);
  field.crowd('lash', 'lashFar', knots, { cast: true, within: 22 });

  // --- Lanterns.
  /** Knots, wire, wick and rims: too small to see from far away. */
  const trinkets: { at: THREE.Vector3; parts: THREE.Mesh[]; whole: THREE.Group }[] = [];
  const lanterns: World['lanterns'] = track.lanterns.map((s) => {
    const parts: THREE.Mesh[] = [];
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
      if (!['glass', 'flame', 'wood'].includes(piece.material)) parts.push(mesh);
      g.add(mesh);
    }
    g.position.set(p.x, p.y, p.z);
    g.rotation.y = -q.heading + 0.25;
    if (stage.detail) group.add(g);
    trinkets.push({ at: g.position, parts, whole: g });
    const lamp = new THREE.Vector3(0, 2.02, -0.5).applyEuler(g.rotation).add(g.position);
    return { s, position: new THREE.Vector3(p.x, p.y + 1.4, p.z), lamp, light: (on: number) => (look.lit.value = on), fade: (a: number) => (look.fade.value = a) };
  });
  // A few flocks crossing the morning, a long way off.
  const flocks = stage.effects ? [[90, 38, -210, 9], [330, 52, -320, 13], [430, 30, -170, 6]].map(([x, y, z, n]) => {
    const flock = new THREE.Group();
    for (const piece of props.bird!) {
      const birds = new THREE.InstancedMesh(seeded(piece.geometry, Float32Array.from({ length: n! }, (_, i) => i * 11 + 3)), mats.named[piece.material]!, n!);
      for (let i = 0; i < n!; i++) {
        const back = Math.ceil(i / 2) * 7;
        birds.setMatrixAt(i, at(-back + span(-2, 2), span(-3, 3), back * (i % 2 ? 0.8 : -0.8) + span(-2, 2), [0, span(-0.12, 0.12), 0], span(0.9, 1.15)));
      }
      birds.frustumCulled = false;
      flock.add(birds);
    }
    flock.position.set(x!, y!, z!);
    flock.rotation.y = 0.35;
    group.add(flock);
    return { flock, x: x!, z: z! };
  }) : [];
  let day = 0;
  const eye = new THREE.Vector3();
  const candle = new THREE.PointLight(0xff9a45, 0, 9, 2);
  group.add(candle);

  if (stage.detail) dress(track, place, mats, field, at, rng, !stage.festive);
  const festive = stage.festive ? decorate(track, place, assets, mats.named, field, group, at) : null;
  const carried = T.uniform(0);
  if (festive && stage.effects) group.add(makeSnowfall(assets.textures, 1500, carried));
  const fogSheets = stage.effects ? makeFogSea(assets) : [];
  fogSheets.forEach((m) => group.add(m));
  if (stage.effects) group.add(makeMotes());

  return {
    group, lanterns,
    update: (dt, x, y, z, lantern) => {
      day += dt;
      flocks.forEach((f, i) => {
        const gone = ((day * (15 + i * 2)) % 700) - 160;
        f.flock.position.x = f.x + gone * Math.cos(0.35);
        f.flock.position.z = f.z - gone * Math.sin(0.35);
      });
      field.update(eye.set(x, y, z));
      festive?.update(dt, eye);
      // Gusts carry the snow across the road, the same way as the smoke.
      if (stage.wind) carried.value += (stage.wind as unknown as { value: number }).value * dt * 7;
      for (const t of trinkets) {
        // On the longer levels the far ones are lost in haze anyway.
        if (place.bunting) t.whole.visible = t.at.distanceTo(eye) < 210;
        const near = t.at.distanceTo(eye) < (place.bunting ? 40 : 65);
        if (t.parts[0]?.visible !== near) for (const m of t.parts) m.visible = near;
      }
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
  track: Track, place: Place, mats: Materials, field: Scatter,
  at: (x: number, y: number, z: number, turn?: [number, number, number], scale?: number | [number, number, number]) => THREE.Matrix4,
  rng: () => number,
  damp: boolean,
): void {
  const span = (a: number, b: number): number => a + (b - a) * rng();
  const spin = (): [number, number, number] => [span(0, 6), span(0, 6), span(0, 6)];
  const inPocket = (u: number): number => Math.floor(u / 0.5) * 0.5 + 0.25 + span(-0.11, 0.11);
  const crumbs: THREE.Matrix4[][] = [[], [], [], []];
  const grains: THREE.Matrix4[] = [];
  const metres = track.length / 56;
  for (let i = 0; i < 520 * metres; i++) {
    const heap = Math.floor(rng() * 14 * metres);
    const s = i % 3 ? span(0.5, track.length - 0.5) : 3 + heap * 3.7 + span(-0.8, 0.8);
    const side = rng() < 0.5 ? -1 : 1;
    if (!track.solidAt(s) || track.at(s).surface !== 'waffle') continue;
    const e = i % 3 ? span(-1.7, 1.7) : side * (1.05 + rng() * 0.65);
    const size = 0.01 + 0.036 * rng() ** 3;
    // Loose bits roll down into the pockets, or rest along the edge.
    const low = rng() < 0.75;
    const p = track.point(low ? inPocket(s) : s, low ? inPocket(e) : side * span(1.62, 1.72));
    crumbs[i % 4]!.push(at(p.x, p.y + (low ? -0.2 : 0.0) + size * 0.55, p.z, spin(), size));
  }
  for (let i = 0; i < 2600 * metres; i++) {
    const s = span(0.5, track.length - 0.5);
    const e = span(-1.8, 1.8);
    if (noise2(s * 0.55, e * 0.8, 31) < 0.05 || !track.solidAt(s) || track.at(s).surface !== 'waffle') continue;
    const onRidge = rng() < 0.4;
    const p = track.point(onRidge ? Math.round(s / 0.5) * 0.5 + span(-0.04, 0.04) : inPocket(s), onRidge ? e : inPocket(e));
    const size = span(0.007, 0.0135);
    grains.push(at(p.x, p.y + (onRidge ? 0.008 : -0.2) + size, p.z, spin(), size));
  }
  crumbs.forEach((m, i) => field.add(`crumb${i}`, m, { cast: true, material: mats.crumbs, far: null, within: 20 }));
  const loose = (name: string, g: THREE.BufferGeometry, material: THREE.Material, list: THREE.Matrix4[], within: number, layer?: number): void => {
    field.give(name, [{ geometry: complete(g), material: name }]);
    field.add(name, list, { material, far: null, within, ...(layer ? { layer } : {}) });
  };
  loose('grain', new THREE.BoxGeometry(1.6, 1.6, 1.6), mats.sugar, grains, 14);
  // Dew beads on the ridge tiles, wherever the road runs close enough to see them.
  const dew: THREE.Matrix4[] = [];
  for (const house of place.houses) for (let x = house.from; x < house.to; x += 0.062) {
    const q = track.samples.find((t) => t.x >= x);
    if (!q || Math.abs(q.z) > 8 || (place.bakery && x < 28)) continue;
    const a = span(-1.0, 1.0);
    const size = 0.02 + 0.055 * rng() ** 2;
    dew.push(at(x, house.ridge - 0.08 + (Math.cos(a) - 1) * 3.05 * 1.25 + 3.05 * 0.16 + 0.015, Math.sin(a) * 3.05 * 1.12, [a, 0, 0], [size, size * 0.6, size]));
  }
  if (damp) loose('drop', new THREE.SphereGeometry(1, 8, 5), mats.dew, dew, 14, NO_AO_LAYER);

  for (const { name, s, e, y = 0, turn = [0, 0, 0], scale = 1 } of place.lost) {
    const q = track.at(s);
    const p = track.point(s, e);
    field.add(name, [at(p.x, p.y + y, p.z, [turn[0], turn[1] - q.heading, turn[2] + Math.atan(q.grade)], scale)], { cast: true, far: null, within: 28 });
  }
  // The feather has come to rest on the ridge tiles, on the shady side.
  field.add('feather', [at(...place.feather, [0.62, -0.32, -0.03], 1.1)], { cast: true });

  // A paper flag either side of every gap, on both edges, so you see the hop coming from far off.
  const flags = track.gaps.flatMap((g) => [g.from - 0.3, g.to + 0.3].flatMap((s) => [-1, 1].map((side) => {
    const q = track.at(s);
    const p = track.point(s, side * (q.width / 2 - 0.1));
    return at(p.x, p.y, p.z, [span(-0.05, 0.05), -q.heading + side * 0.25 + span(-0.1, 0.1), span(-0.05, 0.05)], 1.05);
  })));
  field.add('flag', flags, { cast: true });
  if (track.marks.finish && (place.bakery || place.bunting)) {
    const q = track.at(track.finish);
    field.add('bunting', [at(q.x, q.y, q.z, [0, -q.heading, 0])], { cast: true });
  }
}

/** The sea of fog: soft sheets sliding over one another, each lit from the sun's side. */
function makeFogSea(assets: Assets): THREE.Mesh[] {
  const { positionWorld, positionLocal, cameraPosition, texture, vec2, vec3, float, mix, smoothstep, normalize, time, dot, max, pow } = T;
  const maps = assets.textures;
  // Squares of 40 units near the road, growing further out, where the swell is lost in haze anyway.
  const line = [-4000, -2400, -1600, -1120, -800, -600, -480];
  for (let x = -400; x < 720; x += 40) line.push(x);
  line.push(720, 840, 1040, 1360, 1840, 2560, 3600);
  const plane = new THREE.PlaneGeometry(1, 1, line.length - 1, line.length - 1).rotateX(-Math.PI / 2);
  const spot = plane.getAttribute('position');
  for (let i = 0; i < spot.count; i++) spot.setXYZ(i, line[i % line.length]!, 0, line[Math.floor(i / line.length)]! - 160);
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
