/** Compresses art/build into public: textures to KTX2, models with meshopt. Usage: node tools/pack.ts [textures|models] [start of a name] */
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { NodeIO, PropertyType } from '@gltf-transform/core';
import { EXTMeshoptCompression } from '@gltf-transform/extensions';
import { dedup, prune, reorder, weld } from '@gltf-transform/functions';
import { encodeToKTX2 } from 'ktx2-encoder';
import { MeshoptDecoder, MeshoptEncoder } from 'meshoptimizer';
import { PNG } from 'pngjs';

const only = process.argv[2];
const named = process.argv[3] ?? '';
const size = (f: string): string => `${(statSync(f).size / 1024).toFixed(0)} kB`;
const jobs: Promise<void>[] = [];
if (only !== 'models') {
  const decode = async (buffer: Uint8Array): Promise<{ data: Uint8Array; width: number; height: number }> => {
    const { data, width, height } = PNG.sync.read(Buffer.from(buffer));
    return { data: new Uint8Array(data), width, height };
  };
  for (const f of readdirSync('art/build').filter((n) => n.endsWith('.png') && n.startsWith(named))) {
    const normal = f.endsWith('_n.png');
    jobs.push((async () => {
      const out = await encodeToKTX2(new Uint8Array(readFileSync(`art/build/${f}`)), {
        isUASTC: normal, isNormalMap: normal, needSupercompression: normal, generateMipmap: true, isPerceptual: false, isSetKTX2SRGBTransferFunc: false, qualityLevel: 200, compressionLevel: 1, uastcLDRQualityLevel: 1, enableRDO: normal, rdoQualityLevel: 1.5,
        imageDecoder: decode,
      } as Parameters<typeof encodeToKTX2>[1]);
      const to = `public/textures/${f.replace('.png', '.ktx2')}`;
      writeFileSync(to, out);
      console.log(to, size(to));
    })());
  }
}
if (only !== 'textures') {
  await Promise.all([MeshoptEncoder.ready, MeshoptDecoder.ready]);
  const io = new NodeIO().registerExtensions([EXTMeshoptCompression]).registerDependencies({ 'meshopt.encoder': MeshoptEncoder, 'meshopt.decoder': MeshoptDecoder });
  for (const f of readdirSync('art/build').filter((n) => n.endsWith('.glb') && n.startsWith(named))) {
    jobs.push((async () => {
      const doc = await io.read(`art/build/${f}`);
      await doc.transform(dedup({ propertyTypes: [PropertyType.ACCESSOR] }), weld(), reorder({ encoder: MeshoptEncoder }), prune({ keepAttributes: true, keepLeaves: true }));
      doc.createExtension(EXTMeshoptCompression).setRequired(true).setEncoderOptions({ method: EXTMeshoptCompression.EncoderMethod.QUANTIZE });
      const to = `public/models/${f}`;
      await io.write(to, doc);
      console.log(to, size(to));
    })());
  }
}
await Promise.all(jobs);
