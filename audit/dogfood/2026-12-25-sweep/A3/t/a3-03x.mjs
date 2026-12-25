// 編集を親が描くまでの間に、保存の応答を applyRows(asSaved) で取り込むと、編集が未保存から消えるか
import { open, api, sleep } from './lib.mjs';
for (const [mode, gap] of [['trans', 0], ['trans', 2], ['state', 0], ['state', 1]]) for (const form of ['fn', 'full']) { await api('/api/reset', { n: 1000, m: 30 }); const { browser, page, errs } = await open('/items?manual&mode=' + mode); await page.waitForSelector('[data-row-key="I3"]'); await sleep(300);
  const r = await page.evaluate(async ([gap, form]) => { const OTHER = 1; const N = 40; let lost = 0, reverted = 0, base = 0; const Z = (ms) => new Promise((r) => setTimeout(r, ms));
    const server = () => Array.from({ length: 30 }, (_, i) => ({ id: 'I' + i, name: '品' + i, qty: i % 50, price: 100 + i, memo: '', rev: 1 }));
    for (let k = 0; k < N; k++) { grid.applyRows(server(), { asSaved: true, undoable: false }); await Z(20); grid.markChangesSaved(); await Z(10); if (grid.getChanges().cellCount) base++;
      if (OTHER) { grid.setCellValues([{ rowKey: 'I9', columnKey: 'name', value: 'o' + k }]); await Z(40); }
      grid.setCellValues([{ rowKey: 'I3', columnKey: 'name', value: 'edit' + k }]); await Z(gap);
      if (form === 'fn') grid.applyRows((prev) => prev.map((x) => (x.id === 'I5' ? { ...x, memo: 's' + k, rev: 2 } : x)), { asSaved: true }); else grid.applyRows(server().map((x) => (x.id === 'I5' ? { ...x, memo: 's' + k } : x)), { asSaved: true });
      await Z(40); if (grid.getChanges().cellCount !== 1 + OTHER) lost++; if (grid.getRow('I3').name !== 'edit' + k) reverted++; } return { N, base, lost, reverted }; }, [gap, form]);
  console.log(mode, 'gap', gap, form, JSON.stringify(r), errs.length); await browser.close(); }