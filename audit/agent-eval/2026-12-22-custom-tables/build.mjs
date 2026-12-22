// 確かめのページ(カスタムした表)を 1 つの HTML にまとめる(React・表のライブラリの dist・公式の SDK・CSS を中に入れる)。
//   node audit/agent-eval/2026-12-22-custom-tables/build.mjs <出力の HTML のパス>
// 先に `vp run build:lib`(表の dist)と、SDK を入れた node_modules(既定 /tmp/aedeps/node_modules。
// 環境変数 SDK_NODE_MODULES で変えられる)が要る: npm install --prefix /tmp/aedeps @anthropic-ai/sdk@1.23.0
import { execSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const here = dirname(fileURLToPath(import.meta.url));
const repo = resolve(here, '../../..');
const reactDist = join(repo, 'packages/react/dist');
const sdkModules = process.env.SDK_NODE_MODULES ?? '/tmp/aedeps/node_modules';
const out = process.argv[2] ?? join(here, 'agent-eval.html');

const sdkVersion = JSON.parse(readFileSync(join(sdkModules, '@anthropic-ai/sdk/package.json'), 'utf8')).version;
const commit = execSync('git rev-parse --short HEAD', { cwd: repo }).toString().trim();
const libVersion = JSON.parse(readFileSync(join(repo, 'packages/react/package.json'), 'utf8')).version;
const buildInfo = `spreadsheet-grid ${libVersion} + 2.6.0 の作業ブランチ (${commit}) / @anthropic-ai/sdk ${sdkVersion} / ${new Date().toISOString().slice(0, 10)}`;

const libPlugin = {
  name: 'spreadsheet-grid-dist',
  setup(build) {
    build.onResolve({ filter: /^@ishibashi0112\/spreadsheet-grid$/ }, () => ({ path: join(reactDist, 'index.js') }));
    build.onResolve({ filter: /^@ishibashi0112\/spreadsheet-grid\/ai$/ }, () => ({ path: join(reactDist, 'ai.js') }));
  },
};

const result = await esbuild.build({
  entryPoints: [join(here, 'src/main.tsx')],
  bundle: true,
  write: false,
  format: 'iife',
  platform: 'browser',
  target: 'es2022',
  minify: true,
  jsx: 'automatic',
  legalComments: 'none',
  nodePaths: [sdkModules, join(repo, 'node_modules')],
  plugins: [libPlugin],
  define: {
    'process.env.NODE_ENV': '"production"',
    __BUILD_INFO__: JSON.stringify(buildInfo),
  },
  logLevel: 'warning',
});

const js = result.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const gridCss = readFileSync(join(reactDist, 'style.css'), 'utf8').replace(/<\/style/gi, '<\\/style');
const pageCss = readFileSync(join(here, '../2026-12-20/src/page.css'), 'utf8');
const html = `<!doctype html>
<html lang="ja">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>カスタムした表と AI の確かめ</title>
<style>${gridCss}</style>
<style>${pageCss}</style>
</head>
<body>
<div id="root"></div>
<script>${js}</script>
</body>
</html>`;
writeFileSync(out, html);
console.log(`${out} ${(html.length / 1024).toFixed(0)}KB (${buildInfo})`);