/** Every surface in the game. Roughness and colours are real-world values, in linear light. */
import * as THREE from 'three/webgpu';
import type { Textures } from './assets.ts';
import { makeExtras } from './extras.ts';
import { festiveMaterials, snowed } from './festive.ts';
import { bitten, makeGullShade, perilMaterials, underGull } from './perils.ts';
import type { Bites, GullShade, WingBend } from './perils.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const {
  Fn, vec2, vec3, float, mix, smoothstep, texture, positionWorld, cameraViewMatrix, vec4, positionView, positionViewDirection, positionGeometry, normalView, normalWorld, normalGeometry, attribute, uv, dFdx, dFdy, cross, dot, max, min, inverseSqrt, normalize,
  sqrt, clamp, hash, abs, atan, fract, floor, pow, uniform, interleavedGradientNoise, screenCoordinate, varying, sin, time,
} = T;

/** Tilts the surface by a normal map laid along `st`. Works for any st, not only the model's own. */
export const relief = Fn(([sample, st, strength]: [Node, Node, Node]) => {
  const xy = sample.xy.mul(2).sub(1).mul(vec2(1, -1)).mul(strength);
  const z = sqrt(max(float(1).sub(dot(xy, xy)), 0.05));
  const a = dFdx(positionView).toVar();
  const b = dFdy(positionView).toVar();
  const sa = dFdx(st).toVar();
  const sb = dFdy(st).toVar();
  const bp = cross(b, normalView);
  const ap = cross(normalView, a);
  const t = bp.mul(sa.x).add(ap.mul(sb.x)).toVar();
  const u = bp.mul(sa.y).add(ap.mul(sb.y)).toVar();
  const k = inverseSqrt(max(max(dot(t, t), dot(u, u)), 1e-20));
  return normalize(t.mul(xy.x.mul(k)).add(u.mul(xy.y.mul(k))).add(normalView.mul(z)));
});

export interface Materials {
  waffle: THREE.MeshSSSNodeMaterial;
  cocoa: THREE.Material; cream: THREE.Material;
  named: Record<string, THREE.Material>;
  crumbs: THREE.Material; sugar: THREE.Material; dew: THREE.Material;
  /** Only on levels with things that move and break. */
  bites?: Bites; bend?: WingBend; shade?: GullShade;
  /** What the ridden biscuit wears, if it can be bitten. */
  ridden?: { cocoa: THREE.Material; cream: THREE.Material };
}

/** A lantern gets its own set, so it can glow and fade by itself. */
export interface LanternLook { materials: Record<string, THREE.Material>; lit: Node; fade: Node }

/** `festive` lays snow on the roofs and adds what the Christmas decorations are made of. */
export function makeMaterials(maps: Textures, festive = false, perils = false): Materials {
  const tint = attribute('color', 'vec3');
  /** `snow` is how easily snow settles on it, if there is any. */
  const std = (set: { color: Node; roughness: Node; normal?: Node; metal?: Node; ao?: Node; snow?: number }): THREE.MeshStandardNodeMaterial => {
    const m = new THREE.MeshStandardNodeMaterial();
    if (festive && set.snow) {
      const { cover, color } = snowed(maps, set.snow);
      m.colorNode = mix(set.color, color, cover);
      m.roughnessNode = mix(set.roughness, 0.9, cover);
      if (set.normal) m.normalNode = normalize(mix(set.normal, normalView, cover.mul(0.8)));
      if (set.ao) m.aoNode = mix(set.ao, 1, cover);
      return m;
    }
    m.colorNode = set.color;
    m.roughnessNode = set.roughness;
    if (set.normal) m.normalNode = set.normal;
    if (set.metal) m.metalnessNode = set.metal;
    if (set.ao) m.aoNode = set.ao;
    return m;
  };
  const map = (name: keyof Textures, st: Node): Node => texture(maps[name], st);
  const up = normalWorld.y;

  // --- Waffle. colour.x = height (0 pocket floor, 1 ridge top), y = pale outer edge, z = how long it was baked.
  const wst = uv();
  const crust = map('crust_m', wst.mul(0.62));
  const crustFine = map('crust_m', wst.mul(2.3).add(0.37));
  const height = tint.x;
  const patch = map('crust_m', wst.mul(0.071)).b.sub(0.5);
  const bake = clamp(tint.z.add(patch.mul(0.9)).add(crust.b.sub(0.5).mul(0.4)), 0, 1);
  const golden = mix(vec3(0.88, 0.43, 0.115), vec3(0.72, 0.265, 0.052), bake);
  const toasted = mix(vec3(0.47, 0.17, 0.034), vec3(0.23, 0.074, 0.016), bake);
  // Ridges touch the iron, so they brown; so do the corners at the bottom of each pocket.
  const browned = clamp(smoothstep(0.55, 1, height).mul(0.5).add(crust.b.sub(0.5).mul(1.5)).add(smoothstep(0.35, 0.8, crust.r).mul(0.2)).add(smoothstep(0.3, 0, height).mul(0.3)), 0, 1);
  const pale = vec3(0.8, 0.475, 0.155);
  // The cut side: browner towards the two irons, with a paler seam where they met.
  const across = wst.y.abs().sub(1.9);
  const sides = clamp(abs(across.sub(0.25)).sub(0.05).mul(5).add(crust.b.sub(0.5).mul(1.1)), 0, 0.9).mul(smoothstep(0.02, 0.1, across));
  const waffleColor = mix(mix(golden, toasted, browned), mix(pale, toasted, sides), tint.y.mul(0.8)).mul(mix(0.84, 1.08, crust.g)).mul(mix(0.92, 1.05, crustFine.g));
  // Icing sugar settles on whatever faces up.
  const flecks = max(smoothstep(0.7, 0.84, map('crumb_m', wst.mul(3.1)).r).mul(0.9), smoothstep(0.74, 0.9, map('crumb_m', wst.mul(1.3).add(0.3)).r));
  const icing = flecks.mul(smoothstep(0.38, 0.66, map('fog', wst.mul(0.06)).r)).mul(smoothstep(0.6, 0.95, up));
  // Snow stays on the outer rim only. The road itself has to stay easy to read, and so do the sugar crystals.
  const dust = festive ? max(icing, snowed(maps, 0.42).cover.mul(smoothstep(0.25, 0.7, tint.y))) : icing;
  const butter = smoothstep(0.52, 0.74, map('fog', wst.mul(0.09).add(0.21)).g).mul(smoothstep(0.3, 0.9, height));
  const waffle = new THREE.MeshSSSNodeMaterial();
  const shade = perils ? makeGullShade() : undefined;
  const top = mix(waffleColor, vec3(0.9, 0.87, 0.82), dust.mul(0.8));
  waffle.colorNode = shade ? top.mul(underGull(shade, positionWorld.xz)) : top;
  waffle.roughnessNode = clamp(mix(float(0.52), float(0.24), butter).add(dust.mul(0.3)).add(crustFine.r.mul(0.12)), 0.2, 1);
  waffle.normalNode = relief(map('crust_n', wst.mul(0.62)).xyz.mul(0.6).add(map('crust_n', wst.mul(2.3).add(0.37)).xyz.mul(0.4)), wst, float(0.62));
  waffle.aoNode = mix(0.42, 1, smoothstep(0, 0.85, height)).mul(mix(0.7, 1, crust.g));
  waffle.thicknessColorNode = vec3(0.85, 0.34, 0.07).mul(tint.y.mul(0.85).add(smoothstep(0.7, 1, height).mul(0.12)));
  waffle.thicknessDistortionNode = float(0.35);
  waffle.thicknessAmbientNode = float(0);
  waffle.thicknessAttenuationNode = float(0.5);
  waffle.thicknessPowerNode = float(3);
  waffle.thicknessScaleNode = float(0.75);

  // --- Biscuit. colour.x = 1 on the flat stamped face, y = crevice shade.
  const rimUv = vec2(atan(positionGeometry.y, positionGeometry.x).mul(0.5), positionGeometry.z);
  const grainUv = mix(rimUv.mul(1.7), uv().mul(1.5), tint.x);
  const stamp = map('biscuit_m', uv());
  const grain = map('crumb_m', grainUv);
  const cocoaBase = mix(vec3(0.07, 0.031, 0.0175), vec3(0.155, 0.073, 0.039), grain.b.mul(0.6).add(grain.r.mul(0.4)));
  // High spots are dusty and worn, low spots dark, so the stamp reads at a glance.
  const worn = mix(grain.r.mul(0.35), stamp.r, tint.x);
  const cocoa = std({
    color: mix(cocoaBase, vec3(0.38, 0.215, 0.13), worn.mul(0.66)).mul(mix(0.5, 1.1, grain.g)).mul(mix(1, smoothstep(0.1, 0.75, stamp.g).mul(0.7).add(0.4), tint.x)),
    roughness: float(0.88).add(grain.r.mul(0.1)),
    normal: relief(mix(map('crumb_n', grainUv), map('biscuit_n', uv()), tint.x), mix(rimUv, uv(), tint.x), mix(0.7, 2.1, tint.x)),
    ao: tint.y.mul(mix(1, stamp.g.mul(0.6).add(0.5), tint.x)),
  });
  const cst = vec2(atan(positionGeometry.y, positionGeometry.x).mul(0.5), positionGeometry.z).mul(1.3);
  const cream = std({
    color: mix(vec3(0.58, 0.45, 0.28), vec3(0.74, 0.62, 0.43), map('stone_m', cst).b).mul(mix(1, 0.35, smoothstep(0.72, 0.9, map('crumb_m', cst.mul(1.7)).r).mul(0.55))),
    roughness: float(0.5),
    normal: relief(map('stone_n', cst), cst, float(0.5)),
  });

  // --- Roofs and walls.
  const seed = attribute('seed', 'float');
  const own = varying(hash(seed.add(3.7)));
  const own2 = varying(hash(seed.add(91.3)));
  const sst = uv().add(vec2(own.mul(7.3), own2.mul(3.1)));
  const sm = map('slate_m', sst);
  const soot = map('fog', positionWorld.xz.mul(0.021)).r;
  const mossAt = map('fog', positionWorld.xz.mul(0.05).add(positionWorld.y.mul(0.03))).g;
  const mossy = smoothstep(0.7, 0.86, mossAt.mul(0.72).add(sm.g.oneMinus().mul(0.16)));
  // On slates only a thin stain, along the lower lip where drips hang.
  const ragged = map('crumb_m', positionWorld.xz.mul(0.55)).b;
  const stain = smoothstep(0.5, 0.68, mossAt.mul(0.5).add(ragged.mul(0.62))).mul(smoothstep(9.0, 9.9, positionGeometry.x.add(ragged.sub(0.5).mul(1.3)))).mul(smoothstep(0.55, 0.8, normalGeometry.y))
    // Only some slates, and only part of each lip, or it would draw a line along the whole course.
    .mul(smoothstep(0.45, 0.6, own)).mul(smoothstep(0.5, 0.62, map('fog', vec2(positionGeometry.z.mul(0.09).add(own2.mul(5)), own.mul(9))).r));
  // The gap between two slates shows the one beneath, in deep shade. The top course has nothing above it.
  const joint = mix(1, 0.06, smoothstep(0.34, 0.16, abs(positionGeometry.z)).mul(smoothstep(5.85, 5.3, positionGeometry.x)).mul(smoothstep(-7.3, -8.1, positionWorld.y)));
  const slateBase = mix(mix(vec3(0.029, 0.037, 0.051), vec3(0.049, 0.054, 0.07), own), vec3(0.073, 0.087, 0.108), own2.mul(own2)).mul(mix(0.7, 1.3, sm.r)).mul(mix(0.3, 1, smoothstep(0, 0.35, tint.y))).mul(own2.mul(0.9).add(0.55)).mul(joint).mul(mix(0.75, 1.1, soot));
  const lichen = smoothstep(0.71, 0.8, map('crumb_m', sst.mul(0.8)).b.mul(0.6).add(own2.mul(0.35)));
  const slate = std({
    color: mix(mix(slateBase, vec3(0.3, 0.3, 0.24), lichen.mul(0.4)), mix(vec3(0.15, 0.16, 0.022), vec3(0.34, 0.27, 0.035), sm.b).mul(0.75), stain.mul(0.75)),
    // Overnight damp: smooth faces glint, moss does not.
    roughness: mix(mix(0.62, 0.9, sm.r.mul(0.5).add(soot.mul(0.5))), 0.96, stain),
    normal: relief(map('slate_n', sst), sst, mix(0.5, 1, stain)),
    ao: mix(0.55, 1, tint.y).mul(mix(0.7, 1, sm.g)), snow: 0.24,
  });

  const bst = uv();
  const stone = map('stone_m', bst);
  const topSoot = smoothstep(-10, 2, positionGeometry.y.sub(26));
  const stockBrick = mix(vec3(0.36, 0.2, 0.09), vec3(0.4, 0.105, 0.042), smoothstep(0.25, 0.6, tint.y));
  const damp = map('fog', positionWorld.xy.add(positionWorld.zy).mul(vec2(0.018, 0.009))).r;
  const grime = clamp(float(0.32).add(topSoot.mul(0.32)).add(damp.sub(0.5).mul(0.9)).add(tint.z.sub(0.6).mul(0.5)), 0, 0.92);
  const brick = std({
    color: mix(stockBrick.mul(tint.x.mul(0.8).add(0.45)).mul(mix(0.65, 1.25, stone.r)), vec3(0.032, 0.029, 0.03), grime),
    roughness: float(0.86).add(stone.r.mul(0.1)),
    normal: relief(map('stone_n', bst), bst, float(1.2)),
    ao: mix(0.65, 1, stone.g), snow: -0.12,
  });
  const mortar = std({
    color: mix(vec3(0.27, 0.24, 0.2), vec3(0.1, 0.092, 0.085), clamp(grime.mul(0.75), 0, 1)).mul(mix(0.6, 1.2, stone.r)),
    roughness: float(0.95), normal: relief(map('stone_n', bst.mul(1.6)), bst, float(1.4)), ao: stone.g.mul(0.5).add(0.45), snow: 0.45,
  });
  // Pots: fired clay with soot at the lip, pale bloom where rain has dried and a little lichen.
  const potTop = smoothstep(9, 17, positionGeometry.y.sub(28));
  const bloomed = smoothstep(0.5, 0.8, map('fog', vec2(bst.x.mul(0.5), bst.y.mul(0.21))).r);
  const pot = std({
    color: mix(mix(vec3(0.56, 0.155, 0.043), vec3(0.52, 0.28, 0.15), bloomed.mul(0.45)).mul(tint.x.mul(0.5).add(0.55)).mul(mix(0.7, 1.18, stone.r)), vec3(0.05, 0.036, 0.03), clamp(potTop.mul(0.6).add(stone.b.sub(0.5).mul(0.7)).add(tint.y.sub(0.5).mul(0.2)), 0, 0.85)),
    roughness: float(0.8), normal: relief(map('stone_n', bst.mul(2)), bst, float(0.42)), ao: mix(0.7, 1, stone.g), snow: 0.4,
  });
  const ridge = std({
    color: mix(vec3(0.125, 0.052, 0.03), vec3(0.055, 0.04, 0.036), own).mul(mix(0.55, 1.3, stone.r)).mul(mix(0.6, 1.1, soot)).mul(mossy.mul(-0.4).add(1)).add(vec3(0.1, 0.095, 0.012).mul(mossy.mul(0.8))),
    roughness: float(0.82), normal: relief(map('stone_n', bst.mul(1.7)), bst, float(0.55)), ao: mix(0.6, 1, stone.g), snow: 0.3,
  });
  const wm = map('wall_m', bst);
  const house = varying(hash(seed.add(17.1)));
  const wall = std({
    color: mix(vec3(0.17, 0.15, 0.13), mix(vec3(0.3, 0.17, 0.08), vec3(0.3, 0.09, 0.043), house).mul(wm.g.mul(0.6).add(0.55)), wm.r).mul(mix(0.5, 1.15, wm.b)),
    roughness: float(0.92), normal: relief(map('wall_n', bst), bst, float(0.9)),
  });
  const fst = bst.mul(vec2(7, 9));
  const lap = fract(fst.y);
  const shift = floor(fst.y).mod(2).mul(0.5);
  const each = hash(floor(fst.x.add(shift)).add(floor(fst.y).mul(57)).add(house.mul(91)));
  const lines = smoothstep(0, 0.12, lap).mul(smoothstep(0, 0.06, min(fract(fst.x.add(shift)), fract(fst.x.add(shift)).oneMinus())));
  const farslate = std({
    color: mix(vec3(0.08, 0.084, 0.095), vec3(0.15, 0.14, 0.15), each).mul(lines.mul(0.6).add(0.4)).mul(mix(0.6, 1.2, map('fog', positionWorld.xz.mul(0.013)).r)),
    roughness: mix(0.45, 0.8, each), normal: relief(map('slate_n', bst.mul(3)), bst, float(0.7)), snow: 0.4,
  });
  const plain = std({ color: mix(vec3(0.34, 0.33, 0.3), vec3(0.13, 0.12, 0.11), stone.b), roughness: float(0.85), normal: relief(map('stone_n', bst.mul(2)), bst, float(0.9)), snow: 0.4 });
  const white = std({ color: mix(vec3(0.62, 0.6, 0.55), vec3(0.3, 0.28, 0.25), stone.b.mul(0.8)), roughness: float(0.6) });
  const pane = std({ color: vec3(0.012, 0.015, 0.02), roughness: float(0.09) });
  const awake = hash(floor(positionGeometry.z.div(26)).add(floor(positionGeometry.y.div(40)).mul(31)).add(house.mul(977)));
  pane.emissiveNode = vec3(1.0, 0.5, 0.17).mul(smoothstep(0.9, 0.91, awake)).mul(0.7);
  const metal = std({ color: vec3(0.28, 0.27, 0.26), roughness: float(0.5), metal: float(0.85) });
  const sootMat = std({ color: vec3(0.006), roughness: float(1) });

  // --- Wood, wax and small things.
  const woodUv = positionGeometry.yx.add(vec2(0, positionGeometry.z)).mul(vec2(0.35, 1.9));
  const wd = map('wood_m', woodUv);
  const wood = std({
    color: mix(vec3(0.62, 0.38, 0.17), vec3(0.36, 0.18, 0.07), wd.r).mul(mix(0.75, 1.1, wd.g)),
    roughness: float(0.68), normal: relief(map('wood_n', woodUv), woodUv, float(0.7)),
  });
  const twineUv = uv().mul(7);
  const twine = std({
    color: mix(vec3(0.3, 0.19, 0.085), vec3(0.62, 0.44, 0.23), fract(twineUv.x.add(twineUv.y).mul(3)).mul(0.7).add(map('wood_m', twineUv).r.mul(0.3))),
    roughness: float(0.95), normal: relief(map('wood_n', twineUv), twineUv, float(1)),
  });
  const cs = map('crumb_m', uv().mul(0.7));
  const crumbs = std({
    color: mix(mix(vec3(0.7, 0.36, 0.11), vec3(0.4, 0.16, 0.04), own), vec3(0.06, 0.028, 0.016), smoothstep(0.9, 0.91, own2)).mul(mix(0.6, 1.25, cs.r)),
    roughness: float(0.88), normal: relief(map('crumb_n', uv().mul(0.7)), uv(), float(1.3)),
  });
  const sugar = new THREE.MeshPhysicalNodeMaterial({ color: 0xf6f1ea, roughness: 0.16, ior: 1.54 });
  const dew = new THREE.MeshPhysicalNodeMaterial({ color: 0x9aa7b4, roughness: 0.03, ior: 1.33, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.3 });
  const featherMat = std({ color: tint.mul(vec3(0.74, 0.75, 0.8)), roughness: float(0.7) });
  featherMat.side = THREE.DoubleSide;
  const quill = std({ color: vec3(0.68, 0.6, 0.48), roughness: float(0.45) });
  // Ticket: cream card, printed border, a wheel, and bars. Our own design.
  const tk = uv();
  const line = (a: Node, at: number, half: number): Node => smoothstep(half + 0.006, half, abs(a.sub(at)));
  const frame = max(max(line(tk.y, 0.1, 0.012), line(tk.y, 0.9, 0.012)), line(tk.x, 0.06, 0.007));
  const c = tk.sub(vec2(0.27, 0.5)).mul(vec2(1.87, 1));
  const wheel = max(line(c.length(), 0.24, 0.018), line(c.length(), 0.12, 0.05).mul(0.8));
  const text = max(
    smoothstep(0.42, 0.5, hash(floor(tk.x.mul(34)).add(floor(tk.y.mul(7)).mul(71)))).mul(line(fract(tk.y.mul(7)), 0.5, 0.22)).mul(smoothstep(0.48, 0.49, tk.x)).mul(line(tk.y, 0.62, 0.17)),
    line(tk.y, 0.28, 0.06).mul(smoothstep(0.45, 0.5, hash(floor(tk.x.mul(70)))).mul(smoothstep(0.48, 0.49, tk.x))),
  );
  const ink = max(max(frame, wheel), text).mul(mix(0.6, 1, stone.r));
  const ticket = std({
    color: mix(mix(vec3(0.75, 0.62, 0.42), vec3(0.55, 0.41, 0.24), map('fog', tk).r.mul(0.7)), vec3(0.32, 0.035, 0.03), ink.mul(0.88)),
    roughness: float(0.82), normal: relief(map('wood_n', tk.mul(1.5)), tk, float(0.25)),
  });
  // Moss: thousands of tiny upright shoots. Dark between them, golden at the tips, pale and velvety at a glancing look.
  const shoots = positionWorld.xz.add(positionWorld.y.mul(vec2(0.3, 0.2)));
  const cushion = map('crumb_m', shoots.mul(1.9));
  const fine = map('crumb_m', shoots.mul(5.3).add(0.37));
  const velvet = pow(float(1).sub(clamp(dot(normalView, positionViewDirection), 0, 1)), 2.2);
  // Light sinks into moss and spreads, so it shades far more softly than its shape alone would.
  const skyward = cameraViewMatrix.mul(vec4(0, 1, 0, 0)).xyz;
  const mossMat = std({
    color: mix(vec3(0.03, 0.034, 0.01), mix(vec3(0.2, 0.18, 0.036), vec3(0.3, 0.22, 0.045), own), smoothstep(0.25, 0.95, cushion.r.mul(0.55).add(fine.r.mul(0.6)).add(tint.x.mul(0.25)).sub(0.1))).add(vec3(0.13, 0.12, 0.04).mul(velvet)),
    roughness: float(1), normal: normalize(mix(relief(map('crumb_n', shoots.mul(3.1)), shoots, float(2.2)), skyward, 0.5)), ao: smoothstep(0, 0.4, tint.x).mul(0.4).add(0.6),
  });
  void pow; void sin; void time;

  const extra = perils ? perilMaterials(maps) : null;
  if (extra && shade) {
    const wafer = extra.named.wafer as THREE.MeshStandardNodeMaterial;
    wafer.colorNode = (wafer.colorNode as Node).mul(underGull(shade, positionWorld.xz));
  }
  const chewed = perils ? bitten(maps, { cocoa, cream }) : null;
  return {
    waffle, cocoa, cream, crumbs, sugar, dew,
    ...(extra && chewed && shade ? { bend: extra.bend, shade, bites: chewed.bites, ridden: { cocoa: chewed.cocoa, cream: chewed.cream } } : {}),
    named: { ...extra?.named, ...makeExtras(maps, festive), ...(festive ? festiveMaterials(maps) : {}), slate, brick, mortar, pot, ridge, wall, farslate, stone: plain, white, pane, metal, soot: sootMat, wood, twine, crumbs, feather: featherMat, quill, ticket, moss: mossMat, cocoa, cream },
  };
}

export function lanternLook(base: Materials): LanternLook {
  const lit = uniform(0);
  const fade = uniform(1);
  const keep = fade.greaterThan(interleavedGradientNoise(screenCoordinate.xy));
  const copy = (name: string): THREE.MeshStandardNodeMaterial => {
    const m = (base.named[name] as THREE.MeshStandardNodeMaterial).clone();
    m.maskNode = keep;
    return m;
  };
  const flicker = sin(time.mul(11)).mul(0.05).add(sin(time.mul(17.3)).mul(0.04)).add(0.95);
  const glow = positionGeometry.y;
  const wax = new THREE.MeshStandardNodeMaterial({ roughness: 0.42 });
  wax.colorNode = attribute('color', 'vec3');
  // Light soaks down into the wax near the flame.
  wax.emissiveNode = attribute('color', 'vec3').mul(vec3(1.0, 0.42, 0.12)).mul(smoothstep(1.86, 1.99, glow)).mul(lit).mul(flicker).mul(1.5);
  wax.maskNode = keep;
  const wick = new THREE.MeshStandardNodeMaterial({ color: 0x0c0a09, roughness: 1 });
  wick.maskNode = keep;
  const flame = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  flame.colorNode = mix(vec3(0.5, 0.75, 2.4), vec3(9, 4.4, 1.2), smoothstep(1.995, 2.015, glow)).mul(flicker);
  flame.opacityNode = lit.mul(fade).mul(smoothstep(2.084, 2.05, glow)).mul(0.95);
  const glass = new THREE.MeshPhysicalNodeMaterial({ color: 0xffffff, roughness: 0.05, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const facing = abs(normalView.z);
  glass.colorNode = mix(vec3(0.5, 0.62, 0.6), vec3(1.0, 0.72, 0.42), lit.mul(0.5));
  glass.opacityNode = mix(0.62, 0.07, smoothstep(0, 0.75, facing)).mul(fade);
  glass.emissiveNode = vec3(1.0, 0.45, 0.13).mul(lit).mul(flicker).mul(0.22);
  return { materials: { wood: copy('wood'), twine: copy('twine'), metal: copy('metal'), wax, wick, flame, glass }, lit, fade };
}
