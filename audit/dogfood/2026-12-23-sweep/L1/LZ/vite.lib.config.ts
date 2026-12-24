import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { entryAlias } from '../tools/entry.mjs';
export default defineConfig({ plugins: [react()], define: { 'process.env.NODE_ENV': '"production"' }, resolve: { alias: entryAlias(__dirname) }, build: { emptyOutDir: true, lib: { entry: 'src/lib.tsx', name: 'W', formats: [process.env.FMT as any], fileName: 'w' } } } as any);
