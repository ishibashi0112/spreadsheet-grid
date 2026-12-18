import { defineConfig } from 'vitest/config'
import solidPlugin from '@solidjs/vite-plugin'

export default defineConfig({
  plugins: [solidPlugin()],
  test: {
    environment: 'jsdom',
    include: ['jsdom/**/*.test.tsx'],
    css: false,
  },
})