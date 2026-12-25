/** Loads the packed models and textures. Everything here was made for this game by the scripts in art/. */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/addons/loaders/KTX2Loader.js';
import { complete } from './scatter.ts';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const TEXTURES = ['biscuit_m', 'biscuit_n', 'crumb_m', 'crumb_n', 'crust_m', 'crust_n', 'fog', 'slate_m', 'slate_n', 'stone_m', 'stone_n', 'wall_m', 'wall_n', 'wood_m', 'wood_n'] as const;
export type TextureName = (typeof TEXTURES)[number];
export type Textures = Record<TextureName, THREE.Texture> & { /** Only with the tea things. */ spray_m?: THREE.Texture };
/** One model: its pieces, each with the name of the material it wants. */
export type Prop = { geometry: THREE.BufferGeometry; material: string }[];
export interface Assets {
  textures: Textures;
  props: Record<string, Prop>;
  mouse: { parts: Record<string, Prop>; bones: string[] };
}

function pieces(root: THREE.Object3D): Record<string, Prop> {
  const out: Record<string, Prop> = {};
  for (const child of root.children) {
    const list: Prop = [];
    child.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) list.push({ geometry: m.geometry, material: (m.material as THREE.Material).name });
    });
    if (list.length) out[child.name] = list;
  }
  return out;
}

export async function loadAssets(renderer: THREE.WebGPURenderer, { festive = false, perils = false, tea = false, tower = false } = {}): Promise<Assets> {
  const base = import.meta.env.BASE_URL;
  const ktx = new KTX2Loader().detectSupport(renderer);
  const gltf = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const [maps, props, sill, mouse, xmas, danger, service, clock] = await Promise.all([
    Promise.all([...TEXTURES, ...(tea || tower ? ['spray_m' as const] : [])].map(async (name) => {
      const t = await ktx.loadAsync(`${base}textures/${name}.ktx2`);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.colorSpace = THREE.NoColorSpace;
      t.anisotropy = 8;
      return [name, t] as const;
    })),
    gltf.loadAsync(`${base}models/props.glb`),
    gltf.loadAsync(`${base}models/sill.glb`),
    gltf.loadAsync(`${base}models/mouse.glb`),
    festive ? gltf.loadAsync(`${base}models/festive.glb`) : null,
    perils ? gltf.loadAsync(`${base}models/perils.glb`) : null,
    tea ? gltf.loadAsync(`${base}models/tea.glb`) : null,
    tower ? gltf.loadAsync(`${base}models/tower.glb`) : null,
  ]);
  ktx.dispose();
  const parts = pieces(mouse.scene);
  const kit = { ...pieces(props.scene), ...pieces(sill.scene), ...(xmas ? pieces(xmas.scene) : {}), ...(danger ? pieces(danger.scene) : {}), ...(service ? pieces(service.scene) : {}), ...(clock ? pieces(clock.scene) : {}) };
  // Give every piece the same attributes, so one material can serve several.
  for (const list of [...Object.values(kit), ...Object.values(parts)]) for (const { geometry: g } of list) complete(g);
  let bones: string[] = [];
  mouse.scene.traverse((o) => {
    const m = o as THREE.SkinnedMesh;
    if (!m.isSkinnedMesh) return;
    parts.coat = [{ geometry: m.geometry, material: 'fur' }];
    bones = m.skeleton.bones.map((b) => b.name);
  });
  return { textures: Object.fromEntries(maps) as unknown as Textures, props: kit, mouse: { parts, bones } };
}
