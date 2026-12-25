import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'
export default defineConfig({ plugins: [solid()], build: { target: 'esnext', chunkSizeWarningLimit: 5000, rollupOptions: { input: { main: 'index.html', slots: 'slots.html', ext: 'ext.html' } } } })