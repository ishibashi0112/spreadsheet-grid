import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import solidV2Strict from 'eslint-plugin-solid/configs/v2-strict'
import { defineConfig, globalIgnores } from 'eslint/config'

// 追加(semver / 1.0 の準備): core の旧サブパス(`@ishibashi0112/spreadsheet-grid-core/<dir>/<module>`。0.60.0 で非推奨、0.61.0 で exports から消した)の
//   import を止めます。
//   gitignore と同じ書き方なので、`internal/*` を通すには親の `internal` も通す必要があります(`…-core/internal` だけの
//   import は exports に無く、型検査とビルドで落ちます)。`testing/*`(`testing/index` など)は旧 `./*` でしか解決しなかったので止めます。
//   見るのは import / export の文だけです(動的 import / `typeof import()` / vi.mock の文字列は見ない)。公開する dist は
//   size:check(scripts/measure-size.mjs の checkCoreImportPaths)が見ます。
const CORE_SUBPATH_PATTERN = {
  group: [
    '@ishibashi0112/spreadsheet-grid-core/*',
    '!@ishibashi0112/spreadsheet-grid-core/internal',
    '!@ishibashi0112/spreadsheet-grid-core/internal/*',
    '!@ishibashi0112/spreadsheet-grid-core/testing',
    '@ishibashi0112/spreadsheet-grid-core/testing/*',
  ],
  message: 'core の部品は `@ishibashi0112/spreadsheet-grid-core/internal/<dir>/<module>` から import します(旧サブパスは 0.61.0 で消しました)。',
}

export default defineConfig([
  globalIgnores(['dist', 'packages/*/dist', 'examples/*/dist', 'website', 'audit']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
    },
    rules: {
      // 追加(React 18 対応 2026-10-28): withRefProp(React 18 のときだけ forwardRef で包む)を memo / forwardRef と同じく
      //   コンポーネントを返す HOC として扱う(configs.vite の allowConstantExport はそのまま)。
      'react-refresh/only-export-components': ['error', { allowConstantExport: true, extraHOCs: ['withRefProp'] }],
    },
  },
  // 追加(非依存化 ⑤-1 / 変更 ⑤-2): core パッケージ(packages/core)は React / react-dom / React 版パッケージを
  //   import しない。型は gridTypes.unbound(内部層用の未束縛束縛)か gridTypes.core(F ジェネリック)から取る
  //   (React 束縛の gridTypes.ts は packages/react 側にあり物理的にも参照できない)。
  {
    files: ['packages/core/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            { name: 'react', message: 'React 非依存の層です(CLAUDE.md「アーキテクチャ要点」)。' },
            { name: 'react-dom', message: 'React 非依存の層です。' },
          ],
          patterns: [
            {
              group: ['@ishibashi0112/spreadsheet-grid', '@ishibashi0112/spreadsheet-grid/*'],
              message: 'core は React 版パッケージに依存しません。',
            },
          ],
        },
      ],
    },
  },
  // 追加(BOM のパッケージ 2026-12-27): packages/bom の計算の部分は、サーバーでも動くように、画面の部品にもグリッドにも依存しない。
  {
    files: ['packages/bom/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['react', 'react-dom', 'react-dom/*', 'solid-js', '@solidjs/*', '@ishibashi0112/*'],
              message: 'BOM の計算の部分は、画面の部品にもグリッドにも依存しません。',
            },
          ],
        },
      ],
    },
  },
  // 追加(React 18 対応 2026-10-28): React 版のライブラリは素の useLayoutEffect を使わない(React 18 の SSR の開発ビルドで描くたびに
  //   警告が出る)。hooks/useController の useIsomorphicLayoutEffect を使う。
  // 追加(semver / 1.0 の準備): React 版は core の部品を `…-core/internal/*` から import する(旧サブパス `…-core/<dir>/<module>` は
  //   0.60.0 で非推奨、0.61.0 で消した)。入口 `…-core` と `…-core/testing` はそのまま使える。
  {
    files: ['packages/react/src/**/*.{ts,tsx}'],
    ignores: ['packages/react/src/**/*.test.{ts,tsx}', 'packages/react/src/hooks/useController.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'react',
              importNames: ['useLayoutEffect'],
              message: 'hooks/useController の useIsomorphicLayoutEffect を使います(React 18 の SSR で警告が出ないように)。',
            },
          ],
          patterns: [CORE_SUBPATH_PATTERN],
        },
      ],
    },
  },
  {
    files: ['packages/react/src/**/*.test.{ts,tsx}', 'packages/react/src/hooks/useController.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: [CORE_SUBPATH_PATTERN] }],
    },
  },
  // 追加(Solid 版の試作 2026-11-17): packages/solid は Solid 2.0 のコード(非公開の試作)。React の hooks / Fast Refresh の
  //   規則は当てはまらない(ref は関数、部品の本体は 1 回だけ走る)ので外します。core の部品の import の規則は React 版と同じ。
  //   追加(段階 3-3): Solid 版のサンプル(examples/solid)と Solid 版の型テスト(type-tests/solid)も Solid のコードなので同じ。
  {
    files: ['packages/solid/**/*.{ts,tsx}', 'examples/solid/**/*.{ts,tsx}', 'type-tests/solid/**/*.{ts,tsx}'],
    rules: {
      ...Object.fromEntries(Object.keys(reactHooks.rules).map((name) => [`react-hooks/${name}`, 'off'])),
      'react-refresh/only-export-components': 'off',
      'no-restricted-imports': ['error', { patterns: [CORE_SUBPATH_PATTERN] }],
    },
  },
  // 追加(2026-12-15 / Solid 2.0 の流儀の点検): Solid のコードには、Solid のメンテナが勧める公式の lint(eslint-plugin-solid の
  //   v2-strict)を当てます(分割代入した props・1 引数の effect・1.x の API・store の外からの書き換え・計算の中の書き込み・
  //   class の文字のつなぎ など)。solid/reactivity だけは外します: グリッド独自の connectController / createChangeEffect へ渡す
  //   関数・関数を返す memo・開発時の警告の判定表を規則が追えず、約 220 件が誤検知になるため(読み方の誤りは Solid の開発時の
  //   知らせ = STRICT_READ_UNTRACKED などとテストで見ます)。
  {
    files: ['packages/solid/**/*.{ts,tsx}', 'examples/solid/**/*.{ts,tsx}', 'type-tests/solid/**/*.{ts,tsx}'],
    plugins: solidV2Strict.plugins,
    settings: solidV2Strict.settings,
    rules: {
      ...solidV2Strict.rules,
      'solid/reactivity': 'off',
    },
  },
  // テストは利用者の書き方をそのまま再現します(描画の関数で ctx を分割代入する形・書かない signal / store で反応する値を渡す形を
  //   React 版と比べて確かめる)。その 2 つの規則だけ外します。
  {
    files: ['packages/solid/**/*.test.{ts,tsx}'],
    rules: {
      'solid/no-destructure': 'off',
      'solid/no-unused-signal': 'off',
    },
  },
  // 追加(1.0 の準備): 公開型の型テスト(types:check が pack した tarball に対して tsc にかける)。型を確かめるための値と
  //   export だけのファイルなので、Fast Refresh の規則と「型でしか使わない変数」の規則は外します。import は公開の入口だけ。
  {
    files: ['type-tests/**/*.{ts,tsx}'],
    rules: {
      'react-refresh/only-export-components': 'off',
      '@typescript-eslint/no-unused-vars': 'off',
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@ishibashi0112/spreadsheet-grid-core/*', '!@ishibashi0112/spreadsheet-grid-core/testing', '@ishibashi0112/*/dist/*'],
              message: '型テストは公開の入口(React 版の . / lite / ai / locales/en / testing と core の . / testing)だけを import します。',
            },
          ],
        },
      ],
    },
  },
])
