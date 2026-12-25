import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
const REPO = '/tmp/audit28/wt-v1';
export default defineConfig({ root: REPO + '/audit/v1/react', cacheDir: REPO + '/node_modules/.vite-v1-react', plugins: [react()], resolve: { dedupe: ['react', 'react-dom'] }, server: { port: 5300, strictPort: true, host: '127.0.0.1', hmr: false, fs: { allow: [REPO] } }, logLevel: 'warn' });