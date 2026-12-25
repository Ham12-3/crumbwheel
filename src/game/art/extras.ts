/** Surfaces for level 1's own things: the bakery, clay roofs, paper, sugar and lost odds and ends. */
import * as THREE from 'three/webgpu';
import type { Textures } from './assets.ts';
import { snowed } from './festive.ts';
import { relief } from './materials.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const {
  vec2, vec3, float, mix, smoothstep, texture, positionWorld, positionLocal, positionGeometry, positionViewDirection, normalView, normalGeometry, attribute, uv, max, abs, clamp, hash, floor, fract, pow, sin, time, dot, varying, normalize, step,
} = T;

/** The bulb hanging in the bakery, in the bakery's own space. Must match art/blender/sill.py. */
const BULB = vec3(14, 25, 14.9);

export function makeExtras(maps: Textures, festive = false): Record<string, THREE.Material> {
  const tint = attribute('color', 'vec3');
  const seed = attribute('seed', 'float');
  const own = varying(hash(seed.add(5.3)));
  const own2 = varying(hash(seed.add(47.9)));
  const own3 = varying(hash(seed.add(211.7)));
  const map = (name: keyof Textures, st: Node): Node => texture(maps[name], st);
  const std = (set: { color: Node; roughness: Node | number; normal?: Node; metal?: number | Node; ao?: Node; emissive?: Node; snow?: number }): THREE.MeshStandardNodeMaterial => {
    const m = new THREE.MeshStandardNodeMaterial();
    const snow = festive && set.snow ? snowed(maps, set.snow) : null;
    m.colorNode = snow ? mix(set.color, snow.color, snow.cover) : set.color;
    m.roughnessNode = snow ? mix(float(set.roughness), 0.9, snow.cover) : float(set.roughness);
    if (set.normal) m.normalNode = snow ? normalize(mix(set.normal, normalView, snow.cover.mul(0.8))) : set.normal;
    if (set.metal !== undefined) m.metalnessNode = float(set.metal);
    if (set.ao) m.aoNode = set.ao;
    if (set.emissive) m.emissiveNode = set.emissive;
    return m;
  };
  /** Thin things that glow when the sun is behind them. */
  const thin = (color: Node, through: Node, roughness: number): THREE.MeshSSSNodeMaterial => {
    const m = new THREE.MeshSSSNodeMaterial();
    m.colorNode = color;
    m.roughnessNode = float(roughness);
    m.thicknessColorNode = through;
    m.thicknessDistortionNode = float(0.2);
    m.thicknessAmbientNode = float(0);
    m.thicknessAttenuationNode = float(0.7);
    m.thicknessPowerNode = float(2);
    m.thicknessScaleNode = float(1);
    return m;
  };

  // --- Brickwork laid brick by brick: each one has its own firing and its own soot.
  const bst = uv().add(vec2(own.mul(5.1), own2.mul(3.7)));
  const stone = map('stone_m', bst);
  const damp = map('fog', positionWorld.xy.add(positionWorld.zy).mul(vec2(0.018, 0.009))).r;
  const fired = mix(vec3(0.36, 0.2, 0.09), mix(vec3(0.42, 0.12, 0.05), vec3(0.24, 0.075, 0.045), own3), smoothstep(0.3, 0.45, own));
  const grime = clamp(damp.sub(0.42).mul(1.3).add(own2.mul(own2).mul(0.55)), 0, 0.85);
  const brickOne = std({
    color: mix(fired.mul(own2.mul(0.45).add(0.65)).mul(mix(0.65, 1.25, stone.r)), vec3(0.04, 0.035, 0.034), grime),
    roughness: float(0.86).add(stone.r.mul(0.1)), normal: relief(map('stone_n', bst), bst, float(0.75)), ao: mix(0.65, 1, stone.g), snow: -0.12,
  });

  // --- Clay tiles: weathered orange, sooty, with lichen on the older ones.
  const tst = uv().add(vec2(own.mul(7.3), own2.mul(3.1)));
  const ts = map('stone_m', tst);
  const lichen = smoothstep(0.62, 0.74, map('crumb_m', tst.mul(1.1)).b.mul(0.6).add(own3.mul(0.35)));
  const under = mix(1, 0.1, smoothstep(3.35, 2.8, positionGeometry.x).mul(smoothstep(0.24, 0.12, abs(positionGeometry.z))));
  const tile = std({
    color: mix(
      mix(vec3(0.3, 0.092, 0.036), vec3(0.17, 0.062, 0.036), own).mul(own2.mul(0.7).add(0.6)).mul(mix(0.6, 1.25, ts.r)).mul(mix(0.35, 1, smoothstep(0, 0.4, tint.y))).mul(mix(0.55, 1.1, map('fog', positionWorld.xz.mul(0.021)).r)),
      vec3(0.3, 0.29, 0.2), lichen.mul(0.45)).mul(under),
    roughness: float(0.84), normal: relief(map('stone_n', tst.mul(1.4)), tst, float(0.8)), ao: mix(0.6, 1, ts.g), snow: 0.24,
  });
  const lst = uv();
  const lead = std({ color: mix(vec3(0.11, 0.12, 0.135), vec3(0.22, 0.225, 0.23), map('stone_m', lst.mul(0.6)).r), roughness: 0.55, metal: 0.4, normal: relief(map('stone_n', lst.mul(0.5)), lst, float(0.35)), snow: 0.35 });

  // --- Old gloss paint, dark bakery green, chipped to the undercoat at the corners.
  const pst = positionGeometry.xy.add(positionGeometry.zy).mul(0.11);
  // Worn in patches, not everywhere.
  const chipped = smoothstep(0.78, 0.84, map('crumb_m', pst.mul(1.1)).r).mul(smoothstep(0.6, 0.72, map('fog', pst.mul(0.9)).g));
  const paint = std({
    color: mix(vec3(0.018, 0.062, 0.046).mul(mix(0.8, 1.25, map('fog', pst).r)), vec3(0.36, 0.33, 0.27), chipped.mul(0.8)),
    roughness: mix(0.3, 0.8, chipped), normal: relief(map('wood_n', pst.yx.mul(vec2(1.4, 0.4))), pst, float(0.25)),
  });

  // --- Inside the bakery. The bulb is baked into the shading, so the room costs no extra light.
  const toBulb = BULB.sub(positionGeometry);
  const far = toBulb.length();
  const lamp = clamp(dot(normalize(toBulb), normalGeometry).mul(0.75).add(0.25), 0, 1).mul(float(4.6).div(far.mul(far).mul(0.0075).add(1)));
  const warm = vec3(1.0, 0.66, 0.38);
  const lampLit = (color: Node, roughness: number, normal?: Node): THREE.MeshStandardNodeMaterial =>
    std({ color, roughness, ...(normal ? { normal } : {}), ao: float(0.35), emissive: color.mul(warm).mul(lamp) });
  const tiles = positionGeometry.xy.add(positionGeometry.zz.mul(vec2(1, 0))).div(3);
  const grout = smoothstep(0, 0.05, min2(fract(tiles))).mul(0.4).add(0.6);
  const plaster = lampLit(vec3(0.62, 0.57, 0.47).mul(grout).mul(mix(0.85, 1.05, hash(floor(tiles.x).add(floor(tiles.y).mul(71)).abs()))), 0.35);
  const wst = positionGeometry.xy.add(positionGeometry.zz.mul(vec2(0, 1))).mul(vec2(0.09, 0.5));
  const bakewood = lampLit(mix(vec3(0.46, 0.27, 0.12), vec3(0.25, 0.12, 0.045), map('wood_m', wst).r), 0.6, relief(map('wood_n', wst), wst, float(0.6)));
  const cst = positionGeometry.xz.add(positionGeometry.yy.mul(vec2(0.6, 0.4))).mul(0.33);
  const crust = map('crust_m', cst);
  // Baked dark on top, pale where it was slashed, with flour caught in patches.
  const flour = smoothstep(0.5, 0.78, map('fog', cst.mul(0.8)).r.add(crust.r.sub(0.5).mul(0.7))).mul(smoothstep(0.1, 0.8, normalGeometry.y)).mul(0.75);
  const loaf = lampLit(
    mix(mix(mix(vec3(0.66, 0.36, 0.14), vec3(0.24, 0.075, 0.022), clamp(tint.x.add(crust.b.sub(0.5).mul(0.6)), 0, 1)), vec3(0.88, 0.7, 0.45), smoothstep(0.25, 0.6, tint.y.add(crust.r.sub(0.5).mul(0.4)))), vec3(0.82, 0.76, 0.66), flour).mul(mix(0.55, 1.15, crust.g)),
    0.55, relief(map('crust_n', cst), cst, float(1.7)));
  const bulb = new THREE.MeshBasicNodeMaterial();
  bulb.colorNode = vec3(9, 5, 2.2);
  const shopglass = new THREE.MeshPhysicalNodeMaterial({ color: 0x0a0c0c, roughness: 0.05, transparent: true, depthWrite: false, side: THREE.DoubleSide });
  const facing = clamp(dot(normalView, positionViewDirection).abs(), 0, 1);
  // Clean in the middle, breathed on by the ovens low down and in the corners.
  const mist = smoothstep(0.35, 0.8, map('fog', positionGeometry.xy.mul(0.045)).r.add(smoothstep(4, -0.5, positionGeometry.y).mul(0.32)));
  shopglass.opacityNode = clamp(mix(0.34, 0.08, smoothstep(0, 0.5, facing)).add(mist.mul(0.22)), 0, 0.8);
  shopglass.emissiveNode = vec3(0.32, 0.17, 0.075).mul(mist).mul(0.5);

  // Other people's windows: curtains, a lamp somewhere behind.
  const g = positionGeometry;
  const glow = map('fog', vec2(g.x.add(g.y).mul(0.05), g.z.mul(0.06)).add(own.mul(3))).r;
  const glowpane = std({ color: vec3(0.02, 0.02, 0.025), roughness: 0.08, emissive: vec3(1.0, 0.47, 0.15).mul(smoothstep(0.25, 0.8, glow).mul(0.8).add(0.16)) });

  // --- Paper, cloth, leaves.
  const fibre = map('wood_m', uv().mul(3).add(positionGeometry.xy)).r;
  const flutter = sin(time.mul(5.2).add(positionGeometry.x.mul(4)).add(own.mul(20)));
  const paper = thin(tint.mul(mix(0.85, 1.06, fibre)), tint.mul(0.55), 0.85);
  paper.positionNode = positionLocal.add(vec3(0, 0, flutter.mul(0.035)).mul(smoothstep(0, -0.9, positionGeometry.x)));
  const p = positionGeometry;
  const stripes = max(step(5.3, abs(p.x)).mul(step(abs(p.x), 6.2)), step(1.4, p.y.add(18)).mul(step(p.y.add(18), 2.3)));
  const weave = mix(0.86, 1.05, map('wood_m', p.xy.mul(vec2(0.4, 1.1))).r);
  const dye = mix(vec3(0.05, 0.12, 0.28), vec3(0.36, 0.05, 0.04), step(0.5, own));
  const linen = mix(vec3(0.42, 0.39, 0.33), dye, stripes).mul(weave);
  const cloth = thin(linen, linen.mul(0.22), 0.92);
  const lazy = time.mul(1.1).add(own.mul(9));
  cloth.positionNode = positionLocal.add(vec3(0, 0, sin(lazy.add(p.y.mul(0.22)).add(p.x.mul(0.12))).add(sin(lazy.mul(1.9).add(p.x.mul(0.35))).mul(0.4)).mul(p.y.mul(-0.055))));
  const leafVein = tint.x;
  const leafTone = mix(vec3(0.36, 0.17, 0.045), vec3(0.2, 0.075, 0.022), smoothstep(0.3, 0.8, map('fog', p.xz.mul(0.4)).r));
  const leaf = thin(mix(leafTone, vec3(0.5, 0.33, 0.14), smoothstep(0.93, 1, leafVein)).mul(mix(1, 0.6, smoothstep(0.85, 1, tint.y))), leafTone.mul(0.9), 0.7);

  // --- Sugar crystal: cloudy, with bright cut faces. It takes light in, but never glows by itself.
  const frost = map('stone_m', p.xy.add(p.zx).mul(2.2)).r;
  // Looking straight into a face you see the dim inside; the rims and corners scatter white.
  const rim = pow(float(1).sub(facing), 1.6);
  const crystal = thin(mix(vec3(0.5, 0.475, 0.45), vec3(0.95, 0.93, 0.9), clamp(rim.mul(0.9).add(frost.sub(0.45).mul(1.5)), 0, 1)), vec3(0.95, 0.8, 0.62), 0.2);
  crystal.roughnessNode = mix(0.05, 0.34, smoothstep(0.4, 0.75, frost));
  crystal.normalNode = relief(map('stone_n', p.xy.add(p.zx).mul(1.3)), p.xy.add(p.zx), float(0.35));

  const pearl = std({ color: tint.mul(mix(0.85, 1.05, map('fog', p.xz.mul(1.3)).r)).mul(mix(vec3(1), vec3(0.9, 0.98, 1.05), facing)), roughness: 0.22 });
  const brass = std({ color: mix(vec3(0.62, 0.44, 0.2), vec3(0.2, 0.14, 0.08), map('stone_m', p.xy.add(p.z).mul(1.6)).b.mul(0.7)), roughness: mix(0.28, 0.5, map('stone_m', p.xy.mul(2)).r), metal: 1 });
  const china = std({ color: mix(vec3(0.84, 0.83, 0.79), vec3(0.72, 0.46, 0.16), smoothstep(0.5, 0.6, tint.z)), roughness: mix(0.1, 0.22, tint.z), metal: smoothstep(0.5, 0.6, tint.z) });
  const bird = std({ color: vec3(0.05, 0.052, 0.06), roughness: 0.8 });
  bird.side = THREE.DoubleSide;
  const wing = abs(p.z);
  bird.positionNode = positionLocal.add(vec3(0, sin(time.mul(own2.mul(2).add(8)).add(own.mul(30))).mul(wing).mul(wing).mul(0.16).add(sin(time.mul(0.7).add(own3.mul(20)))), 0));

  // --- The window's stone surround: worn limestone, warm even in shade, with soot run down from the rain.
  const sst = positionGeometry.xz.add(positionGeometry.yy.mul(vec2(0.7, 0.3))).mul(0.11);
  const lime = map('stone_m', sst);
  const soot = smoothstep(0.45, 0.8, map('fog', sst.mul(0.6)).g.add(lime.b.sub(0.5).mul(0.5)));
  const sillstone = std({
    color: mix(vec3(0.5, 0.385, 0.255), vec3(0.17, 0.135, 0.1), soot.mul(0.75)).mul(mix(0.65, 1.2, lime.r)),
    roughness: 0.93, normal: relief(map('stone_n', sst), sst, float(1.1)), ao: mix(0.6, 1, lime.g), snow: 0.4,
  });

  return { sillstone, brickOne, tile, lead, paint, plaster, bakewood, loaf, bulb, shopglass, glowpane, paper, cloth, leaf, crystal, pearl, brass, china, bird };
}

const min2 = (v: Node): Node => T.min(T.min(v.x, v.x.oneMinus()), T.min(v.y, v.y.oneMinus()));

/** Smoke from morning fires: soft puffs that rise, drift with the wind and thin out. */
/** `wind` is a uniform from -1 to 1: gusts lay the plume over sideways, towards the left or the right of the street. */
export function makeSmoke(maps: Textures, from: THREE.Vector3[], wind?: Node): THREE.Mesh {
  const { instanceIndex, cameraViewMatrix, cameraProjectionMatrix, vec4, cos } = T;
  const each = wind ? 34 : 16;
  const quad = new THREE.PlaneGeometry(1, 1);
  const g = new THREE.InstancedBufferGeometry();
  g.index = quad.index;
  for (const name of ['position', 'uv', 'normal']) g.setAttribute(name, quad.getAttribute(name));
  g.instanceCount = from.length * each;
  const start = new Float32Array(g.instanceCount * 4);
  for (let i = 0; i < g.instanceCount; i++) start.set([...from[Math.floor(i / each)]!.toArray(), (i % each) / each], i * 4);
  g.setAttribute('start', new THREE.InstancedBufferAttribute(start, 4));
  const at = attribute('start', 'vec4');
  const id = instanceIndex.toFloat();
  const age = fract(at.w.add(time.mul(wind ? 0.062 : 0.045)));
  const wander = hash(id.add(9)).sub(0.5);
  const still = at.xyz.add(vec3(age.mul(9).add(age.mul(age).mul(26)), age.mul(22).add(age.sqrt().mul(4)), wander.mul(age).mul(7).add(age.mul(8))));
  const centre = wind ? still.add(vec3(0, wind.abs().mul(age.mul(-15).sub(age.sqrt().mul(2.5))), wind.mul(age.sqrt().mul(13).add(age.mul(34))))) : still;
  const size = age.mul(11).add(1.6);
  const turn = hash(id).mul(6.3).add(age.mul(wander).mul(3));
  const corner = positionGeometry.xy;
  const spun = vec2(corner.x.mul(cos(turn)).sub(corner.y.mul(sin(turn))), corner.x.mul(sin(turn)).add(corner.y.mul(cos(turn))));
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, depthWrite: false, fog: false });
  m.vertexNode = cameraProjectionMatrix.mul(cameraViewMatrix.mul(vec4(centre, 1)).add(vec4(spun.mul(size), 0, 0)));
  const life = varying(smoothstep(0, 0.06, age).mul(smoothstep(1, 0.35, age)));
  const st = uv();
  const puff = map2(maps, st.mul(0.45).add(varying(vec2(hash(id.add(3)), hash(id.add(7)))))).mul(smoothstep(0.5, 0.1, st.sub(0.5).length()));
  m.colorNode = mix(vec3(0.42, 0.42, 0.47), vec3(0.95, 0.72, 0.55), smoothstep(0.2, 0.9, st.y.oneMinus().mul(0.4).add(puff)));
  m.opacityNode = smoothstep(0.12, wind ? 0.45 : 0.6, puff).mul(life).mul(wind ? 0.78 : 0.5);
  const mesh = new THREE.Mesh(g, m);
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  return mesh;
}
const map2 = (maps: Textures, st: Node): Node => T.texture(maps.fog, st).r;
