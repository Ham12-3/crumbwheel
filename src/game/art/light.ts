/** Sunrise: one sky, one sun, one fog. They share the same colours, so the horizon has no seam. */
import * as THREE from 'three/webgpu';
import { CSMShadowNode } from 'three/addons/csm/CSMShadowNode.js';
import type { Textures } from './assets.ts';
import type { Quality } from './quality.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const { Fn, vec2, vec3, float, mix, smoothstep, texture, positionWorld, cameraPosition, normalize, max, exp, clamp, pow, dot, time, fog, uniform } = T;

const ELEVATION = 13;
/** Degrees left of straight ahead at the start line. */
const AZIMUTH = 50;
const el = (ELEVATION * Math.PI) / 180;
const az = (AZIMUTH * Math.PI) / 180;
export const SUN = new THREE.Vector3(Math.cos(az) * Math.cos(el), Math.sin(el), -Math.sin(az) * Math.cos(el));
export const SUN_COLOR = new THREE.Color(1, 0.67, 0.4);
export const FOG_TOP = -43;
export const sunDir = vec3(SUN.x, SUN.y, SUN.z);
/** 0 facing away from the sun, 1 facing it. */
const sunward = (dir: Node): Node => dot(dir, sunDir).mul(0.5).add(0.5);

/** Colour of thick air in a direction: cool blue, warming towards the sun. */
export const air = Fn(([dir]: [Node]) => {
  const w = sunward(dir);
  return mix(vec3(0.3, 0.385, 0.53), vec3(0.6, 0.56, 0.6), smoothstep(0.35, 0.85, w)).add(vec3(0.8, 0.36, 0.09).mul(pow(w, 8)));
});

export interface Light {
  sun: THREE.DirectionalLight;
  dome: THREE.Mesh;
  /** Copies the sky into the lighting. Call once, after the renderer starts. */
  bake: (renderer: THREE.WebGPURenderer, scene: THREE.Scene) => void;
  follow: (x: number, y: number, z: number) => void;
  resized: () => void;
  wind: Node;
}

export function makeLight(maps: Textures, quality: Quality): Light {
  const wind = uniform(1);
  const skyColor = Fn(([dir, detail]: [Node, Node]) => {
    const h = max(dir.y, 0);
    const w = sunward(dir);
    const col = mix(air(dir), vec3(0.34, 0.47, 0.72), smoothstep(0.02, 0.32, h)).toVar();
    col.assign(mix(col, vec3(0.13, 0.25, 0.52), smoothstep(0.2, 0.95, h)));
    // Thin high cloud, lit from below on the sun's side.
    const at = dir.xz.div(h.add(0.1)).mul(vec2(0.075, 0.15));
    const drift = time.mul(0.0006);
    const n = texture(maps.fog, at.add(drift)).r.mul(0.62).add(texture(maps.fog, at.mul(2.7).sub(drift)).g.mul(0.38));
    const cloud = smoothstep(0.5, 0.78, n).mul(smoothstep(0.03, 0.16, h)).mul(detail);
    const lit = mix(vec3(0.52, 0.53, 0.64), vec3(1.5, 0.92, 0.62), pow(w, 4));
    col.assign(mix(col, lit, cloud.mul(0.62)));
    // The sun, with a tight glow and no wide haze.
    const mu = max(dot(dir, sunDir), 0);
    col.addAssign(vec3(1.0, 0.56, 0.24).mul(pow(mu, 42).mul(0.6)));
    col.addAssign(vec3(1.0, 0.8, 0.55).mul(smoothstep(0.99925, 0.9996, mu).mul(22).add(pow(mu, 900).mul(2.4))));
    return col;
  });

  const dome = new THREE.Mesh(new THREE.SphereGeometry(2300, 48, 24), new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, fog: false, depthWrite: false }));
  (dome.material as THREE.MeshBasicNodeMaterial).colorNode = skyColor(normalize(positionWorld.sub(cameraPosition)), float(1));
  dome.renderOrder = -10;
  dome.frustumCulled = false;

  const sun = new THREE.DirectionalLight(SUN_COLOR, 7.6);
  sun.castShadow = true;
  sun.shadow.mapSize.set(quality.shadowSize, quality.shadowSize);
  sun.shadow.camera.near = 1;
  sun.shadow.camera.far = 420;
  sun.shadow.bias = -0.0003;
  sun.shadow.normalBias = 0.012;
  sun.shadow.radius = 1.6;
  const csm = new CSMShadowNode(sun, {
    cascades: quality.cascades, maxFar: 95, lightMargin: 120, mode: 'custom',
    customSplitsCallback: (n: number, _near: number, _far: number, out: number[]) => out.push(...(n === 3 ? [0.075, 0.28, 1] : [0.12, 1])),
  } as ConstructorParameters<typeof CSMShadowNode>[1]);
  (sun.shadow as unknown as { shadowNode: unknown }).shadowNode = csm;

  return {
    sun, dome, wind,
    bake: (renderer, scene) => {
      const room = new THREE.Scene();
      const mat = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide });
      const dir = normalize(positionWorld);
      // Below the horizon the light comes off cool fog and, faintly, warm roofs. The sun itself is left to the real sun.
      const mu = max(dot(dir, sunDir), 0);
      mat.colorNode = mix(skyColor(dir, float(0.6)).sub(vec3(1.0, 0.8, 0.55).mul(smoothstep(0.99925, 0.9996, mu).mul(22))), vec3(0.17, 0.18, 0.215), smoothstep(0.02, -0.25, dir.y));
      room.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat));
      scene.environment = new THREE.PMREMGenerator(renderer).fromScene(room, 0.02).texture;
      scene.environmentIntensity = 0.85;
    },
    follow: (x, y, z) => {
      sun.target.position.set(x, y, z);
      sun.position.copy(SUN).multiplyScalar(60).add(sun.target.position);
      dome.position.set(x, 0, z);
    },
    resized: () => csm.updateFrustums(),
  };
}

/** Two layers of drifting noise that lift and drop the top of the fog. About -1 to 1. */
export function fogRipple(maps: Textures, xz: Node, vertex = false): Node {
  const t = time;
  // Vertices cannot pick a mip level for themselves.
  const read = (at: Node): Node => (vertex ? texture(maps.fog, at).level(3) : texture(maps.fog, at));
  const big = read(xz.mul(1 / 420).add(vec2(t.mul(0.0021), t.mul(0.0009)))).r;
  const small = read(xz.mul(1 / 96).add(vec2(t.mul(-0.0035), t.mul(0.0052)))).g;
  return big.sub(0.5).mul(1.6).add(small.sub(0.5).mul(0.9));
}

/** Fog that lies in the streets and thins with height, so buildings fade downwards into it. */
export function makeFog(maps: Textures): Node {
  const ray = positionWorld.sub(cameraPosition);
  const far = ray.length();
  const dir = ray.div(max(far, 0.001));
  const H = 8.5;
  const ripple = fogRipple(maps, positionWorld.xz.add(vec2(positionWorld.y.mul(2.6), positionWorld.y.mul(-1.9)))).mul(17).mul(smoothstep(20, 90, far));
  const a = exp(clamp(cameraPosition.y.sub(FOG_TOP).sub(ripple).div(-H), -40, 4));
  const k = clamp(ray.y.div(H), -40, 40);
  const bend = k.abs().lessThan(0.001).select(float(1), float(1).sub(exp(k.negate())).div(k.abs().lessThan(0.001).select(float(1), k)));
  const depth = a.mul(bend).mul(0.03).add(0.00092).mul(max(far.sub(12), 0));
  return fog(air(dir), clamp(float(1).sub(exp(depth.negate())), 0, 1));
}
