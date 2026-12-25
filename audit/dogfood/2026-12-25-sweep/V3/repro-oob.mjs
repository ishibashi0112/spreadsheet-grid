// 行が減って、開いている画面の行番号が範囲の外になる: メモの画面 / フィルのボタン / 検索と置換
import { launch, BASE, doOp } from './run.mjs';
const { browser, context } = await launch();
const open = async (cfg) => { const page = await context.newPage(); const errs = []; page.on('pageerror', (e) => errs.push(e.message)); await page.goto(`${BASE}?cfg=${encodeURIComponent(JSON.stringify(cfg))}`); await page.waitForFunction(() => window.__ready === true && window.__v3.grid()); await page.waitForTimeout(200); return { page, errs }; };
const only = process.argv[2];
if (!only || only === 'note') for (const [label, how] of [['2 行減る(最後の行のメモ)', () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 3)); }], ['読み直しで空', () => window.__v3.host.setRows([])], ['絞り込み', () => window.__v3.grid().applyState({ filters: { globalText: '名前1', columnFilters: {} } })], ['先頭の行が消える(範囲の中でずれる)', () => { const v = window.__v3; v.host.setRows([...v.rows().slice(1), { ...v.rows()[0], id: 77 }]); }]]) {
  const { page, errs } = await open({ rows: 5, notes: true });
  await page.evaluate(() => window.__v3.grid().openCellNote(4, 1));
  await page.waitForSelector('textarea');
  await page.keyboard.type('memo');
  await page.evaluate(how); await page.waitForTimeout(400);
  console.log('メモ', label, '| 画面が残っている:', await page.evaluate(() => document.querySelector('.ssg-note-editor') !== null), '| 保存されたメモ:', await page.evaluate(() => JSON.stringify(window.__v3.host.getNotes())), '|', errs.join(' / ') || '例外なし');
  await page.close();
}
if (!only || only === 'fill') {
  const { page, errs } = await open({ rows: 5, fill: true });
  await page.evaluate(() => window.__v3.grid().selectCell(3, 2)); await page.waitForTimeout(100);
  console.log(JSON.stringify(await doOp(page, { op: 'fillDrag', c: 0.99, d: 0.2 })));
  await page.waitForTimeout(200);
  console.log(await page.evaluate(() => [...document.querySelectorAll('[class*=fill]')].map((e) => e.className)));
  await page.evaluate(() => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 3)); }); await page.waitForTimeout(200);
  console.log(await page.evaluate(() => [...document.querySelectorAll('[class*=fill]')].map((e) => e.className)), errs);
  await page.close();
}
if (!only || only === 'find') {
  const { page, errs } = await open({ rows: 5, find: true });
  await page.evaluate(() => window.__v3.grid().openFind({ query: '名前', replace: true })); await page.waitForTimeout(300);
  await page.evaluate(() => { const g = window.__v3.grid(); g.findPrev(); }); await page.waitForTimeout(100);
  const r = await page.evaluate(async () => { const v = window.__v3; v.host.setRows(v.rows().slice(0, 3)); const o = []; for (let i = 0; i < 6; i += 1) { try { o.push(JSON.stringify(v.grid().replaceNext('z'))); } catch (e) { o.push(e.message); } await (i % 2 ? new Promise((r) => setTimeout(r)) : Promise.resolve()); } return o; });
  await page.waitForTimeout(300);
  console.log('検索', r, errs, await page.evaluate(() => window.__v3.rows().map((x) => x.name).join()));
}
await browser.close();