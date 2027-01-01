// 使い方: node build.mjs <react|solid> <出力先> [app-react.jsx / app-solid.js のあるフォルダ](先にルートで `vp run build:lib`)。公開する dist を本番の形で束ねる。
import { cpSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../..');
const { build } = createRequire(`${ROOT}/`)('esbuild');
const [, , framework, out, app = HERE] = process.argv;
const own = `${ROOT}/packages/${framework}`;

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const { metafile } = await build({
  entryPoints: { entry: `${resolve(app)}/app-${framework}.${framework === 'react' ? 'jsx' : 'js'}` },
  bundle: true, minify: true, format: 'esm', splitting: true, metafile: true, outdir: out, jsx: 'automatic', logLevel: 'error',
  define: { 'process.env.NODE_ENV': '"production"' },
  nodePaths: [`${own}/node_modules`, `${ROOT}/node_modules`],
  plugins: [{
    name: 'dist',
    setup(b) {
      b.onResolve({ filter: /^@ishibashi0112\/spreadsheet-grid(-solid)?\/lazy$/ }, () => ({ path: `${own}/dist/lazy.js` }));
      b.onResolve({ filter: /^@ishibashi0112\/spreadsheet-grid-core/ }, ({ path }) => ({
        path: `${ROOT}/packages/core/dist${path.replace(/^@ishibashi0112\/spreadsheet-grid-core/, '').replace(/^\/internal(?=\/)/, '') || '/index'}.js`,
      }));
    },
  }],
});
// 最初に読むファイルの一覧(確かめの台本が「後から読むファイル」を止めるのに使う)。
const outputs = new Map(Object.entries(metafile.outputs).map(([path, info]) => [path.split('/').pop(), info]));
const first = new Set();
const walk = (name) => {
  if (first.has(name)) return;
  first.add(name);
  for (const item of outputs.get(name).imports) if (item.kind === 'import-statement' && !item.external) walk(item.path.split('/').pop());
};
walk('entry.js');
writeFileSync(`${out}/first.json`, JSON.stringify([...first]));
cpSync(`${own}/dist/style.css`, `${out}/style.css`);
writeFileSync(`${out}/index.html`, '<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><link rel="stylesheet" href="style.css"><style>section{margin:8px}</style><div id="root"></div><script type="module" src="entry.js"></script>');