import solid from '@solidjs/vite-plugin'
import { defineConfig } from 'vite'
export default defineConfig(({ isSsrBuild }) => ({ plugins: [solid({ ssr: true })], define: isSsrBuild ? { 'process.env.NODE_ENV': '"production"' } : {}, ssr: { noExternal: true }, build: isSsrBuild ? { outDir: 'dist/server' } : { outDir: 'dist/client', manifest: true, rollupOptions: { input: 'src/client.tsx' } } }))