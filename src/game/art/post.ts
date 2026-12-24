/** Everything after the scene is drawn: soft contact shade, far focus, a little glow, film tone and grading. */
import * as THREE from 'three/webgpu';
import { ao } from 'three/addons/tsl/display/GTAONode.js';
import { bloom } from 'three/addons/tsl/display/BloomNode.js';
import { dof } from 'three/addons/tsl/display/DepthOfFieldNode.js';
import type { Quality } from './quality.ts';
import { T } from './tsl.ts';
import type { Node } from './tsl.ts';

const { pass, mrt, normalView, builtinAOContext, screenUV, renderOutput, vec3, vec4, float, mix, smoothstep, dot, time, interleavedGradientNoise, screenCoordinate, fract, sin, vec2 } = T;
/** Things on this layer are left out of the contact shade pass: the fur shells and see-through parts. */
export const NO_AO_LAYER = 1;

export function makePost(renderer: THREE.WebGPURenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, q: Quality): THREE.RenderPipeline {
  camera.layers.enable(NO_AO_LAYER);
  const main: Node = pass(scene, camera, { samples: q.samples });
  if (q.ao) {
    const pre: Node = pass(scene, camera, { samples: 0 });
    pre.transparent = false;
    const only = new THREE.Layers();
    pre.setLayers(only);
    pre.setMRT(mrt({ output: vec4(normalView, 1) }));
    const shade: Node = ao(pre.getTextureNode('depth'), pre.getTextureNode(), camera);
    shade.resolutionScale = 0.5;
    shade.radius.value = 0.34;
    shade.thickness.value = 0.5;
    shade.distanceExponent.value = 1.4;
    shade.samples.value = 12;
    main.contextNode = builtinAOContext(shade.getTextureNode().sample(screenUV).r);
  }
  const color: Node = main.getTextureNode();
  // One stray bright pixel must not flare into a glowing ball.
  const calm: Node = vec4(color.rgb.clamp(0, 24), 1);
  let image: Node = color;
  // Only the distance softens. Everything within 30 units, which is all the track you can react to, stays sharp.
  if (q.focus) image = dof(color, main.getViewZNode(), float(34), float(260), float(1.15));
  image = image.rgb.add((bloom(calm, 0.1, 0.35, 1.6) as Node).rgb);
  image = renderOutput(vec4(image, 1), THREE.AgXToneMapping, THREE.SRGBColorSpace).rgb;
  // Grade: a gentle S-curve, cool shadows, a touch more colour, darker corners, fine grain.
  const luma = dot(image, vec3(0.2126, 0.7152, 0.0722));
  image = mix(vec3(luma), image, 1.22);
  image = mix(image, image.mul(image).mul(image.mul(-2).add(3)), 0.52);
  image = image.add(vec3(-0.008, 0.0, 0.014).mul(smoothstep(0.45, 0, luma)));
  const corner = screenUV.sub(0.5).mul(vec2(1.0, 0.9)).length();
  image = image.mul(mix(1, 0.78, smoothstep(0.35, 0.82, corner)));
  const grain = interleavedGradientNoise(screenCoordinate.xy.add(fract(sin(time.mul(17)).mul(43)).mul(211)));
  image = image.add(grain.sub(0.5).mul(0.016));
  const pipeline = new THREE.RenderPipeline(renderer);
  pipeline.outputColorTransform = false;
  pipeline.outputNode = vec4(image, 1);
  return pipeline;
}
