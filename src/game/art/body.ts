/** The finished mouse: one skinned coat with shell fur, plus ears, eyes, whiskers, paws and tail. Riding and falling both drive this. */
import * as THREE from 'three/webgpu';
import rest from '../../../art/mouse_rest.json';
import type { Assets } from './assets.ts';
import { hatLook } from './festive.ts';
import { SUN_COLOR, sunDir } from './light.ts';
import { relief } from './materials.ts';
import type { Materials } from './materials.ts';
import { NO_AO_LAYER } from './post.ts';
import type { Quality } from './quality.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const {
  abs, vec2, vec3, float, mix, smoothstep, texture, positionGeometry, normalGeometry, positionLocal, normalLocal, normalView, positionViewDirection, cameraViewMatrix, attribute, uv, instanceIndex, varying, floor, fract,
  hash, max, dot, normalize, pow, sin, vec4, uniform, clamp,
} = T;

const v3 = (a: number[], side = 1): THREE.Vector3 => new THREE.Vector3(a[0], a[1], a[2]! * side);
/** Joint positions in the sculpted rest pose. Left is -1, right is 1. */
export const REST = {
  chest: v3(rest.chest), head: v3(rest.head), tail: v3(rest.tail),
  limb: [-1, 1].map((s) => ({
    shoulder: v3(rest.shoulder, s), elbow: v3(rest.elbow, s), wrist: v3(rest.wrist, s),
    hip: v3(rest.hip, s), knee: v3(rest.knee, s), ankle: v3(rest.ankle, s), ear: v3(rest.ear, s), eye: v3(rest.eye, s),
  })),
};
export const TAIL_POINTS = 10;
const FUR = 0.068;
/** Hairs per unit of skin. */
const HAIRS = 180;
/** How far a hair lies over, compared with its length. */
const LAY = 1.15;

export interface MouseArt {
  coat: THREE.BufferGeometry; shells: THREE.InstancedBufferGeometry; bones: string[];
  parts: Assets['mouse']['parts'];
  biscuit: THREE.Group;
  whiskers: THREE.BufferGeometry;
  mats: { undercoat: THREE.Material; fur: THREE.Material; skin: THREE.Material; ear: THREE.Material; claw: THREE.Material; eye: THREE.Material; lid: THREE.Material; nose: THREE.Material; whisker: THREE.Material; tail: THREE.Material };
  sway: Node;
  /** Only at Christmas. */
  hat?: { geometry: THREE.BufferGeometry; material: THREE.Material };
}

export function makeMouseArt(assets: Assets, look: Materials, q: Quality): MouseArt {
  const maps = assets.textures;
  const coat = assets.mouse.parts.coat![0]!.geometry;
  const shells = new THREE.InstancedBufferGeometry();
  shells.index = coat.index;
  for (const [k, a] of Object.entries(coat.attributes)) shells.setAttribute(k, a);
  shells.instanceCount = q.shells;
  const sway = uniform(new THREE.Vector3());
  const tint: Node = attribute('color', 'vec4');
  const place = positionGeometry;

  const rim = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 2.6);
  const sunView = normalize(cameraViewMatrix.mul(vec4(sunDir, 0)).xyz);
  // Sun shining through fur tips and thin skin when it is on the far side.
  const behind = max(dot(positionViewDirection.negate(), sunView).mul(0.75).add(0.35), 0).mul(smoothstep(-0.55, 0.35, dot(normalView, sunView)));
  const sunlight = vec3(SUN_COLOR.r, SUN_COLOR.g, SUN_COLOR.b);

  const undercoat = new THREE.MeshStandardNodeMaterial({ roughness: 0.95 });
  undercoat.colorNode = mix(vec3(0.42, 0.24, 0.2), tint.rgb, clamp(tint.a.mul(3), 0, 1)).mul(mix(1, 0.34, clamp(tint.a.mul(2.4), 0, 1)));

  // Shells: copies of the skin pushed outwards, each keeping only the hairs that reach that far.
  const level = varying(instanceIndex.toFloat().add(1).div(q.shells));
  const lift = instanceIndex.toFloat().add(1).div(q.shells);
  const long = tint.a.mul(FUR);
  const headward = smoothstep(0.52, 0.66, place.y);
  // Each tuft leans its own way, as real fur does once it has been slept in.
  const lean = texture(maps.fog, vec2(place.y.mul(1.9).add(place.x), place.z.mul(1.9)).add(0.31));
  const comb = mix(vec3(-0.3, -1, 0), vec3(-1, 0.05, 0), headward).add(vec3(lean.r.sub(0.5).mul(1.2), 0, lean.g.sub(0.5).mul(3.2))).add(sway);
  const loose = comb.sub(normalLocal.mul(dot(comb, normalLocal)));
  const lay = loose.div(max(loose.length(), 1));
  const fur = new THREE.MeshStandardNodeMaterial({ roughness: 0.78 });
  fur.positionNode = positionLocal.add(normalLocal.mul(long.mul(lift).mul(float(1).sub(lift.mul(0.42))))).add(lay.mul(long.mul(pow(lift, 1.35)).mul(LAY)));
  const nr = normalize(varying(normalGeometry));
  // A real coat parts into tufts. Hairs in one tuft draw together towards their tips, which opens a dark gap to the next.
  const roam = texture(maps.fog, vec2(place.z.mul(1.7).add(place.x), place.y.mul(1.7).sub(place.x)).add(0.17));
  const TUFTS = vec3(17, 8, 17);
  const wander = vec3(roam.r, roam.g, roam.r.add(roam.g).mul(0.5)).sub(0.5).mul(2.6);
  const tuftAt = place.mul(TUFTS).add(wander);
  const tuftCell = floor(tuftAt);
  const tuftId = tuftCell.x.add(tuftCell.y.mul(61)).add(tuftCell.z.mul(61 * 67)).add(50000);
  const h1 = hash(tuftId);
  const h2 = hash(tuftId.add(3571));
  const away = tuftAt.sub(tuftCell.add(vec3(h1, h2, fract(h1.mul(31.7))).mul(0.4).add(0.3))).div(TUFTS);
  const pinch = level.mul(level).mul(h2.mul(0.22).add(0.2));
  const root = place.add(away.sub(nr.mul(dot(away, nr))).mul(pinch.div(pinch.oneMinus())));
  const strayed = floor(root.mul(TUFTS).add(wander)).sub(tuftCell).abs();
  const together = strayed.x.add(strayed.y).add(strayed.z).lessThan(0.5);
  // Turned and gently bent, so the hairs never line up in rows.
  const bent = root.add(sin(root.yzx.mul(37)).mul(0.0045)).add(sin(root.zxy.mul(101).add(1.7)).mul(0.0032));
  const turn = (v: Node): Node => vec3(dot(v, vec3(0.74, 0.52, -0.43)), dot(v, vec3(-0.27, 0.81, 0.52)), dot(v, vec3(0.62, -0.27, 0.74)));
  const grid = turn(bent).mul(HAIRS);
  const cell = floor(grid);
  // The hash takes whole numbers from 0 up: below that, every hair would get the same length and tone. 4e6 keeps them all above.
  const id = cell.x.add(cell.y.mul(157)).add(cell.z.mul(113 * 157)).add(4e6);
  const r1 = hash(id);
  const r2 = hash(id.add(9173));
  const centre = vec3(r1, r2, fract(r1.mul(57.3))).sub(0.5).mul(0.78).add(0.5);
  // Measured across the skin only, so every cell the skin crosses grows one whole hair.
  const turned = turn(nr);
  const off = fract(grid).sub(centre);
  const flat = off.sub(turned.mul(dot(off, turned)));
  // Each shell shifts a hair along its lie by more than the hair is thick. Drawn as dots, that looks stippled;
  // stretched to cover one step, the same hair is an unbroken stroke.
  const lie = normalize(turn(varying(lay)));
  const step = (FUR * LAY * 1.35 * HAIRS * 0.55) / q.shells;
  // Along its lie a hair fills the whole cell; only sideways does it sit off centre.
  const down = dot(fract(grid).sub(0.5), lie);
  const apart = flat.sub(lie.mul(dot(flat, lie))).add(lie.mul(max(abs(down).sub(max(step, 0.5)), 0))).length();
  // Hairs gather in little tufts, longer in the middle.
  const tuft = texture(maps.crumb_m, vec2(place.y.add(place.x.mul(0.4)), place.z.add(place.x.mul(0.6))).mul(1.7)).b;
  const clump = texture(maps.crumb_m, vec2(place.z.add(place.x.mul(0.3)), place.y.sub(place.x.mul(0.5))).mul(0.62)).b;
  const reach = clamp(r2.mul(0.58).add(0.09).add(tuft.mul(0.42)).add(clump.sub(0.5).mul(0.4)).add(h1.sub(0.5).mul(0.4)), 0.2, 1);
  const thick = mix(0.4, 0.1, pow(level.div(reach), 1.2));
  fur.maskNode = together.and(level.lessThan(reach)).and(apart.lessThan(thick)).and(tint.a.greaterThan(0.03));
  const tip = level.div(reach);
  // Agouti hair: dark at the root, ochre band, then a few dark guard tips.
  const guard = smoothstep(0.93, 0.95, r1).mul(smoothstep(0.55, 0.95, tip)).mul(smoothstep(0.75, 0.45, tint.r));
  const hair = tint.rgb.mul(mix(0.56, 1.12, smoothstep(0.05, 0.9, tip))).mul(r1.mul(0.42).add(0.8)).mul(mix(0.86, 1.15, clump)).mul(mix(0.8, 1.18, h2));
  fur.colorNode = mix(hair, vec3(0.035, 0.025, 0.02), guard.mul(0.85));
  fur.aoNode = mix(0.66, 1, tip);
  fur.emissiveNode = tint.rgb.mul(0.7).add(0.12).mul(sunlight).mul(rim).mul(behind).mul(tip.mul(tip)).mul(2.6);

  const through = (m: THREE.MeshSSSNodeMaterial, color: Node, scale: number, power = 3.5): void => {
    m.thicknessColorNode = color;
    m.thicknessDistortionNode = float(0.45);
    m.thicknessAmbientNode = float(0.015);
    m.thicknessAttenuationNode = float(0.6);
    m.thicknessPowerNode = float(power);
    m.thicknessScaleNode = float(scale);
  };
  const crease = place.xz.add(place.y).mul(3.4);
  const wrinkle = texture(maps.crumb_m, crease);
  const skin = new THREE.MeshSSSNodeMaterial();
  skin.colorNode = tint.rgb.mul(vec3(0.68, 0.58, 0.56)).mul(mix(0.7, 1.12, wrinkle.g)).mul(mix(0.85, 1.1, wrinkle.b));
  skin.roughnessNode = float(0.5);
  skin.normalNode = relief(texture(maps.crumb_n, crease), crease, float(0.5));
  through(skin, vec3(0.8, 0.16, 0.08), 0.9);
  const ear = new THREE.MeshSSSNodeMaterial();
  ear.colorNode = tint.rgb.mul(vec3(0.5, 0.45, 0.43));
  ear.roughnessNode = float(0.58);
  ear.normalNode = relief(texture(maps.crumb_n, place.zy.mul(2.6)), place.zy.mul(2.6), float(0.3));
  through(ear, tint.rgb.mul(tint.rgb).mul(vec3(1.5, 0.85, 0.65)), 0.55, 2.8);
  const claw = new THREE.MeshStandardNodeMaterial({ color: 0xc9b39c, roughness: 0.35 });
  const eye = new THREE.MeshPhysicalNodeMaterial({ color: 0x080504, roughness: 0.12, clearcoat: 1, clearcoatRoughness: 0.015, ior: 1.38 });
  const lid = new THREE.MeshStandardNodeMaterial({ color: 0x2a1c15, roughness: 0.75 });
  const nose = new THREE.MeshPhysicalNodeMaterial({ color: 0xb06a62, roughness: 0.42, clearcoat: 0.35, clearcoatRoughness: 0.3 });
  const whisker = new THREE.MeshStandardNodeMaterial({ color: 0xe9e4da, roughness: 0.4 });
  whisker.emissiveNode = sunlight.mul(behind).mul(0.4);
  // The tail is ringed with tiny scales and has a few short hairs.
  const tail = new THREE.MeshSSSNodeMaterial();
  // Dark on top, flesh below, as in the photos.
  const topside = smoothstep(-0.5, 0.6, sin(uv().x.mul(Math.PI * 2)));
  const ring = sin(uv().y.mul(610)).mul(0.5).add(0.5);
  tail.colorNode = mix(vec3(0.27, 0.18, 0.155), vec3(0.135, 0.1, 0.088), topside).mul(mix(0.9, 1.04, ring));
  tail.roughnessNode = float(0.55);
  const scale = vec2(uv().x.mul(2), uv().y.mul(9));
  tail.normalNode = relief(texture(maps.crumb_n, scale), scale, float(0.35));
  through(tail, vec3(0.45, 0.17, 0.1), 0.22);

  const biscuit = new THREE.Group();
  for (const p of assets.props.biscuit!) {
    const m = new THREE.Mesh(p.geometry, look.ridden?.[p.material as 'cocoa' | 'cream'] ?? look.named[p.material]!);
    m.castShadow = m.receiveShadow = true;
    biscuit.add(m);
  }
  return { coat, shells, bones: assets.mouse.bones, parts: assets.mouse.parts, biscuit, whiskers: whiskerGeometry(), mats: { undercoat, fur, skin, ear, claw, eye, lid, nose, whisker, tail }, sway, ...(assets.props.mousehat ? { hat: { geometry: assets.props.mousehat[0]!.geometry, material: hatLook(maps, sway) } } : {}) };
}

function whiskerGeometry(): THREE.BufferGeometry {
  const position: number[] = [];
  const index: number[] = [];
  const steps = 9;
  let seed = 7;
  const rnd = (): number => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (const side of [-1, 1]) for (let k = 0; k < 15; k++) {
    const a = rnd();
    const root = new THREE.Vector3(0.2 + a * 0.055, 0.018 + rnd() * 0.045, side * (0.062 - a * 0.022));
    const long = 0.17 + rnd() * 0.22;
    const dir = new THREE.Vector3(0.35 - rnd() * 0.75, 0.42 - rnd() * 0.75, side).normalize();
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const p = root.clone().addScaledVector(dir, long * t);
      p.y -= 0.075 * t * t;
      p.x -= 0.09 * t * t;
      const r = 0.0015 * (1 - t * 0.82);
      const first = position.length / 3;
      for (const [u, w] of [[0, 1], [0.87, -0.5], [-0.87, -0.5]] as const) position.push(p.x + u * r, p.y + w * r, p.z);
      if (i < steps) for (let j = 0; j < 3; j++) {
        const n = (j + 1) % 3;
        index.push(first + j, first + n, first + j + 3, first + n, first + n + 3, first + j + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}

const RINGS = 34;
const ROUND = 10;

export class MouseBody {
  readonly root = new THREE.Group();
  /** Where each part is, in this body's own space. Bones map the rest pose to the present one. */
  readonly pose: Record<string, THREE.Matrix4> = {};
  readonly tail = Array.from({ length: TAIL_POINTS }, () => new THREE.Vector3());
  readonly ears: THREE.Group[] = [];
  /** 0 open, 1 shut. */
  blink = 0;
  private readonly bones: THREE.Bone[];
  private readonly face = new THREE.Group();
  private readonly lids: THREE.Mesh[] = [];
  private readonly ends: Record<string, THREE.Group> = {};
  private readonly tailMesh: THREE.Mesh;

  constructor(art: MouseArt) {
    const solid = (g: THREE.BufferGeometry, m: THREE.Material, parent: THREE.Object3D = this.root): THREE.Mesh => {
      const mesh = new THREE.Mesh(g, m);
      mesh.castShadow = mesh.receiveShadow = true;
      mesh.frustumCulled = false;
      parent.add(mesh);
      return mesh;
    };
    this.bones = art.bones.map((name) => {
      const b = new THREE.Bone();
      b.name = name;
      b.matrixAutoUpdate = false;
      this.pose[name] = new THREE.Matrix4();
      this.root.add(b);
      return b;
    });
    const skeleton = new THREE.Skeleton(this.bones, this.bones.map(() => new THREE.Matrix4()));
    for (const [g, m] of [[art.coat, art.mats.undercoat], [art.shells, art.mats.fur]] as const) {
      const mesh = new THREE.SkinnedMesh(g, m);
      mesh.bind(skeleton, new THREE.Matrix4());
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      mesh.castShadow = m === art.mats.undercoat;
      if (m === art.mats.fur) mesh.layers.set(NO_AO_LAYER);
      this.root.add(mesh);
    }
    this.face.matrixAutoUpdate = false;
    this.root.add(this.face);
    const ball = new THREE.SphereGeometry(1, 24, 16);
    const cap = new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.52);
    REST.limb.forEach((r, i) => {
      const side = i ? 1 : -1;
      const ear = new THREE.Group();
      ear.position.copy(r.ear);
      const flap = solid(art.parts.ear![0]!.geometry, art.mats.ear, ear);
      flap.rotation.y = -side * 0.5;
      this.face.add(ear);
      this.ears.push(ear);
      const eye = solid(ball, art.mats.eye, this.face);
      eye.position.copy(r.eye);
      eye.scale.setScalar(0.031);
      const lid = solid(cap, art.mats.lid, this.face);
      lid.position.copy(r.eye);
      lid.scale.setScalar(0.0327);
      this.lids.push(lid);
      for (const kind of ['hand', 'foot'] as const) {
        const g = new THREE.Group();
        g.matrixAutoUpdate = false;
        for (const p of art.parts[kind]!) solid(kind === 'foot' ? curl(p.geometry) : p.geometry, p.material === 'claw' ? art.mats.claw : art.mats.skin, g);
        this.pose[kind + (i ? 'R' : 'L')] = new THREE.Matrix4();
        this.ends[kind + (i ? 'R' : 'L')] = g;
        this.root.add(g);
      }
    });
    const nose = solid(ball, art.mats.nose, this.face);
    nose.position.set(0.312, 0.043, 0);
    nose.scale.set(0.017, 0.016, 0.021);
    solid(art.whiskers, art.mats.whisker, this.face).castShadow = false;
    if (art.hat) solid(art.hat.geometry, art.hat.material, this.face);

    const g = new THREE.BufferGeometry();
    const n = RINGS * (ROUND + 1);
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const st: number[] = [];
    const index: number[] = [];
    for (let i = 0; i < RINGS; i++) for (let j = 0; j <= ROUND; j++) {
      st.push(j / ROUND, i / (RINGS - 1));
      if (i + 1 < RINGS && j < ROUND) {
        const a = i * (ROUND + 1) + j;
        index.push(a, a + 1, a + ROUND + 1, a + 1, a + ROUND + 2, a + ROUND + 1);
      }
    }
    g.setAttribute('uv', new THREE.Float32BufferAttribute(st, 2));
    g.setIndex(index);
    this.tailMesh = solid(g, art.mats.tail);
  }

  /** Push the pose to the screen. */
  apply(): void {
    for (const b of this.bones) b.matrix.copy(this.pose[b.name]!);
    for (const [k, g] of Object.entries(this.ends)) g.matrix.copy(this.pose[k]!);
    this.face.matrix.copy(this.pose.head!).multiply(SHIFT);
    this.lids.forEach((lid, i) => {
      lid.visible = this.blink > 0.02;
      lid.rotation.x = (i ? 1 : -1) * (-1.5 + 2.95 * this.blink);
    });
    this.drawTail();
    this.root.updateMatrixWorld(true);
  }

  private drawTail(): void {
    const p = this.tailMesh.geometry.getAttribute('position') as THREE.BufferAttribute;
    const nr = this.tailMesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    const curve = new THREE.CatmullRomCurve3(this.tail);
    const c = new THREE.Vector3();
    const t = new THREE.Vector3();
    const a = new THREE.Vector3(0, 0, 1);
    const b = new THREE.Vector3();
    for (let i = 0; i < RINGS; i++) {
      const u = i / (RINGS - 1);
      curve.getPoint(u, c);
      curve.getTangent(u, t);
      b.crossVectors(t, a).normalize();
      a.crossVectors(b, t).normalize();
      const r = 0.036 * (1 - u) ** 0.8 * (1 + 0.5 * Math.exp(-u * 16)) + 0.0045 * (1 - u ** 12);
      for (let j = 0; j <= ROUND; j++) {
        const w = (j / ROUND) * Math.PI * 2;
        const x = Math.cos(w);
        const y = Math.sin(w);
        const k = i * (ROUND + 1) + j;
        nr.setXYZ(k, a.x * x + b.x * y, a.y * x + b.y * y, a.z * x + b.z * y);
        p.setXYZ(k, c.x + nr.getX(k) * r, c.y + nr.getY(k) * r, c.z + nr.getZ(k) * r);
      }
    }
    p.needsUpdate = nr.needsUpdate = true;
  }
}
const SHIFT = new THREE.Matrix4().makeTranslation(REST.head);

const curled = new WeakMap<THREE.BufferGeometry, THREE.BufferGeometry>();
/** Wraps the flat foot round the biscuit's rim. The origin moves to the middle of the sole. */
function curl(flat: THREE.BufferGeometry): THREE.BufferGeometry {
  const done = curled.get(flat);
  if (done) return done;
  const g = flat.clone();
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const a = (p.getX(i) - 0.085) / 0.5;
    const r = 0.5 + p.getY(i);
    p.setXYZ(i, Math.sin(a) * r, Math.cos(a) * r - 0.5, p.getZ(i));
  }
  g.computeVertexNormals();
  curled.set(flat, g);
  return g;
}

const X = new THREE.Vector3();
const Y = new THREE.Vector3();
const Z = new THREE.Vector3();
function frame(a: THREE.Vector3, b: THREE.Vector3, pole: THREE.Vector3, out: THREE.Matrix4): number {
  X.subVectors(b, a);
  const l = X.length();
  X.divideScalar(l || 1);
  Z.crossVectors(X, pole).normalize();
  Y.crossVectors(Z, X);
  out.makeBasis(X, Y, Z);
  return l;
}
const F0 = new THREE.Matrix4();
const F1 = new THREE.Matrix4();
const M = new THREE.Matrix4();
/** Moves a limb bone from its rest segment to a new one, bending in the same direction. */
export function limb(out: THREE.Matrix4, a0: THREE.Vector3, b0: THREE.Vector3, pole0: THREE.Vector3, a: THREE.Vector3, b: THREE.Vector3, pole: THREE.Vector3): void {
  const l0 = frame(a0, b0, pole0, F0);
  const l1 = frame(a, b, pole, F1);
  out.copy(F1).multiply(M.makeScale(l1 / l0, 1, 1)).multiply(F0.transpose()).multiply(M.makeTranslation(-a0.x, -a0.y, -a0.z));
  out.premultiply(M.makeTranslation(a));
}
