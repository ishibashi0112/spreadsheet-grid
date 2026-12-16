// 同じフレームワークの 2 つの版の速さとメモリを、本番ビルドで交互に比べます(2.0.0 の段 6。ユーザーの依頼
//   「今回の改修で React 版の速さが落ちないこと」。perf-compare.mjs は React 版と Solid 版を比べる方)。
//   1. 100 万行で Ctrl+End / Ctrl+Home(押してから描くまで。中央値)
//   2. 100 万行でセルを編集して確定する(数を打って Enter から描くまで・元に戻す Ctrl+Z から描くまで。中央値と、10 回の JS の時間)
//   3. 列の多い表(?wide=190 = 約 200 列 × 2 万行)で縦に 3000px ずつ 120 回飛ぶ JS の時間(CDP の ScriptDuration)
//   4. 同じ表で横に飛ぶ 60 回と、縦に 120px ずつ 120 回動かす JS の時間
//      (3 と 4 は JS のほかに、スタイルの計算とレイアウトの時間も出す = CDP の RecalcStyleDuration / LayoutDuration。
//      2.0.1 で、Solid 版の縦のスクロールのスタイルの計算が React 版の 2 倍あったのを JS の時間だけでは見落としていた)
//   5. 同じ表のヒープと DOM のノード(GC の後。開いた直後 / スクロールした後 / もう一度同じだけスクロールした後。
//      後の 2 つの差が大きければスクロールのたびにたまっている。2.0.1 で見つけた Solid 版の横のスクロールのメモリの不具合は、
//      開いた直後とスクロールした後の 2 つだけを比べていて見落としていた)
//   準備: 前の版のタグの作業ツリー(git worktree add /tmp/wt-old vX.Y.Z → pnpm install --offline)と今の作業ツリーで、
//   同じハーネスを本番ビルドして配る(README の「版どうしで速さを比べる」)。
//   OLD_BASE=http://127.0.0.1:5191/ NEW_BASE=http://127.0.0.1:5192/ node audit/harness/perf-versions.mjs [回数]
import playwright from 'playwright-core';
import { CHROME } from './pw.mjs';

const { chromium } = playwright;

const BASES = { old: process.env.OLD_BASE ?? 'http://127.0.0.1:5191/', new: process.env.NEW_BASE ?? 'http://127.0.0.1:5192/' };
const RUNS = Number(process.argv[2] ?? 2);
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];

async function open(version, query) {
  const browser = await chromium.launch({
    ...(CHROME ? { executablePath: CHROME } : {}),
    args: ['--js-flags=--expose-gc', '--enable-precise-memory-info'],
  });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await context.newPage();
  await page.goto(`${BASES[version]}?${query}`);
  await page.waitForSelector('.ssg-body-cell', { timeout: 120000 });
  await page.waitForTimeout(1500);
  const cdp = await context.newCDPSession(page);
  await cdp.send('Performance.enable');
  const metrics = async () => Object.fromEntries((await cdp.send('Performance.getMetrics')).metrics.map((m) => [m.name, m.value]));
  return { browser, page, metrics };
}

// 条件が真になった次のフレームまでの時間(押す前に待ち始める)。引数は条件の関数に渡す。
const paintAfter = (page, predicate, arg) =>
  page.evaluate(
    ([source, value]) =>
      new Promise((resolve) => {
        const t0 = performance.now();
        const test = new Function(`return (${source})`)();
        const tick = () => (test(value) ? requestAnimationFrame(() => resolve(Math.round(performance.now() - t0))) : requestAnimationFrame(tick));
        tick();
      }),
    [predicate.toString(), arg],
  );

const scriptMs = (before, after) => Math.round((after.ScriptDuration - before.ScriptDuration) * 1000);

async function ctrlEnd(version) {
  const { browser, page } = await open(version, 's=big');
  await page.locator('.ssg-body-row[data-pane=center] .ssg-body-cell').first().click();
  const end = [];
  const home = [];
  for (let i = 0; i < 8; i++) {
    let waiting = paintAfter(page, () => document.querySelector('.ssg-body-row[data-row-index="999999"]') !== null);
    await page.keyboard.press('Control+End');
    end.push(await waiting);
    await page.waitForTimeout(300);
    waiting = paintAfter(page, () => document.querySelector('.ssg-body-row[data-row-index="999999"]') === null);
    await page.keyboard.press('Control+Home');
    home.push(await waiting);
    await page.waitForTimeout(300);
  }
  await browser.close();
  return { end: median(end), home: median(home) };
}

async function edits(version) {
  const { browser, page, metrics } = await open(version, 's=big');
  const commit = [];
  const undo = [];
  const before = await metrics();
  for (let row = 0; row < 10; row++) {
    const selector = `.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="qty"]`;
    await page.locator(selector).first().click();
    await page.waitForTimeout(150);
    await page.keyboard.type('4321');
    await page.waitForTimeout(150);
    let waiting = paintAfter(page, (sel) => document.querySelector(sel)?.textContent?.trim() === '4,321', selector);
    await page.keyboard.press('Enter');
    commit.push(await waiting);
    await page.waitForTimeout(300);
    waiting = paintAfter(page, (sel) => document.querySelector(sel)?.textContent?.trim() !== '4,321', selector);
    await page.keyboard.press('Control+z');
    undo.push(await waiting);
    await page.waitForTimeout(300);
  }
  const after = await metrics();
  await browser.close();
  return { commit: median(commit), undo: median(undo), scriptMs: scriptMs(before, after) };
}

async function scrolls(version) {
  const { browser, page, metrics } = await open(version, 's=basic&n=20000&wide=190');
  const run = async (step) => {
    const before = await metrics();
    await page.evaluate(step);
    const after = await metrics();
    return {
      script: scriptMs(before, after),
      style: Math.round((after.RecalcStyleDuration - before.RecalcStyleDuration) * 1000),
      layout: Math.round((after.LayoutDuration - before.LayoutDuration) * 1000),
    };
  };
  const vertical = await run(async () => {
    const element = document.querySelector('.ssg-scroll-container');
    for (let i = 1; i <= 120; i++) {
      element.scrollTop = (i % 2 ? 1 : 2) * 3000 * ((i % 7) + 1);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
  });
  const horizontal = await run(async () => {
    const element = document.querySelector('.ssg-scroll-container');
    element.scrollTop = 0;
    for (let i = 1; i <= 60; i++) {
      element.scrollLeft = (i % 2 ? 1 : 3) * 1500 * ((i % 5) + 1);
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
  });
  const small = await run(async () => {
    const element = document.querySelector('.ssg-scroll-container');
    element.scrollLeft = 0;
    element.scrollTop = 0;
    for (let i = 1; i <= 120; i++) {
      element.scrollTop += 120;
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    }
  });
  await browser.close();
  return { vertical, horizontal, small };
}

async function memory(version) {
  const { browser, page, metrics } = await open(version, 's=basic&n=20000&wide=190');
  const sample = async () => {
    await page.evaluate(() => {
      window.gc();
      window.gc();
    });
    const m = await metrics();
    return { heapMB: Math.round((await page.evaluate(() => performance.memory.usedJSHeapSize)) / 1e5) / 10, nodes: m.Nodes };
  };
  const load = await sample();
  await page.mouse.move(700, 300);
  const scrollAround = async () => {
    for (let k = 0; k < 3; k++) {
      for (let i = 0; i < 10; i++) {
        await page.mouse.wheel(0, 400);
        await page.waitForTimeout(50);
      }
      for (let i = 0; i < 5; i++) {
        await page.mouse.wheel(300, 0);
        await page.waitForTimeout(50);
      }
      await page.waitForTimeout(400);
    }
  };
  await scrollAround();
  const scrolled = await sample();
  // 同じだけ戻る向きにもう一度(行き来するたびにたまるものを見る)。
  for (let k = 0; k < 3; k++) {
    for (let i = 0; i < 10; i++) {
      await page.mouse.wheel(0, -400);
      await page.waitForTimeout(50);
    }
    for (let i = 0; i < 5; i++) {
      await page.mouse.wheel(-300, 0);
      await page.waitForTimeout(50);
    }
    await page.waitForTimeout(400);
  }
  await scrollAround();
  const scrolledAgain = await sample();
  await browser.close();
  return { load, scrolled, scrolledAgain };
}

// PERF_ONLY=edits,scrolls のように、測るものを選べる(既定はすべて)。
const ONLY = process.env.PERF_ONLY?.split(',');
for (const [key, name, fn] of [
  ['ctrlEnd', 'Ctrl+End / Ctrl+Home(100 万行、ms)', ctrlEnd],
  ['edits', '編集の確定と元に戻す(100 万行、ms。scriptMs は 10 回の JS)', edits],
  ['scrolls', 'スクロール(約 200 列、ms。縦に飛ぶ 120 回 / 横に飛ぶ 60 回 / 120px ずつ 120 回の JS・スタイルの計算・レイアウト)', scrolls],
  ['memory', 'メモリ(約 200 列。開いた直後 / スクロールした後 / 行き来してもう一度スクロールした後)', memory],
]) {
  if (ONLY && !ONLY.includes(key)) continue;
  console.log(`== ${name}`);
  for (let run = 0; run < RUNS; run++) {
    for (const version of run % 2 ? ['old', 'new'] : ['new', 'old']) {
      console.log(version.padEnd(4), JSON.stringify(await fn(version)));
    }
  }
}