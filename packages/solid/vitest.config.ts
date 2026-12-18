import { defineConfig } from 'vitest/config';
import solid from '@solidjs/vite-plugin';

// Solid 版のテスト(ルートの `vp test` には入れません。`pnpm --filter ./packages/solid test`)。
// Solid の JSX 変換はこのパッケージの src だけに掛ける(React 版と並べて比べるテストが React 版のソースを読むため。
// React 版のファイルは既定の React の JSX 変換になる)。
// 追加(2026-12-15): `production` は本番のビルドと同じ JSX の変換(`dev: false`。<Show> を三項演算に置き換える lowerShow ほか)で
//   回す設定(`test:prod` = vitest.prod.config.ts)。npm の dist と、利用側が「solid」条件のソースを本番でビルドしたときと同じ形で、
//   開発時の変換では起きない不具合(固定行を外すと表が止まる。primitives/heldValue)を見つけるため。実行時は開発版のまま。
export function solidTestConfig(production: boolean) {
  return defineConfig({
    plugins: [solid({ include: ['src/**/*.{ts,tsx}'], ...(production ? { dev: false } : {}) })],
    test: {
      environment: 'jsdom',
      include: ['src/**/*.test.{ts,tsx}'],
      // 後から読み込むポップアップの部品を先に読み込む(vitest.setup.ts。段階 3-3)。
      // 追加(後から読む入口 段 5): test:late のときは、10 の機能で描いた後に全部の機能へ差し替える版でも回します
      //   (vitest.lateFeatures.ts)。
      setupFiles: ['./vitest.setup.ts', ...(process.env.SSG_LATE_FEATURES ? ['./vitest.lateFeatures.ts'] : [])],
    },
  });
}

export default solidTestConfig(false);