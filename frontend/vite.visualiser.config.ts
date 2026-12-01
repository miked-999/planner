import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { resolve } from 'node:path';

function inlineVisualiser(): Plugin {
  return {
    name: 'inline-visualiser',
    enforce: 'post',
    generateBundle(_, bundle) {
      const html = bundle['visualiser.html'];
      if (!html || html.type !== 'asset' || typeof html.source !== 'string') {
        throw new Error('Visualiser HTML was not generated.');
      }
      let output = html.source;
      for (const [filename, file] of Object.entries(bundle)) {
        if (filename === 'visualiser.html') continue;
        if (file.type === 'chunk' && file.isEntry) {
          const pattern = new RegExp(`<script type="module"[^>]* src="[^"]*${filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*></script>`);
          if (!pattern.test(output)) throw new Error(`Could not inline ${filename}.`);
          output = output.replace(pattern, () => `<script type="module">${file.code.replace(/<\/script/gi, '<\\/script')}</script>`);
        } else if (file.type === 'asset' && filename.endsWith('.css') && typeof file.source === 'string') {
          const pattern = new RegExp(`<link[^>]* href="[^"]*${filename.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`);
          if (!pattern.test(output)) throw new Error(`Could not inline ${filename}.`);
          output = output.replace(pattern, () => `<style>${file.source.toString().replace(/<\/style/gi, '<\\/style')}</style>`);
        } else {
          throw new Error(`Unexpected external visualiser asset: ${filename}`);
        }
        delete bundle[filename];
      }
      html.source = output;
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), inlineVisualiser()],
  build: {
    outDir: resolve(__dirname, '../visualiser'),
    emptyOutDir: false,
    rollupOptions: {
      input: resolve(__dirname, 'visualiser.html'),
      output: { inlineDynamicImports: true },
    },
  },
});
