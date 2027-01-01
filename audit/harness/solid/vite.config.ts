// 監査ハーネスの Solid 版の Vite 設定です(ゲート対象外。Solid 版のソースを直接 import して実ブラウザで動かします)。
//   React 版(../vite.config.ts。port 5177)と同じテスト(../t-*.mjs)を `HARNESS_BASE=http://127.0.0.1:5179/` で回します。
//   solid-js / @solidjs/web / core はルートの node_modules に無いので、ハーネスのファイルからの import も Solid 版の
//   パッケージ(packages/solid)から解決する(同じ実体を使うため。別の実体になると Solid の状態が 2 つに分かれる)。
import { fileURLToPath, pathToFileURL } from 'node:url';
import { defineConfig, type Plugin } from 'vite';
import { slowParts } from '../slowParts';

const REPO = fileURLToPath(new URL('../../..', import.meta.url)).replace(/\/$/, '');
const SOLID_PACKAGE = `${REPO}/packages/solid`;
const SOLID_ENTRY = `${SOLID_PACKAGE}/src/index.ts`;
const SOLID_LAZY_ENTRY = `${SOLID_PACKAGE}/src/lazy.ts`;
const { default: solid } = (await import(
  pathToFileURL(`${SOLID_PACKAGE}/node_modules/@solidjs/vite-plugin/dist/esm/index.mjs`).href
)) as { default: (options?: Record<string, unknown>) => Plugin };

const FROM_SOLID_PACKAGE = /^(solid-js|@solidjs\/web|@ishibashi0112\/spreadsheet-grid-core)(\/.*)?$/;
const resolveFromSolidPackage = (): Plugin => ({
  name: 'ssg-harness-resolve-from-solid-package',
  enforce: 'pre',
  async resolveId(source, importer, options) {
    if (!FROM_SOLID_PACKAGE.test(source) || importer === undefined || importer.startsWith(SOLID_PACKAGE)) {
      return null;
    }
    return this.resolve(source, SOLID_ENTRY, { ...options, skipSelf: true });
  },
});

// Solid の Vite プラグインは vite dev で既定で Performance パネルのトラックを入れ、その計測(solid-js/attribution)が
//   描き直しのたびに重くなる(100 万行で遠くへスクロールすると次のフレームまで約 0.5 秒。切ると React 版と同じ約 0.1 秒)。
//   また attribution があると、Solid が「effect が自分の読む値へ書いた」などの知らせを console へ出す。React 版のハーネスと
//   同じ条件で比べるため、既定では切る。SSG_AUDIT_SOLID_TRACKS=1 でプラグインの既定どおり入れる(利用者の開発時と同じ。
//   port 5180 と別の cacheDir なので、既定のサーバーと並べて動かせる。出る知らせは docs/solid/README.md)。
const TRACKS = process.env.SSG_AUDIT_SOLID_TRACKS === '1';
// 追加(2026-12-15): SSG_AUDIT_SOLID_PROD=1 で、ソースを本番のビルドと同じ変換(プラグインの `dev: false`)でコンパイルし、
//   Solid も本番版で動かす。本番の変換は <Show> を三項演算へ置き換える(Solid の JSX コンパイラの lowerShow。npm の
//   dist/index.js と、利用側が「solid」条件のソースを本番でビルドしたときの形。開発時は <Show> の部品のまま)。<Show> が閉じた
//   直後に中の memo が先に読み直されると、置き換えた形では前の値の代わりに null などを読む(固定行を外すと表が止まった。
//   packages/solid の primitives/heldValue)。開発時の形のハーネスでは出ないので、これで確かめる。port 5181 と別の cacheDir
//   なので、既定のサーバーと並べて動かせる。開発時だけの警告は出ないので、それを見るテストは開発時の形で回す。
const PROD = process.env.SSG_AUDIT_SOLID_PROD === '1';
// 追加(後から読む入口 2026-12-17): SSG_AUDIT_LAZY=1 で、本体の入口を `/lazy`(src/lazy.ts)に替えて同じテストを回す(先読みは
//   しない)。port 5184 と別の cacheDir なので、既定のサーバーと並べて動かせる。
const LAZY = process.env.SSG_AUDIT_LAZY === '1';
// 追加(見た目なしの CSS 2026-12-21): SSG_AUDIT_BASE_CSS=1 で、グリッドの CSS を `style.base.css`(React 版の dist。先に
//   `vp run build:lib`)に替える(../vite.config.ts と同じ)。port 5188 と別の cacheDir。
const BASE_CSS = process.env.SSG_AUDIT_BASE_CSS === '1';
const CSS_FILE = BASE_CSS ? `${REPO}/packages/react/dist/style.base.css` : `${REPO}/packages/react/src/styles.css`;

export default defineConfig({
  root: fileURLToPath(new URL('.', import.meta.url)),
  // 依存の事前バンドルの置き場を React 版のハーネスと分ける(同じ node_modules/.vite を使うと、片方が作り直したときに
  //   もう片方の dev サーバーが 504 Outdated Optimize Dep で開けなくなる)。
  cacheDir: `${REPO}/node_modules/.vite-audit-harness-solid${TRACKS ? '-tracks' : ''}${PROD ? '-prod' : ''}${LAZY ? '-lazy' : ''}${BASE_CSS ? '-base' : ''}`,
  plugins: [
    ...(LAZY ? [slowParts()] : []),
    resolveFromSolidPackage(),
    solid({ ...(TRACKS ? {} : { performanceTracks: false }), ...(PROD ? { dev: false } : {}) }),
  ],
  resolve: {
    alias: [
      { find: /^@ishibashi0112\/spreadsheet-grid-solid$/, replacement: LAZY ? SOLID_LAZY_ENTRY : SOLID_ENTRY },
      // 追加(1.14.0): AI エージェントの道具の入口(t-agent-tools)。
      { find: /^@ishibashi0112\/spreadsheet-grid-solid\/ai$/, replacement: `${SOLID_PACKAGE}/src/ai.ts` },
      // 追加(2.6.0): 画面と AI の見え方の検査 findAiGaps(t-ai-custom)。
      { find: /^@ishibashi0112\/spreadsheet-grid-solid\/testing$/, replacement: `${SOLID_PACKAGE}/src/testing/index.ts` },
      // CSS は React 版と同じファイル(Solid 版は DOM と class が同じ)。
      { find: /^@ishibashi0112\/spreadsheet-grid\/style\.css(\?inline)?$/, replacement: `${CSS_FILE}$1` },
    ],
  },
  server: {
    port: BASE_CSS ? 5188 : PROD ? (LAZY ? 5186 : 5181) : TRACKS ? 5180 : LAZY ? 5184 : 5179,
    strictPort: true,
    host: '127.0.0.1',
    fs: { allow: [REPO] },
  },
  logLevel: 'warn',
});