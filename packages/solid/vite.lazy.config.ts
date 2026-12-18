import { resolve } from 'node:path';
import { defineConfig } from 'vite';
import libConfig from './vite.lib.config';

// 追加(後から読む入口 段 6): Solid 版の入口 /lazy(dist/lazy.js)を別のビルドで作ります(build:lib の 2 つ目)。
//   - 全部入り(dist/index.js)とチャンクを共有しません(同じビルドに入れると、全部入りの本体が機能ごとのチャンクに
//     分かれて大きくなり、全部入りの形が変わるため。React 版の /lazy を /lite と同じ別のビルドにしたのと同じ考え)。
//   - 機能の部品は src/lazyFeatureLoader.ts の import() で、それぞれのチャンク(dist/lazy/)に分かれます。
//   - 外部化・target・JSX のコンパイルは vite.lib.config.ts と同じです。1 つ目のビルドの dist を消さないように
//     emptyOutDir は false にします。
export default defineConfig({
  ...libConfig,
  build: {
    ...libConfig.build,
    lib: {
      entry: { lazy: resolve(import.meta.dirname, 'src/lazy.ts') },
      formats: ['es'],
      fileName: () => 'lazy.js',
    },
    rollupOptions: {
      ...libConfig.build?.rollupOptions,
      output: { exports: 'named', chunkFileNames: 'lazy/[name]-[hash].js' },
    },
    emptyOutDir: false,
  },
});