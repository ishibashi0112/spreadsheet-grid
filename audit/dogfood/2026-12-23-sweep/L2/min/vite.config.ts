import solid from '@solidjs/vite-plugin'; import { defineConfig } from 'vite'
const g = process.env.G!, e = process.env.ENTRY === 'full' ? '' : '/lazy'
export default defineConfig({ base: `/${process.env.OUT}/`, plugins: [solid()], resolve: { alias: [{ find: /^GRIDCSS$/, replacement: `${g}/style.css` }, { find: /^GRID$/, replacement: `${g}${e}` }] }, cacheDir: `node_modules/.v-${process.env.OUT}`, build: { outDir: `dist/${process.env.OUT}` } })
