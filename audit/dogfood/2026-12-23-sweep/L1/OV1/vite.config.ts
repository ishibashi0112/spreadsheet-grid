import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import { entryAlias } from '../tools/entry.mjs'
export default defineConfig({ base: './', plugins: [react()], resolve: { alias: entryAlias(__dirname) }, build: { emptyOutDir: true, manifest: true } })
