import {fileURLToPath} from 'node:url';
import {defineConfig} from 'vite';

// Resolve bare Three.js imports to the same source entry so Rollup can split
// its shared math and shader modules. Keep the Three.js addon paths available.
const threeSource = fileURLToPath(import.meta.resolve('three/src/Three.js'));

export default defineConfig(({mode}) => ({
  base: mode === 'pages' ? './' : '/',
  server: {proxy: {'/api': 'http://127.0.0.1:8000'}},
  resolve: {alias: [{find: /^three$/, replacement: threeSource}]},
  build: {
    rollupOptions: {
      output: {
        onlyExplicitManualChunks: true,
        manualChunks(id) {
          const path = id.replaceAll('\\', '/');
          if (/\/three\/src\/renderers\/shaders\/.+\.glsl\.js$/.test(path)) return 'three-shaders';
          if (/\/three\/src\/(?:math\/|constants\.js$)/.test(path)) return 'three-math';
          if (path.includes('/three/src/')) return 'three';
        },
      },
    },
  },
}));
