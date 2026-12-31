import { defaultClientConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  build: {
    // bench.html is the Maia-3 speed page; it ships with the site so it can be opened on a phone.
    rolldownOptions: { input: { main: 'index.html', licenses: 'licenses.html', bench: 'bench.html' } },
  },
  // ONNX Runtime's build without its own copy of the wasm glue: it loads the glue and the .wasm only
  // from public/maia/ (wasmPaths), so Vite does not emit a second 15 MB .wasm into assets/.
  resolve: { conditions: [...defaultClientConditions, 'onnxruntime-web-use-extern-wasm'] },
  // The Maia-3 worker loads ONNX Runtime, which imports its glue at run time: only ES module workers allow that.
  worker: { format: 'es' },
  test: { include: ['tests/**/*.test.ts'] },
});
