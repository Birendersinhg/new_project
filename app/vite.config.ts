import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import JavaScriptObfuscator from 'javascript-obfuscator';

// R8 only covers the Java shell; the app logic is this JavaScript, so obfuscate it too.
// Third-party code (the "vendor" chunk) is left alone: nothing to protect and slower if touched.
// Control-flow flattening and self-defending are off to keep older phones fast and stable.
const obfuscate = (): Plugin => ({
  name: 'obfuscate-app-code',
  apply: 'build',
  generateBundle(_options, bundle) {
    for (const file of Object.values(bundle)) {
      if (file.type !== 'chunk' || file.name === 'vendor') continue;
      if (file.moduleIds.every((id) => id.includes('node_modules'))) continue;
      file.code = JavaScriptObfuscator.obfuscate(file.code, {
        compact: true,
        identifierNamesGenerator: 'hexadecimal',
        renameGlobals: false,
        stringArray: true,
        stringArrayEncoding: ['base64'],
        stringArrayThreshold: 0.8,
        splitStrings: true,
        splitStringsChunkLength: 10,
        numbersToExpressions: true,
        sourceMap: false,
      }).getObfuscatedCode();
    }
  },
});

export default defineConfig({
  plugins: [react(), obfuscate()],
  base: './',
  // Release hardening: no source maps, no console/debugger statements, minified bundle.
  build: {
    sourcemap: false,
    minify: 'esbuild',
    cssMinify: true,
    rollupOptions: { output: { manualChunks: (id) => (id.includes('node_modules') ? 'vendor' : undefined) } },
  },
  esbuild: { drop: ['console', 'debugger'], legalComments: 'none' },
  server: { port: 5174, strictPort: true, open: false, host: true, proxy: { '/api': 'http://localhost:4100' } },
});
