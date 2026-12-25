import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tw from '@tailwindcss/vite'
const rc = process.env.RC === '1'
export default defineConfig({
  cacheDir: 'node_modules/.vite' + (rc ? '-rc' : ''),
  plugins: [react(rc ? { babel: { plugins: [['babel-plugin-react-compiler', { panicThreshold: 'none' }]] } } : {}), tw()],
  server: { port: rc ? 5361 : 5360, strictPort: true, host: '127.0.0.1' }, logLevel: 'warn',
  build: { outDir: rc ? 'dist-rc' : 'dist' },
})