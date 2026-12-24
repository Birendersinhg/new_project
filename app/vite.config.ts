import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  base: './',
  // Release hardening: no source maps, no console/debugger statements, minified bundle.
  build: { sourcemap: false, minify: 'esbuild', cssMinify: true },
  esbuild: { drop: ['console', 'debugger'], legalComments: 'none' },
  server: { port: 5174, strictPort: true, open: false, host: true, proxy: { '/api': 'http://localhost:4100' } },
});
