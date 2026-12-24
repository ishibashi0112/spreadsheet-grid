import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { entryAlias } from '../tools/entry.mjs';
export default defineConfig({ base: process.env.BASEPATH ?? './', plugins: [react()], resolve: { alias: entryAlias(__dirname), dedupe: ['react', 'react-dom'] },
  build: { emptyOutDir: true, manifest: true, chunkSizeWarningLimit: 5000, rollupOptions: { output: process.env.ONE ? { inlineDynamicImports: true } : {} } } } as any);
