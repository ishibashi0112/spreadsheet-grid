import { resolve } from 'node:path'
import { defineConfig } from 'vite'

// BOM パッケージのライブラリビルド設定です(npm 配布物 dist を生成)。
//   - 入口は 1 つ(計算だけ。React にもグリッドにも DOM にも依存しない)で、1 つのファイルに束ねて es / cjs を出力します。
//   - d.ts は tsc -p tsconfig.lib.json が出力します。
export default defineConfig({
  publicDir: false,
  build: {
    lib: {
      entry: { index: resolve(import.meta.dirname, 'src/index.ts') },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
    },
    rollupOptions: { output: { exports: 'named' } },
    target: 'es2023',
    sourcemap: false,
    emptyOutDir: true,
  },
})