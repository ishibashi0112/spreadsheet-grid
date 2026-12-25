import { open, done, w, ck, cell, ev, clr } from './lib.mjs'
const rows = (p, id) => p.evaluate((i) => window.__r[i].map((r) => ({ ...r })), id)
// throwcell + error boundary
for (const strict of ['1', '0']) {
  const p = await open('throwcell&strict=' + strict); await w(p, 700); await cell(p, 'a2', 'name').click(); await p.keyboard.type('X'); await p.keyboard.press('Enter'); await w(p)
  await p.evaluate(() => window.__bad('a3')); await w(p, 400); ck('EB が受ける', await p.locator('[data-eb]').count() === 1, await ev(p, 'eb'))
  console.log('  リスナー', JSON.stringify(await p.evaluate(() => window.__L)))
  await cell(p, 'b1', 'name').click(); await p.keyboard.type('OK'); await p.keyboard.press('Enter'); await w(p, 200); ck('隣の表は動く', (await rows(p, 'b'))[1].name === 'OK')
  await p.evaluate(() => window.__bad(null)); await w(p); await p.getByText('再試行').click(); await w(p, 400); ck('再試行で戻る', await p.locator('.ssg-root').count() === 2); await cell(p, 'a1', 'name').click(); await p.keyboard.type('OK2'); await p.keyboard.press('Enter'); await w(p, 200); ck('戻った表で編集', (await rows(p, 'a'))[1].name === 'OK2')
  // error with editor open / select popover open
  await cell(p, 'a1', 'cat').dblclick(); await w(p, 200); await p.evaluate(() => window.__bad('a0')); await w(p, 400); console.log('  エディタを開いて壊れる: 残骸', await p.evaluate(() => [...document.body.children].map((e) => e.className || e.tagName)), await p.locator('.ssg-select-editor-popover').count())
  // throwing via scroll
  await p.evaluate(() => window.__bad('a300')); await p.getByText('再試行').click(); await w(p, 300); await p.evaluate(() => window.__h.a.scrollToRow(300)); await w(p, 500); ck('スクロールで壊れるセル→EB', await p.locator('[data-eb]').count() === 1); console.log('  uncaught', await ev(p, 'root')); await p.context().close()
}
// key remount leak
{
  const p = await open('key&strict=1'); await w(p, 700); const L = () => p.evaluate(() => JSON.stringify(window.__L)); const b = await L(); const cdp = await p.context().newCDPSession(p); const met = async () => { await cdp.send('HeapProfiler.collectGarbage'); await cdp.send('HeapProfiler.collectGarbage'); const { metrics } = await cdp.send('Performance.getMetrics'); return Object.fromEntries(metrics.filter((m) => ['Nodes', 'JSEventListeners', 'JSHeapUsedSize', 'Documents'].includes(m.name)).map((m) => [m.name, m.value])) }
  await cdp.send('Performance.enable'); for (let i = 0; i < 5; i++) { await p.evaluate((i) => window.__key(i + 1), i); await w(p, 100) } const m0 = await met()
  for (let i = 0; i < 60; i++) { await p.evaluate((i) => window.__key(i + 100), i); await w(p, 30); if (i % 6 === 0) { await cell(p, 'a2', 'cat').dblclick(); await w(p, 30) } if (i % 6 === 3) { await cell(p, 'a2', 'name').click({ button: 'right' }); await w(p, 30) } } await p.evaluate(() => window.__key(999)); await w(p, 1500); console.log('60 回作り直し', JSON.stringify([m0, await met()])); ck('リスナー', b === await L(), [b, await L()]); console.log('body', await p.evaluate(() => [...document.body.children].map((e) => e.className || e.tagName)), p.errs)
  // delayed remount while editing: write to new?
  await cell(p, 'a2', 'name').dblclick(); await p.keyboard.type('GHOST'); await p.evaluate(() => window.__key(5000)); await w(p, 300); console.log('編集中に key 替え', (await rows(p, 'a'))[2].name, await p.locator('.ssg-cell-editor').count())
  // flushSync
  await p.evaluate(() => { window.flushSync(() => window.__set.a((x) => [{ ...x[0], id: 'new', name: 'N' }, ...x])); }); const i = await p.evaluate(() => window.__h.a.getViewRowIndex('new')); ck('flushSync', i === 0, i)
}
// many
{
  const p = await open('many&n=30&strict=0'); await w(p, 2500); const cdp = await p.context().newCDPSession(p); console.log('30 表 リスナー', JSON.stringify(await p.evaluate(() => window.__L)))
  await cell(p, 'g150', 'name').click(); const t0 = Date.now(); await p.keyboard.type('abc'); await p.keyboard.press('Enter'); await w(p, 200); ck('30 表の 1 つを編集', (await rows(p, 'g15'))[0].name === 'abc'); ck('  他は不変', (await ev(p, null, 'rows')).length === 1); const ids = await p.evaluate(() => { const x = [...document.querySelectorAll('[id]')].map((e) => e.id); return x.filter((v, i) => x.indexOf(v) !== i) }); ck('id 重複なし', ids.length === 0, ids.slice(0, 5)); console.log(p.errs)
}
await done()