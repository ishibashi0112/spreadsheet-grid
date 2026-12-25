// 保存の応答 / 通知(別タスク)で applyRows・setCellValues → 描画の前に人のキー(別タスク)。間隔ごとの消失数
import { open, sleep } from './lib.mjs'; const mode = process.argv[2] ?? 'state';
const { browser, page, errs } = await open('/items?manual&mode=' + mode); await page.waitForSelector('[data-row-key="I3"]'); await sleep(300);
const out = await page.evaluate(async () => { const Z = (ms) => new Promise((r) => setTimeout(r, ms));
 const init = () => Array.from({ length: 6 }, (_, i) => ({ id: 'I' + i, name: '品' + i, qty: i, price: 100 + i, memo: '', rev: 0 })); const res = {};
 for (const kind of ['saved', 'set']) for (const gap of ['same', 'micro', 'mc', 0, 4, 16]) { let lost = 0; for (let k = 0; k < 15; k++) {
  grid.applyRows(init(), { undoable: false }); await Z(30); grid.markChangesSaved(); grid.focus(); grid.setActiveCell({ row: 3, col: 1 }); await Z(30);
  const key = () => document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Delete', bubbles: true, cancelable: true }));
  await new Promise((done) => setTimeout(() => { if (kind === 'saved') grid.applyRows((p) => p.map((r) => r.id === 'I5' ? { ...r, memo: 'srv' } : r), { asSaved: true }); else grid.setCellValues([{ rowKey: 'I5', columnKey: 'memo', value: 'srv' }]);
   const go = () => { key(); done(); }; if (gap === 'same') go(); else if (gap === 'micro') queueMicrotask(go); else if (gap === 'mc') { const c = new MessageChannel(); c.port1.onmessage = go; c.port2.postMessage(0); } else setTimeout(go, gap); }, 0));
  await Z(60); if (grid.getRow('I5').memo !== 'srv') lost++; } res[kind + ' ' + gap] = lost + '/15'; } return res; });
console.log(mode, JSON.stringify(out), errs.slice(0, 2)); await browser.close();