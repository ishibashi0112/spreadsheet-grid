// 追加(差し込み式 段階 1): 利用側のバンドラで組み込んだときの JS の大きさを見積もり、上限(scripts/size-budget.json)と比べます。
//   条件: esbuild で束ねて minify / react・react-dom は外部化 / process.env.NODE_ENV = 'production' /
//   import.meta.env.DEV = false(公開 dist と同じく開発時だけの処理を落とす)/ splitting あり。
//   「初期」は入口のチャンク + そこから静的 import でたどれるチャンク、「遅延」は動的 import のチャンク(列フィルターの
//   ポップオーバー / ツールパネル)。gzip は zlib の level 9。
//   束ねる元は構成ごとに 2 通り:
//   - dist: 公開する dist(packages/react/dist + packages/core/dist。core は publishConfig の exports と同じく
//     dist/<サブパス>.js へ解決)。npm の利用者と同じ形で、先に build:lib が要ります(CI はビルドの後に実行)。
//   - src: ソース(packages/*/src)を直接。ビルド不要だが、モジュールの並び順が dist と違うため gzip が ±1KB ほど
//     揺れます(機能の部品を別ファイルへ移しただけで並びが変わる)。dist に入口が無い構成だけに使う(今は無し)。
//   使い方: node scripts/measure-size.mjs           計測して表を出す
//           node scripts/measure-size.mjs --check   上限を超えた構成があれば終了コード 1(CI)。dist がソースより
//                                                   古いときも 1(古い dist の値で通してしまわないため)。/lite の dist の
//                                                   形が崩れたとき(下の checkLiteDistShape)と、React 版の dist が core を
//                                                   決めた形以外で参照したとき(下の checkCoreImportPaths)も 1
//           node scripts/measure-size.mjs --update  上限を「今の値 + 余裕」に書き直す(機能を足して大きくなったとき)
//           node scripts/measure-size.mjs --update=lite,standard   指定した構成の上限だけ書き直す(カンマ区切りで
//                                                   複数可。full の上限はユーザーが決める(今は 112.6KB)ので、ふだんは書き換えない)
//           node scripts/measure-size.mjs --update-docs   文書(サイト・README・API リファレンス)に書いた大きさを、測った値に
//                                                   書き直す(`pnpm run size:docs`)。--check は文書の数字のずれも見る(doc-sizes.mjs)
//   どのディレクトリから実行しても同じ結果になります(esbuild の作業ディレクトリをリポジトリ直下に固定)。
import { build } from 'esbuild';
import { readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { dirname, resolve as resolvePath } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';
import { checkDocSizes, measureDocSizes, updateDocSizes } from './doc-sizes.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BUDGET_PATH = fileURLToPath(new URL('./size-budget.json', import.meta.url));
// --update で上限に足す余裕(KB)。gzip の実装差(Node / zlib の版)で数十バイト揺れる分を吸収します。
const UPDATE_SLACK_KB = 0.5;

// 計測する構成。code は利用側のコードに相当し、packages/react/src から解決します。
const CONFIGS = [
  {
    name: 'full',
    label: 'フル版(SpreadsheetGrid。公開 dist)',
    source: 'dist',
    code: "export { SpreadsheetGrid } from './packages/react/dist/index.js';",
  },
  // 変更(差し込み式 段階 6): /lite の入口(公開 dist)。機能なしは本体だけの大きさで、本体へ機能の静的 import を
  //   戻してしまうと大きくなる(上限で検出)。standard はプリセット standardFeatures を差し込んだ構成。
  {
    name: 'lite',
    label: '/lite 機能なし(createSpreadsheetGrid のみ。公開 dist)',
    source: 'dist',
    code: "import { createSpreadsheetGrid } from './packages/react/dist/lite.js'; export const Grid = createSpreadsheetGrid({ features: {} });",
  },
  {
    name: 'standard',
    label: '/lite + standardFeatures(公開 dist)',
    source: 'dist',
    code: "import { createSpreadsheetGrid, standardFeatures } from './packages/react/dist/lite.js'; export const Grid = createSpreadsheetGrid({ features: standardFeatures });",
  },
  // 追加(後から読む入口 2026-12-17): 入口 /lazy(全部入りと同じ使い方で、使う機能だけを後から読む)。機能を使わない表の
  //   初期 JS。後から読む機能の部品を静的 import へ戻すと大きくなる(下の checkLazyDistShape も見る)。
  {
    name: 'lazy',
    label: '/lazy(SpreadsheetGrid。機能を使わない表。公開 dist)',
    source: 'dist',
    code: "export { SpreadsheetGrid } from './packages/react/dist/lazy.js';",
  },
  // 追加(ことばで絞り込み): 入口 /ai(GridAskBar だけ。グリッド本体は含まない)。/ai を使うと全部入りや /lite に足されるぶん。
  //   本体のモジュールを import して共有チャンクができると、ここが大きくなる(と同時に full の形も変わる)。
  {
    name: 'ai',
    label: '/ai(GridAskBar のみ。公開 dist)',
    source: 'dist',
    code: "export { GridAskBar } from './packages/react/dist/ai.js';",
  },
  // 追加(1.14.0 / エージェントの道具): 入口 /ai の useGridAgentTools(中身は createGridAgentTools)/ registerGridAgentTools だけ
  //   (GridAskBar は含まない)。道具を使うと全部入りや /lite に足されるぶん。Solid 版の /ai も同じ core のモジュールを再公開するので、
  //   React 版だけを測る。
  {
    name: 'ai-agent',
    label: '/ai(useGridAgentTools のみ。公開 dist)',
    source: 'dist',
    code: "export { useGridAgentTools, registerGridAgentTools } from './packages/react/dist/ai.js';",
  },
  // 追加(Solid 版 段階 3-3): Solid 版(packages/solid。公開 dist の「import」条件 = コンパイル済みの JS)。入口は 1 つで、
  //   全部入り・機能なし・standardFeatures を同じ入口から束ねる(使わない機能の部品が消えることも、ここで見る)。
  //   solid-js / @solidjs/web は react と同じく外部化します。
  {
    name: 'solid-full',
    remeasureUnusedLazy: true,
    label: 'Solid 版 全部入り(SpreadsheetGrid。公開 dist)',
    source: 'dist',
    code: "export { SpreadsheetGrid } from './packages/solid/dist/index.js';",
  },
  {
    name: 'solid-lite',
    remeasureUnusedLazy: true,
    label: 'Solid 版 機能なし(createSpreadsheetGrid のみ。公開 dist)',
    source: 'dist',
    code: "import { createSpreadsheetGrid } from './packages/solid/dist/index.js'; export const Grid = createSpreadsheetGrid({ features: {} });",
  },
  {
    name: 'solid-standard',
    remeasureUnusedLazy: true,
    label: 'Solid 版 + standardFeatures(公開 dist)',
    source: 'dist',
    code: "import { createSpreadsheetGrid, standardFeatures } from './packages/solid/dist/index.js'; export const Grid = createSpreadsheetGrid({ features: standardFeatures });",
  },
  // 追加(後から読む入口 段 6): Solid 版の入口 /lazy(全部入りと同じ使い方で、使う機能だけを後から読む)。機能を使わない表の
  //   初期 JS(React 版の lazy と同じ)。後から読む機能の部品を静的 import へ戻すと大きくなる(下の checkSolidLazyDistShape も見る)。
  {
    name: 'solid-lazy',
    remeasureUnusedLazy: true,
    label: 'Solid 版 /lazy(SpreadsheetGrid。機能を使わない表。公開 dist)',
    source: 'dist',
    code: "export { SpreadsheetGrid } from './packages/solid/dist/lazy.js';",
  },
  // 追加(段 3-1): Solid 版の入口 /ai(GridAskBar だけ。React 版の ai と同じ。本体のモジュールを import しない)。
  {
    name: 'solid-ai',
    label: 'Solid 版 /ai(GridAskBar のみ。公開 dist)',
    source: 'dist',
    code: "export { GridAskBar } from './packages/solid/dist/ai.js';",
  },
];

const kb = (bytes) => bytes / 1024;
const gzipBytes = (buf) => gzipSync(buf, { level: 9 }).length;

// dist の構成で、core のサブパス import を core の dist へ解決します(publishConfig の exports の `./internal/*` / `./*` と同じ)。
const CORE_PACKAGE = '@ishibashi0112/spreadsheet-grid-core';
const coreDistPlugin = {
  name: 'core-dist',
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^@ishibashi0112\/spreadsheet-grid-core(\/.*)?$/ }, (resolveArgs) => {
      const subpath = resolveArgs.path.slice(CORE_PACKAGE.length).replace(/^\/internal(?=\/)/, '');
      const file = subpath === '' ? '/index' : subpath === '/testing' ? '/testing/index' : subpath;
      return { path: `${ROOT}packages/core/dist${file}.js` };
    });
  },
};

// dist がソースより古いかを調べます(ビルドし忘れの計測を防ぐ)。パッケージごと(core / react)に、ソースの
//   うちビルドに入るファイル(テスト・テスト用の補助・.md を除く)の最新の更新時刻と dist の入口を比べます。
const isBuildSource = (name) => /\.(ts|tsx|css)$/.test(name) && !/\.test\.tsx?$/.test(name);
// 変更(Solid 版 段階 3-3 のレビュー): ビルドに入らないテストの部品のディレクトリ(Solid 版の src/parity = tsconfig.lib.json の
//   exclude と同じ)は見ない(直しただけで dist が古いと警告していた)。
const TEST_ONLY_DIRS = new Set([`${ROOT}packages/solid/src/parity`]);
const newestMtime = (dir) => {
  let newest = 0;
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = `${dir}/${entry.name}`;
    if (entry.isDirectory()) {
      if (TEST_ONLY_DIRS.has(path)) continue;
      newest = Math.max(newest, newestMtime(path));
    } else if (isBuildSource(entry.name)) {
      newest = Math.max(newest, statSync(path).mtimeMs);
    }
  }
  return newest;
};
// 古いパッケージの名前を返します(dist が無ければ終了)。
const findStaleDists = () => {
  const stale = [];
  for (const pkg of ['core', 'react', 'solid']) {
    let distMtime;
    try {
      // React 版は全部入り(index)と /lite の 2 つのビルドなので、古い方で比べる。
      const entries = pkg === 'react' ? ['index.js', 'lite.js'] : ['index.js'];
      distMtime = Math.min(...entries.map((entry) => statSync(`${ROOT}packages/${pkg}/dist/${entry}`).mtimeMs));
    } catch {
      console.error(`size: packages/${pkg}/dist がありません。先に \`pnpm run build:lib\` を実行してください。`);
      process.exit(1);
    }
    if (newestMtime(`${ROOT}packages/${pkg}/src`) > distMtime) {
      stale.push(pkg);
    }
  }
  return stale;
};

// 追加(差し込み式 段階 6): /lite の dist の形を確かめ、崩れていれば理由を返します。esbuild のこの計測では見えないが、
//   Turbopack(Next.js 16 の既定)と webpack では使わない機能が利用側のバンドルに残る形への戻りを止めます
//   (vite.lite.config.ts の先頭も参照)。
//   1. 入口 dist/lite.js は import / export の文だけ(Turbopack は読み込んだモジュールの import をすべて残すので、
//      入口に中身があると入口が再エクスポートする全機能が残る)。
//   2. 本体(dist/lite/createSpreadsheetGrid.js)から静的 import でたどれるファイルに、機能の部品を定義するファイルが
//      無い(本体が機能のチャンクを import すると、Turbopack では使わなくても残る)。
//   3. プリセット(dist/lite/features/standard.js)は /* @__PURE__ */ 付きの呼び出しで作る(webpack はオブジェクト
//      リテラルを副作用なしと見なさず、standardFeatures を使わなくても 5 機能が残る)。
const LITE_DIST = `${ROOT}packages/react/dist/`;
const IMPORT_STATEMENT = /^import (?:\{([^}]*)\} from )?"([^"]+)";$/;
const EXPORT_STATEMENT = /^export \{([^}]*)\};$/;
const statementLines = (file) =>
  readFileSync(file, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '' && !line.startsWith('//'));
// `a as b, c` → [[a, b], [c, c]]
const parseBindings = (list) =>
  list
    .split(',')
    .map((part) => part.trim())
    .filter((part) => part !== '')
    .map((part) => {
      const [imported, local = imported] = part.split(/\s+as\s+/);
      return [imported, local];
    });
// 相対パスの静的 import の { 解決後のパス, 取り込む名前の対応 } の一覧。
const relativeImports = (file) =>
  statementLines(file)
    .map((line) => IMPORT_STATEMENT.exec(line))
    .filter((match) => match !== null && match[2].startsWith('.'))
    .map((match) => ({ path: resolvePath(dirname(file), match[2]), bindings: parseBindings(match[1] ?? '') }));
// 入口のファイルが import / export の文だけかを確かめ、そうでなければ理由を返します。
const checkBarrelEntry = (fileName) => {
  const entryCode = statementLines(`${LITE_DIST}${fileName}`).filter(
    (line) => !IMPORT_STATEMENT.test(line) && !EXPORT_STATEMENT.test(line),
  );
  return entryCode.length > 0 ? [`dist/${fileName} に再エクスポート以外のコードがあります(先頭: ${entryCode[0].slice(0, 80)})`] : [];
};
// 機能の部品を定義するファイル: dist/lite/features/<名前>.js が <名前>Feature を import して再エクスポートしていれば
//   その import 先、自分で定義していればそのファイル。{ 定義するファイル → <名前>Feature, 名前 → 定義するファイル }。
const FEATURE_DIR = `${LITE_DIST}lite/features/`;
const resolveFeatureDefiningFiles = () => {
  const byFile = new Map();
  const byName = new Map();
  for (const fileName of readdirSync(FEATURE_DIR).filter((name) => name.endsWith('.js') && name !== 'standard.js')) {
    const facade = `${FEATURE_DIR}${fileName}`;
    const name = fileName.slice(0, -'.js'.length);
    const exportName = `${name}Feature`;
    const local = statementLines(facade)
      .map((line) => EXPORT_STATEMENT.exec(line))
      .filter((match) => match !== null)
      .flatMap((match) => parseBindings(match[1]))
      .find(([, exported]) => exported === exportName)?.[0];
    const source = relativeImports(facade).find(({ bindings }) => bindings.some(([, bound]) => bound === local));
    const defining = source ? source.path : facade;
    byFile.set(defining, exportName);
    byName.set(name, defining);
  }
  return { byFile, byName };
};
// file から静的 import でたどれるファイルの集まり。
const staticClosure = (file) => {
  const reachable = new Set();
  const walk = (current) => {
    if (reachable.has(current)) return;
    reachable.add(current);
    for (const { path } of relativeImports(current)) walk(path);
  };
  walk(file);
  return reachable;
};
const checkLiteDistShape = () => {
  const problems = [...checkBarrelEntry('lite.js')];
  const definingFiles = resolveFeatureDefiningFiles().byFile;
  for (const file of staticClosure(`${LITE_DIST}lite/createSpreadsheetGrid.js`)) {
    if (definingFiles.has(file)) {
      problems.push(`/lite の本体が機能の部品(${definingFiles.get(file)})のファイルを静的 import しています`);
    }
  }
  if (!readFileSync(`${FEATURE_DIR}standard.js`, 'utf8').includes('/* @__PURE__ */')) {
    problems.push('dist/lite/features/standard.js の standardFeatures が /* @__PURE__ */ 付きの呼び出しになっていません');
  }
  return problems;
};

// core の後から読むものの名前(/lazy の dist の形の検査が使う)。
const LAZY_FEATURE_NAMES = [
  ...readFileSync(`${ROOT}packages/core/src/logic/lazyFeatures.ts`, 'utf8')
    .match(/export const LAZY_FEATURE_NAMES = \[([^\]]*)\]/)[1]
    .matchAll(/'([A-Za-z]+)'/g),
].map((match) => match[1]);
// 機能ではない基本の部品(core の LazyBasePartName)。部品のファイルの名前は <名前>Part。
const LAZY_BASE_PARTS = ['clipboard', 'cellEditor'];

// 追加(後から読む入口 2026-12-17): /lazy の dist の形を確かめ、崩れていれば理由を返します。
//   1. 入口 dist/lazy.js は import / export の文だけ(/lite と同じ理由。Turbopack は入口の import をすべて残す)。
//   2. 後から読む機能(dist/lite/lazyFeatureLoader.js が import() で読む部品)を定義するファイルが、入口から静的 import で
//      たどれない(たどれると、使わない表でも初期 JS に入る)。
const checkLazyDistShape = () => {
  const problems = [...checkBarrelEntry('lazy.js')];
  const loader = `${LITE_DIST}lite/lazyFeatureLoader.js`;
  const lazyFacades = [...readFileSync(loader, 'utf8').matchAll(/import\(\s*"(\.[^"]+)"\s*\)/g)].map((match) =>
    resolvePath(dirname(loader), match[1]),
  );
  if (lazyFacades.length === 0) {
    problems.push('dist/lite/lazyFeatureLoader.js に import() がありません(機能を後から読む形になっていません)');
  }
  const { byName } = resolveFeatureDefiningFiles();
  const lazyFiles = new Map();
  for (const facade of lazyFacades) {
    const name = facade.slice(FEATURE_DIR.length, -'.js'.length);
    lazyFiles.set(facade, name);
    const defining = byName.get(name);
    if (defining !== undefined) lazyFiles.set(defining, name);
  }
  for (const file of staticClosure(`${LITE_DIST}lazy.js`)) {
    if (lazyFiles.has(file)) {
      problems.push(`/lazy の入口が後から読む機能(${lazyFiles.get(file)}Feature)のファイルを静的 import しています`);
    }
  }
  // 追加(2027-01-01): 基本の部品(コピーと貼り付け・エディタの画面)は、受け渡しのファイル(features/<名前>Part.js)が読む中身
  //   (CellEditorLayer のチャンク・core の clipboardController)も、入口から静的 import でたどれないこと。
  const importsOf = (file) =>
    [...readFileSync(file, 'utf8').matchAll(/(?:from|import)\s*"([^"]+)"/g)].map((match) =>
      match[1].startsWith('.') ? resolvePath(dirname(file), match[1]) : match[1],
    );
  const initialImports = new Set([...staticClosure(`${LITE_DIST}lazy.js`)].flatMap(importsOf));
  for (const name of LAZY_BASE_PARTS) {
    const facade = `${FEATURE_DIR}${name}Part.js`;
    if (!lazyFacades.includes(facade)) {
      problems.push(`/lazy の入口が ${name} の部品(${name}Part)を import() で読んでいません`);
      continue;
    }
    for (const target of importsOf(facade)) {
      if (initialImports.has(target)) {
        problems.push(`/lazy の入口が後から読む部品(${name}Part)の中身(${target.replace(ROOT, '')})を静的 import しています`);
      }
    }
  }
  return problems;
};

// 追加(Solid 版 段階 3-3 のレビュー): Solid 版の 2 つの入口(DOM 向けの dist/index.js と、solid 条件の
//   dist/source/index.jsx)が、列フィルターのポップオーバーとツールパネルを import() で後から読む形かを確かめます。
//   入口から静的 import でたどれるファイルにそのチャンクがあると、初期 JS に入ってしまう(この計測は esbuild で束ね直すので、
//   入口の形が崩れても数字に出ないことがある)。
const SOLID_DIST = `${ROOT}packages/solid/dist/`;
const SOLID_LAZY_CHUNKS = ['ColumnFilterPopover', 'toolPanelViews'];
// 複数行の import / export の文も拾う(esbuild の出力は 1 つの import を複数行に書く)。
const STATIC_RELATIVE_IMPORT = /(?:^|\n)\s*(?:import|export)\s[^;]*?from\s*"(\.[^"]+)"|(?:^|\n)\s*import\s*"(\.[^"]+)"/g;
const DYNAMIC_RELATIVE_IMPORT = /import\(\s*"(\.[^"]+)"\s*\)/g;
const checkSolidDistShape = () => {
  const problems = [];
  for (const entry of ['index.js', 'source/index.jsx']) {
    const entryPath = `${SOLID_DIST}${entry}`;
    const lazyTargets = [...readFileSync(entryPath, 'utf8').matchAll(DYNAMIC_RELATIVE_IMPORT)].map((match) =>
      resolvePath(dirname(entryPath), match[1]),
    );
    for (const name of SOLID_LAZY_CHUNKS) {
      if (!lazyTargets.some((target) => target.split('/').pop().startsWith(`${name}-`))) {
        problems.push(`Solid 版の dist/${entry} が ${name} のチャンクを import() で読んでいません`);
      }
    }
    const reachable = new Set();
    const walk = (file) => {
      if (reachable.has(file)) return;
      reachable.add(file);
      for (const match of readFileSync(file, 'utf8').matchAll(STATIC_RELATIVE_IMPORT)) {
        walk(resolvePath(dirname(file), match[1] ?? match[2]));
      }
    };
    walk(entryPath);
    for (const target of lazyTargets) {
      if (reachable.has(target)) {
        problems.push(`Solid 版の dist/${entry} から後から読むチャンク(${target.slice(SOLID_DIST.length)})へ静的 import でたどれます`);
      }
    }
  }
  // 追加(段 3-1): 入口 /ai は本体とチャンクを共有しない(相対の import が無い)。共有すると全部入りの形が変わり、/ai だけを
  //   使うときにも本体の一部を読む(React 版の src/ai と同じ決まり。src/ai は本体のモジュールを import しない)。
  for (const entry of ['ai.js', 'source/ai.jsx']) {
    const source = readFileSync(`${SOLID_DIST}${entry}`, 'utf8');
    const relative = [...source.matchAll(STATIC_RELATIVE_IMPORT), ...source.matchAll(DYNAMIC_RELATIVE_IMPORT)];
    if (relative.length > 0) {
      problems.push(`Solid 版の dist/${entry} が本体とファイルを共有しています(${relative.map((match) => match[1] ?? match[2]).join(', ')})`);
    }
  }
  return problems;
};

// 追加(後から読む入口 段 6): Solid 版の入口 /lazy の dist の形を確かめ、崩れていれば理由を返します(DOM 向けの dist/lazy.js と、
//   solid 条件の dist/source/lazy.jsx)。
//   1. 入口から静的 import でたどれるファイルが、後から読むもの(core の LAZY_FEATURE_NAMES)と 2 つのポップアップの
//      部品をそれぞれ import() で読む(機能の部品が入口の初期 JS に入っていない)。
//   2. import() で読むファイルが、入口から静的 import でたどれない。
//   3. 全部入り(dist/index.js / dist/source/index.jsx)とファイルを共有しない(/lazy は別のビルド。vite.lazy.config.ts と
//      scripts/build-source.mjs の 2 つ目)。共有すると全部入りの形が変わる。
const checkSolidLazyDistShape = () => {
  const problems = [];
  if (LAZY_FEATURE_NAMES.length === 0) problems.push('core の LAZY_FEATURE_NAMES を読めませんでした');
  for (const [entry, ownDir] of [
    ['lazy.js', 'lazy/'],
    ['source/lazy.jsx', 'source/lazy-chunks/'],
  ]) {
    const entryPath = `${SOLID_DIST}${entry}`;
    const reachable = new Set();
    const walk = (file) => {
      if (reachable.has(file)) return;
      reachable.add(file);
      for (const match of readFileSync(file, 'utf8').matchAll(STATIC_RELATIVE_IMPORT)) {
        walk(resolvePath(dirname(file), match[1] ?? match[2]));
      }
    };
    walk(entryPath);
    const lazyTargets = new Set();
    for (const file of reachable) {
      for (const match of readFileSync(file, 'utf8').matchAll(DYNAMIC_RELATIVE_IMPORT)) {
        lazyTargets.add(resolvePath(dirname(file), match[1]));
      }
    }
    const targetNames = [...lazyTargets].map((target) => target.split('/').pop());
    for (const name of [...LAZY_FEATURE_NAMES, ...SOLID_LAZY_CHUNKS]) {
      const fileName = LAZY_BASE_PARTS.includes(name) ? `${name}Part` : name;
      if (!targetNames.some((file) => file.startsWith(`${fileName}-`))) {
        problems.push(`Solid 版の dist/${entry} が ${name} の部品を import() で読んでいません`);
      }
    }
    for (const target of lazyTargets) {
      if (reachable.has(target)) {
        problems.push(`Solid 版の dist/${entry} から後から読むファイル(${target.slice(SOLID_DIST.length)})へ静的 import でたどれます`);
      }
    }
    for (const file of [...reachable, ...lazyTargets]) {
      if (file !== entryPath && !file.startsWith(`${SOLID_DIST}${ownDir}`)) {
        problems.push(`Solid 版の dist/${entry} が ${ownDir} の外のファイル(${file.slice(SOLID_DIST.length)})を読んでいます(全部入りと共有しない)`);
      }
    }
  }
  return problems;
};

// 追加(semver / 1.0 の準備): React 版の dist(js / cjs / d.ts)が core を参照する形を確かめ、崩れていれば理由を返します
//   (Solid 版の dist(js / jsx / d.ts)も同じ。Solid 版 段階 3-3)。
//   使ってよいのは入口(`…-core`)/ `…-core/testing` / `…-core/internal/<dir>/<module>` だけで、旧サブパス
//   (`…-core/<dir>/<module>`。0.60.0 で非推奨、0.61.0 で exports から消した)が残ると、React 版が壊れます。
//   src の import は eslint の no-restricted-imports で止めていますが、d.ts の `import("…")` は tsc が書くもので、
//   どちらのパスを書くかは core の exports のキーで決まるため(`./*` があった 0.60.0 まではキーの順 = `./internal/*` が前)、ここで dist を見ます。
const CORE_SPECIFIER = /(["'])@ishibashi0112\/spreadsheet-grid-core((?:\/[^"']*)?)\1/g;
const checkCoreImportPaths = () => {
  const problems = new Set();
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const full = `${dir}${name}`;
      if (statSync(full).isDirectory()) {
        walk(`${full}/`);
      } else if (/\.(?:js|jsx|cjs|d\.ts)$/.test(name)) {
        for (const match of readFileSync(full, 'utf8').matchAll(CORE_SPECIFIER)) {
          const subpath = match[2];
          if (subpath !== '' && subpath !== '/testing' && !subpath.startsWith('/internal/')) {
            problems.add(`${full.slice(ROOT.length)} が core を ${match[0]} で参照しています`);
          }
        }
      }
    }
  };
  walk(LITE_DIST);
  // 追加(Solid 版 段階 3-3): Solid 版の dist も同じ形で参照します。
  walk(SOLID_DIST);
  return [...problems];
};

async function measure(config, { splitting = true } = {}) {
  const fromDist = config.source === 'dist';
  const result = await build({
    // metafile の出力パスは作業ディレクトリ基準の相対パスになるため、リポジトリ直下に固定します(下の absolute)。
    absWorkingDir: ROOT,
    stdin: fromDist
      ? { contents: config.code, resolveDir: ROOT, loader: 'js', sourcefile: `size-${config.name}.js` }
      : { contents: config.code, resolveDir: `${ROOT}packages/react/src`, loader: 'tsx', sourcefile: `size-${config.name}.tsx` },
    plugins: fromDist ? [coreDistPlugin] : [],
    bundle: true,
    minify: true,
    format: 'esm',
    splitting,
    write: false,
    metafile: true,
    outdir: `${ROOT}.size-out`,
    jsx: 'automatic',
    external: ['react', 'react-dom', 'react/*', 'react-dom/*', 'solid-js', 'solid-js/*', '@solidjs/web', '@solidjs/web/*'],
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' },
    loader: { '.css': 'empty' },
    logLevel: 'error',
  });
  const outputs = result.metafile.outputs;
  const contentOf = new Map(result.outputFiles.map((file) => [file.path, file.contents]));
  const absolute = (key) => `${ROOT}${key}`;
  // 入口は stdin のチャンク(entryPoint は stdin の sourcefile)。動的 import の先も entryPoint を持つので、最初の
  //   entryPoint では入口を取り違える(/lazy のように import() の多い入口で起きた)。
  const stdinName = fromDist ? `size-${config.name}.js` : `size-${config.name}.tsx`;
  const entryKey = Object.keys(outputs).find((key) => outputs[key].entryPoint === stdinName);
  if (entryKey === undefined) {
    throw new Error(`size: 入口 ${stdinName} の出力が見つかりません`);
  }
  const initial = new Set();
  const walk = (key) => {
    if (initial.has(key)) return;
    initial.add(key);
    for (const imported of outputs[key].imports) {
      if (imported.kind === 'import-statement' && outputs[imported.path]) walk(imported.path);
    }
  };
  walk(entryKey);
  // 追加(2026-12-29): 後から読む機能のうち、alsoLoad の機能(/lazy が裏で読むもの)まで読み終えたときの大きさも数えます。
  //   機能のファイル名は「機能の名前(+ Late か、基本の部品なら Part)(-ハッシュ).js」です。見つからなければ、黙って小さく数えないように止めます。
  for (const name of config.alsoLoad ?? []) {
    const pattern = new RegExp(`/${name}(?:Late|Part)?(?:-[\\w-]+)?\\.js$`);
    const featureKeys = Object.keys(outputs).filter((key) => pattern.test(outputs[key].entryPoint ?? ''));
    if (featureKeys.length === 0) {
      throw new Error(`size: 後から読む機能 ${name} のファイルが見つかりません`);
    }
    featureKeys.forEach(walk);
  }
  const concat = (keys) =>
    Buffer.concat(
      keys.map((key) => {
        const content = contentOf.get(absolute(key));
        // 見つからないまま 0 バイトとして数えると、上限を黙って通してしまうため止めます。
        if (content === undefined) {
          throw new Error(`size: 出力 ${key} の中身が見つかりません(パスの解決がずれています)`);
        }
        return Buffer.from(content);
      }),
    );
  // 遅延分は初期 JS から動的 import でたどれるチャンクだけを数えます。esbuild は使われなくなった動的 import の
  //   チャンク(機能セットに無い遅延部品)も出力するため、出力をすべて数えると読み込まれない分まで入ってしまう。
  const reachable = new Set();
  const walkLazy = (key) => {
    if (reachable.has(key)) return;
    reachable.add(key);
    for (const imported of outputs[key].imports) {
      if ((imported.kind === 'import-statement' || imported.kind === 'dynamic-import') && outputs[imported.path]) {
        walkLazy(imported.path);
      }
    }
  };
  walkLazy(entryKey);
  const initialBuf = concat([...initial]);
  const lazyBuf = concat([...reachable].filter((key) => key.endsWith('.js') && !initial.has(key)));
  // 追加(Solid 版 段階 3-3): 初期 JS から動的 import でたどれるチャンクが無い(遅延分が 0 の)構成で、使われない動的 import の
  //   チャンクが出ているときは、splitting なしで束ね直した値を初期とします(構成の remeasureUnusedLazy。今は Solid 版だけ)。
  //   esbuild はチャンクをファイルの単位で分けるため、読み込まれない遅延部品と共有するファイル(core の文言の表など)を、入口が
  //   使わない部分ごと共有チャンクへ入れ、入口がそれを静的 import する(初期に読まれない分が入る)。Solid 版は入口が 1 つの
  //   ファイルなので、機能なしの構成でも後から読む部品への import() が見えて、約 4KB 多く数えていた(Vite で束ねると起きない)。
  //   splitting なしなら、使われない import() の先は束ねられない。React 版の lite も同じ理由で約 1.2KB 多く数えているが、
  //   これまでの記録と比べられるように測り方を変えていない。
  const hasUnusedLazyChunk = Object.keys(outputs).some((key) => key.endsWith('.js') && !reachable.has(key));
  if (config.remeasureUnusedLazy && splitting && lazyBuf.length === 0 && hasUnusedLazyChunk) {
    return measure(config, { splitting: false });
  }
  return {
    initialMinKB: kb(initialBuf.length),
    initialGzipKB: kb(gzipBytes(initialBuf)),
    lazyGzipKB: lazyBuf.length > 0 ? kb(gzipBytes(lazyBuf)) : 0,
  };
}

// 文書の大きさ(doc-sizes.mjs)も同じ測り方で測ります。
measure.gzipKB = (buf) => kb(gzipBytes(buf));

const argv = process.argv.slice(2);
const args = new Set(argv);
// --update(全部)/ --update=a,b(指定した構成だけ)。
const updateArg = argv.find((arg) => arg === '--update' || arg.startsWith('--update='));
const updateTargets =
  updateArg === undefined ? null : updateArg === '--update' ? CONFIGS.map((config) => config.name) : updateArg.slice('--update='.length).split(',');
if (updateTargets) {
  const unknown = updateTargets.filter((name) => !CONFIGS.some((config) => config.name === name));
  if (unknown.length > 0) {
    console.error(`size: --update の構成名が不明です: ${unknown.join(', ')}`);
    process.exit(1);
  }
}
const budget = JSON.parse(readFileSync(BUDGET_PATH, 'utf8'));
const staleDists = CONFIGS.some((config) => config.source === 'dist') ? findStaleDists() : [];
if (staleDists.length > 0) {
  console.warn(
    `size: 警告 — dist がソースより古いです(${staleDists.join(', ')})。\`pnpm run build:lib\` をやり直すと正しい値になります。`,
  );
}
const rows = [];
for (const config of CONFIGS) {
  rows.push({ config, size: await measure(config), limit: budget.limits?.[config.name]?.initialGzipKB });
}

const fmt = (value) => (value === undefined ? '-' : `${value.toFixed(2)} KB`);
console.log('バンドルサイズ(esbuild / minify / react・solid-js 外部化 / gzip level 9)');
// 日本語は表示幅が揃わないので、説明(label)は最後の列に置きます。
console.log(['config'.padEnd(12), 'init gzip'.padStart(12), 'limit'.padStart(12), 'init min'.padStart(12), 'lazy gzip'.padStart(12), '  説明'].join(''));
for (const { config, size, limit } of rows) {
  console.log(
    [
      config.name.padEnd(12),
      fmt(size.initialGzipKB).padStart(12),
      fmt(limit).padStart(12),
      fmt(size.initialMinKB).padStart(12),
      fmt(size.lazyGzipKB).padStart(12),
      `  ${config.label}`,
    ].join(''),
  );
}

if (updateTargets) {
  const limits = { ...budget.limits };
  for (const { config, size } of rows) {
    if (updateTargets.includes(config.name)) {
      limits[config.name] = { initialGzipKB: Math.ceil((size.initialGzipKB + UPDATE_SLACK_KB) * 10) / 10 };
    }
  }
  writeFileSync(BUDGET_PATH, JSON.stringify({ ...budget, limits }, null, 2));
  console.log(`\n上限を書き直しました(${updateTargets.join(', ')}): ${BUDGET_PATH}`);
}

if (args.has('--update-docs')) {
  if (staleDists.length > 0) {
    console.error('size: dist が古いままでは正しく測れません。`pnpm run build:lib` の後に実行してください。');
    process.exit(1);
  }
  const { changedFiles, unsure, other } = updateDocSizes(await measureDocSizes(measure, rows));
  console.log(`\n文書の大きさを測った値に書き直しました(${changedFiles} ファイルと website/lib/grid-sizes.json)。`);
  for (const place of unsure) {
    console.log(`  手で直してください(どの値か決められない): ${place}`);
  }
  console.log(['  次の値はここでは測れません。大きく変わったときは測り直して、手で直してください。', ...other.map((what) => `  - ${what}`)].join('\n'));
}

if (args.has('--check')) {
  if (staleDists.length > 0) {
    console.error('size: dist が古いままでは正しく測れません。`pnpm run build:lib` の後に実行してください。');
    process.exit(1);
  }
  const liteProblems = checkLiteDistShape();
  if (liteProblems.length > 0) {
    for (const problem of liteProblems) {
      console.error(`size: ${problem}`);
    }
    console.error('/lite の dist の形は vite.lite.config.ts の先頭のコメントを参照してください。');
    process.exit(1);
  }
  const lazyProblems = checkLazyDistShape();
  if (lazyProblems.length > 0) {
    for (const problem of lazyProblems) {
      console.error(`size: ${problem}`);
    }
    console.error('/lazy の dist の形は packages/react/src/lazySpreadsheetGrid.tsx と vite.lite.config.ts を参照してください。');
    process.exit(1);
  }
  const solidShapeProblems = checkSolidDistShape();
  if (solidShapeProblems.length > 0) {
    for (const problem of solidShapeProblems) {
      console.error(`size: ${problem}`);
    }
    console.error('Solid 版の後から読む部品は packages/solid/src/view/lazyPopups.ts と scripts/build-source.mjs(splitting)を参照してください。');
    process.exit(1);
  }
  const solidLazyProblems = checkSolidLazyDistShape();
  if (solidLazyProblems.length > 0) {
    for (const problem of solidLazyProblems) {
      console.error(`size: ${problem}`);
    }
    console.error('Solid 版の /lazy の dist の形は packages/solid/src/lazySpreadsheetGrid.tsx と vite.lazy.config.ts を参照してください。');
    process.exit(1);
  }
  const coreImportProblems = checkCoreImportPaths();
  if (coreImportProblems.length > 0) {
    for (const problem of coreImportProblems) {
      console.error(`size: ${problem}`);
    }
    console.error(
      'React 版と Solid 版の dist は core を入口 / `/testing` / `/internal/*` でだけ参照します。core の exports のキーは `./internal/*` を `./*` より前に置きます(packages/core/package.json)。',
    );
    process.exit(1);
  }
  const over = rows.filter(({ size, limit }) => limit === undefined || size.initialGzipKB > limit);
  if (over.length > 0) {
    for (const { config, size, limit } of over) {
      console.error(
        limit === undefined
          ? `size: 構成 ${config.name} の上限が scripts/size-budget.json にありません`
          : `size: 構成 ${config.name} の初期 JS が上限を超えました(${size.initialGzipKB.toFixed(2)} KB > ${limit} KB)`,
      );
    }
    console.error('意図した増加なら `node scripts/measure-size.mjs --update` で上限を更新し、理由をコミットに書いてください。');
    process.exit(1);
  }
  const docProblems = checkDocSizes(await measureDocSizes(measure, rows));
  if (docProblems.length > 0) {
    for (const problem of docProblems) {
      console.error(`size: ${problem}`);
    }
    console.error('文書(サイト・README・API リファレンス)に書いた大きさは、`pnpm run size:docs` で測った値に書き直せます。');
    process.exit(1);
  }
}