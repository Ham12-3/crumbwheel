import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import type { Plugin } from 'vite';

/** Rapier carries its WebAssembly as text, a third bigger than it needs to be. The build ships it as a file instead. */
function plainRapier(): Plugin {
  return {
    name: 'plain-rapier',
    apply: 'build',
    transform(code, id) {
      if (!id.includes('rapier3d-compat') || !id.endsWith('rapier.mjs')) return null;
      const inline = /[\w$]+\.toByteArray\("([A-Za-z0-9+/=]+)"\)\.buffer/;
      const text = inline.exec(code)?.[1];
      if (!text) throw new Error('Rapier no longer carries its WebAssembly as text, so this step can go');
      const file = Buffer.from(text, 'base64');
      if (!file.equals(readFileSync(id.replace('rapier.mjs', 'rapier_wasm3d_bg.wasm')))) throw new Error('the two copies of Rapier differ');
      const ref = this.emitFile({ type: 'asset', name: 'rapier.wasm', source: file });
      return { code: code.replace(inline, `fetch(import.meta.ROLLUP_FILE_URL_${ref}).then((r) => r.arrayBuffer())`), map: null };
    },
  };
}

export default defineConfig({ plugins: [plainRapier()] });
