import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { entryAlias } from '../tools/entry.mjs';
export default defineConfig({
  base: './', plugins: [react()], resolve: { alias: entryAlias(__dirname) }, build: { emptyOutDir: true, manifest: true },
  test: { environment: 'jsdom', setupFiles: ['./src/test/setup.ts'], css: false },
} as any);
