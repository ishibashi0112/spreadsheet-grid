// 追加(2.12.0 の遅れの直し 2027-01-01): 公開前に、npm の前の版と今の版の速さを比べます(ユーザーの OK 2027-01-01)。
//   きっかけ: 2.12.0 で、Solid 版の列の多い表(約 200 列)を縦に大きく動かすときの JS が約 2 倍になったのに、公開の前に気づけなかった
//   (docs/audits/2027-01-01-solid-scroll/README.md)。
//   使い方: node scripts/check-speed.mjs                今の packages/*/dist を作り直し、npm の同じ版番号(= 公開済みの今の版)と比べる
//           node scripts/check-speed.mjs --base=2.11.0  比べる前の版を選ぶ(少しずつ遅くなっていないかを、離れた版と比べて見る)
//           node scripts/check-speed.mjs --base=2.11.0 --new=2.12.0   npm の版どうしを比べる(この台本が遅れを見つけるかの確かめ)
//           --accept="理由"    遅くなったのを承知で記録する(理由は scripts/speed-check.json に残る)
//           --no-build          dist を作り直さない
//   見るもの(React 版と Solid 版のそれぞれ。20,000 行 × 約 200 列の表を本番のビルドで描く):
//     - 場面ごとの時間 = CDP の ScriptDuration + RecalcStyleDuration + LayoutDuration。2 つの版を交互に測り、回ごとの比の中央値で比べる。
//       TIME_LIMIT を超えた場面があれば回を足して測り直し、それでも超えたら落とす(マシンの混み具合で 1 割ほど揺れるため)。
//     - 場面ごとの DOM の書き換えの数(属性・文字・要素の出し入れ)。時間と違って揺れない。WRITE_LIMIT を超えたら落とす。
//   CI には入れない: 共有のマシンでは時間の揺れが大きく、DOM の書き換えが増えるのが正しい変更(属性を足す等)もあるため。代わりに、結果を
//     scripts/speed-check.json に書き(公開済みの今の版と比べたときだけ)、bump-version.mjs が「今のソースを、公開済みの今の版と比べた記録」が無ければ版上げを止める。
//   React / Solid の実行時は、どちらの版もこのリポジトリに入っている版を使う(ライブラリの差だけを見るため)。
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import playwright from 'playwright-core';
import { SPEED_RECORD_PATH, readSourceTrees } from './speed-record.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCOPE = '@ishibashi0112/spreadsheet-grid';
const PACKAGES = { core: `${SCOPE}-core`, react: SCOPE, solid: `${SCOPE}-solid` };
const ROUNDS = 3;
const EXTRA_ROUNDS = 3;
const TIME_LIMIT = 1.25;
const WRITE_LIMIT = 1.25;

const option = (name) => process.argv.find((arg) => arg.startsWith(`--${name}=`))?.slice(name.length + 3);
const current = JSON.parse(readFileSync(join(ROOT, 'packages/core/package.json'), 'utf8')).version;
const base = option('base') ?? current;
const published = option('new');
const accepted = option('accept');
const run = (command, args, options) => execFileSync(command, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...options });

const work = mkdtempSync(join(tmpdir(), 'ssg-speed-'));
// npm の版を取り出して、パッケージごとの dist の場所を返す。
const fetchVersion = (version) => {
  const dists = {};
  for (const [key, name] of Object.entries(PACKAGES)) {
    const dir = join(work, version, key);
    mkdirSync(dir, { recursive: true });
    const [{ filename }] = JSON.parse(run('npm', ['pack', `${name}@${version}`, '--json', '--pack-destination', dir], { cwd: work }));
    run('tar', ['-xzf', join(dir, filename), '-C', dir]);
    dists[key] = join(dir, 'package/dist');
  }
  return dists;
};
const localDists = () => Object.fromEntries(Object.keys(PACKAGES).map((key) => [key, join(ROOT, 'packages', key, 'dist')]));

// 表の中身(2 つのフレームワークで同じ)。文字だけの列に、飾りのある列(チェックボックス・検査・クラス)と左右の固定列を混ぜる。
const TABLE = `
const columns = [
  { key: 'name', title: '品名', width: 140, pinned: 'left', editable: true },
  { key: 'done', title: '済み', width: 60, editable: true, editor: { type: 'checkbox' } },
  { key: 'qty', title: '数', width: 90, editable: true, editor: { type: 'number', min: 0 } },
  { key: 'state', title: '状態', width: 100, cellClassName: ({ value }) => (value === '停止' ? 'stopped' : undefined) },
  ...Array.from({ length: 190 }, (_, i) => ({ key: 'w' + i, title: '列 ' + i, width: 84, align: 'right', getValue: (row) => (row.id * (i + 7)) % 1000 })),
  { key: 'note', title: 'メモ', width: 120, pinned: 'right', editable: true },
];
const initialRows = Array.from({ length: 20000 }, (_, id) => ({
  id, name: '品目 ' + id, done: id % 3 === 0, qty: (id * 37) % 500, state: id % 5 === 0 ? '停止' : '稼働', note: '',
}));
const shared = { columns, rowKeyGetter: (row) => row.id, height: 760 };
`;
const APPS = {
  react: `
import { createElement, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid } from '${PACKAGES.react}';
${TABLE}
const App = () => {
  const [rows, setRows] = useState(initialRows);
  return createElement(SpreadsheetGrid, { ...shared, rows, onRowsChange: setRows, ref: (handle) => { window.grid = handle; } });
};
createRoot(document.getElementById('root')).render(createElement(App));`,
  solid: `
import { createSignal } from 'solid-js';
import { createComponent, render } from '@solidjs/web';
import { SpreadsheetGrid } from '${PACKAGES.solid}';
${TABLE}
render(() => {
  const [rows, setRows] = createSignal(initialRows);
  return createComponent(SpreadsheetGrid, {
    ...shared, get rows() { return rows(); }, onRowsChange: (next) => setRows(() => next), ref: (handle) => { window.grid = handle; },
  });
}, document.getElementById('root'));`,
};

const bundle = async (framework, dists) => {
  const result = await build({
    stdin: { contents: APPS[framework], resolveDir: join(ROOT, 'packages', framework), loader: 'js' },
    bundle: true,
    minify: true,
    format: 'iife',
    platform: 'browser',
    write: false,
    outdir: '/out',
    logLevel: 'error',
    define: { 'process.env.NODE_ENV': '"production"', 'import.meta.env.DEV': 'false' },
    plugins: [
      {
        name: 'grid-dist',
        setup(pluginBuild) {
          pluginBuild.onResolve({ filter: /^@ishibashi0112\/spreadsheet-grid/ }, ({ path }) => {
            if (path === PACKAGES.react) return { path: join(dists.react, 'index.js') };
            if (path === PACKAGES.solid) return { path: join(dists.solid, 'index.js') };
            const subpath = path.slice(PACKAGES.core.length).replace(/^\/internal(?=\/)/, '');
            return { path: join(dists.core, `${subpath === '' ? '/index' : subpath}.js`) };
          });
          // npm から取り出した dist は node_modules の外なので、React / Solid はこのリポジトリのものへ。
          pluginBuild.onResolve({ filter: /^(react|react-dom|solid-js|@solidjs\/web)(\/.*)?$/ }, ({ path, pluginData, kind }) =>
            pluginData === 'again'
              ? undefined
              : pluginBuild.resolve(path, { kind, resolveDir: join(ROOT, 'packages', framework), pluginData: 'again' }),
          );
        },
      },
    ],
  });
  return result.outputFiles.find((file) => file.path.endsWith('.js')).text;
};

// 場面。ページの中で動かす関数で、どれも決まった回数だけ動かす。
const SCENES = [
  {
    name: '縦の大きな移動',
    run: async () => {
      const scroller = document.querySelector('.ssg-scroll-container');
      for (let i = 1; i <= 30; i += 1) {
        scroller.scrollTop = (i % 2 ? 1 : 2) * 3000 * ((i % 7) + 1);
        await window.nextPaint();
      }
    },
  },
  {
    name: '縦に少しずつ',
    run: async () => {
      const scroller = document.querySelector('.ssg-scroll-container');
      for (let i = 1; i <= 60; i += 1) {
        scroller.scrollTop += 120;
        await window.nextPaint();
      }
    },
  },
  {
    name: '横の大きな移動',
    run: async () => {
      const scroller = document.querySelector('.ssg-scroll-container');
      for (let i = 1; i <= 14; i += 1) {
        scroller.scrollLeft = (i % 2 ? 1 : 2) * 1500 * ((i % 4) + 1);
        await window.nextPaint();
      }
    },
  },
  {
    name: 'アクティブセルの移動',
    run: async () => {
      for (let i = 0; i < 40; i += 1) {
        window.grid.setActiveCell({ row: 10 + i, col: 1 + (i % 8) });
        await window.nextPaint();
      }
    },
  },
  {
    name: 'セルの書き込み',
    run: async () => {
      for (let i = 0; i < 20; i += 1) {
        window.grid.setCellValues([{ rowKey: 20 + i, columnKey: 'qty', value: i }]);
        await window.nextPaint();
      }
    },
  },
  {
    name: '並べ替え',
    run: async () => {
      for (let i = 0; i < 4; i += 1) {
        window.grid.applyState({ sort: [{ columnKey: i % 4 < 2 ? 'qty' : 'name', direction: i % 2 ? 'asc' : 'desc' }] });
        await window.nextPaint();
      }
    },
  },
];

const { chromium } = playwright;
const openPage = async (browser, url) => {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  page.on('pageerror', (error) => {
    throw error;
  });
  await page.goto(url);
  await page.waitForSelector('.ssg-body-cell', { timeout: 30000 });
  await page.evaluate(() => {
    window.nextPaint = () => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.waitForTimeout(600);
  return { context, page };
};
// 1 回ぶん: 場面を順に動かし、場面ごとの時間(ms)を返す。
const measureTimes = async (browser, url) => {
  const { context, page } = await openPage(browser, url);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const read = async () => {
    const { metrics } = await cdp.send('Performance.getMetrics');
    const value = (name) => metrics.find((metric) => metric.name === name).value;
    return (value('ScriptDuration') + value('RecalcStyleDuration') + value('LayoutDuration')) * 1000;
  };
  const times = [];
  for (const scene of SCENES) {
    const before = await read();
    await page.evaluate(scene.run);
    times.push((await read()) - before);
    // スクロールが止まった後の処理を、次の場面に数えない。
    await page.waitForTimeout(300);
  }
  await context.close();
  return times;
};
const measureWrites = async (browser, url) => {
  const { context, page } = await openPage(browser, url);
  const counts = [];
  for (const scene of SCENES) {
    await page.evaluate(() => {
      window.writes = {};
      window.observer = new MutationObserver((records) => {
        for (const record of records) {
          const name = record.type === 'attributes' ? record.attributeName : record.type;
          window.writes[name] = (window.writes[name] ?? 0) + 1;
        }
      });
      window.observer.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true });
    });
    await page.evaluate(scene.run);
    counts.push(
      await page.evaluate(() => {
        window.observer.disconnect();
        return window.writes;
      }),
    );
    await page.waitForTimeout(300);
  }
  await context.close();
  return counts;
};

const median = (values) => {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length >> 1;
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};
const sum = (counts) => Object.values(counts).reduce((total, count) => total + count, 0);

const main = async () => {
  if (published === undefined && !process.argv.includes('--no-build')) {
    console.log('speed: packages/*/dist を作り直しています…');
    run('pnpm', ['run', 'build:lib'], { cwd: ROOT });
  }
  const trees = published === undefined ? readSourceTrees(ROOT) : null;
  const versions = { old: fetchVersion(base), new: published === undefined ? localDists() : fetchVersion(published) };
  const files = new Map();
  for (const [side, dists] of Object.entries(versions)) {
    const css = readFileSync(join(dists.react, 'style.css'), 'utf8');
    for (const framework of Object.keys(APPS)) {
      const page = `/${side}-${framework}`;
      files.set(page, [
        'text/html; charset=utf-8',
        `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><style>${css}</style><div id="root"></div><script src="${page}.js"></script>`,
      ]);
      files.set(`${page}.js`, ['text/javascript; charset=utf-8', await bundle(framework, dists)]);
    }
  }
  const server = createServer((request, response) => {
    const file = files.get(request.url);
    response.writeHead(file ? 200 : 404, { 'content-type': file?.[0] ?? 'text/plain' }).end(file?.[1]);
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${server.address().port}`;
  // クラウド環境の Chromium のパスはハーネスと同じ決め方(audit/harness/pw.mjs)。
  const { CHROME } = await import(pathToFileURL(join(ROOT, 'audit/harness/pw.mjs')).href);
  const browser = await chromium.launch({
    ...(CHROME ? { executablePath: CHROME } : {}),
    // 画面の更新を待つ時間をなくす(動かす量と仕事は同じまま、確認が早く終わる)。
    args: ['--disable-frame-rate-limit', '--disable-gpu-vsync'],
  });
  const results = [];
  try {
    for (const framework of Object.keys(APPS)) {
      const times = { old: [], new: [] };
      const measureRounds = async (count) => {
        for (let round = 0; round < count; round += 1) {
          // 先に測る側を回ごとに入れ替える。
          for (const side of times.old.length % 2 ? ['new', 'old'] : ['old', 'new']) {
            times[side].push(await measureTimes(browser, `${origin}/${side}-${framework}`));
          }
        }
      };
      const ratioOf = (index) => median(times.new.map((values, round) => values[index] / times.old[round][index]));
      await measureRounds(ROUNDS);
      if (SCENES.some((_, index) => ratioOf(index) > TIME_LIMIT)) {
        console.log(`speed: ${framework} に遅い場面があるので、回を足して測り直しています…`);
        await measureRounds(EXTRA_ROUNDS);
      }
      // 書き換えの数は混み具合で変わらないので、2 つの版を同時に数える。
      const [oldCounts, newCounts] = await Promise.all(
        ['old', 'new'].map((side) => measureWrites(browser, `${origin}/${side}-${framework}`)),
      );
      const writes = { old: oldCounts, new: newCounts };
      SCENES.forEach((scene, index) => {
        const oldWrites = sum(writes.old[index]);
        const newWrites = sum(writes.new[index]);
        const time = ratioOf(index);
        const write = newWrites / Math.max(oldWrites, 1);
        const grown = Object.entries(writes.new[index])
          .map(([name, count]) => [name, count - (writes.old[index][name] ?? 0)])
          .filter(([, more]) => more > oldWrites * 0.05)
          .sort((a, b) => b[1] - a[1])
          .map(([name, more]) => `${name} +${more}`);
        results.push({
          framework,
          scene: scene.name,
          oldMs: Math.round(median(times.old.map((values) => values[index]))),
          newMs: Math.round(median(times.new.map((values) => values[index]))),
          timeRatio: Number(time.toFixed(2)),
          oldWrites,
          newWrites,
          slow: time > TIME_LIMIT || write > WRITE_LIMIT,
          ...(grown.length > 0 ? { grown } : {}),
        });
      });
    }
  } finally {
    await browser.close();
    server.close();
  }
  const label = published ?? '今のソース';
  console.log(`\n${base}(前)と ${label}(今)の速さ。20,000 行 × 約 200 列、本番のビルド、Chromium`);
  for (const r of results) {
    console.log(
      `${r.slow ? 'NG' : 'ok'}  ${r.framework.padEnd(5)}  ${r.scene}: ${r.oldMs} → ${r.newMs}ms(×${r.timeRatio})、DOM の書き換え ${r.oldWrites} → ${r.newWrites}${r.grown ? `(${r.grown.join(' / ')})` : ''}`,
    );
  }
  const slow = results.filter((r) => r.slow);
  const passed = slow.length === 0 || accepted !== undefined;
  if (slow.length > 0) {
    console.log(
      `\nspeed: 前の版より遅い場面が ${slow.length} 件あります(時間は ×${TIME_LIMIT}、DOM の書き換えは ×${WRITE_LIMIT} まで)。` +
        (accepted === undefined ? '直すか、承知のうえなら --accept="理由" を付けてもう一度実行してください。' : `理由を付けて記録します: ${accepted}`),
    );
  }
  if (published === undefined && base === current && passed) {
    if (trees === null) {
      console.log('speed: packages/*/src にコミットしていない変更があるので、記録は書きませんでした(コミットしてからもう一度)。');
    } else {
      const record = { base, date: new Date().toISOString().slice(0, 10), sources: trees, ...(accepted ? { accepted } : {}), results };
      writeFileSync(join(ROOT, SPEED_RECORD_PATH), JSON.stringify(record, null, 2));
      console.log(`speed: ${SPEED_RECORD_PATH} に記録しました(コミットしてください。版上げのときに確かめます)。`);
    }
  }
  return passed ? 0 : 1;
};

let code = 1;
try {
  code = await main();
} finally {
  rmSync(work, { recursive: true, force: true });
}
process.exit(code);