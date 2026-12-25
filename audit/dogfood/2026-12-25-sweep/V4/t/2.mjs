import { open, done, w, ck, cell, ev, clr } from './lib.mjs'
const rows = (p, id) => p.evaluate((i) => window.__r[i].map((r) => ({ ...r })), id)
const st = (p) => p.evaluate(() => { const c = document.querySelector('.ssg-scroll-container'); return { top: c?.scrollTop, left: c?.scrollLeft, vis: [...document.querySelectorAll('.ssg-body-row')].map((r) => r.dataset.rowKey).filter((v, i, a) => a.indexOf(v) === i).slice(0, 3), ed: document.querySelectorAll('.ssg-cell-editor').length, pop: document.querySelectorAll('.ssg-menu-panel,.ssg-filter-popover,.ssg-select-editor-popover,.ssg-tool-panel,[role=menu],[role=listbox],[role=dialog]').length, act: document.activeElement.className.toString().slice(0, 40) || document.activeElement.tagName, L: { ...window.__L } } })
const scrollTo = (p, t, l) => p.evaluate(([t, l]) => { const c = document.querySelector('.ssg-scroll-container'); c.scrollTop = t; c.scrollLeft = l }, [t, l])
for (const kind of ['activity', 'hide', 'suspense', 'cvh']) {
  console.log('==', kind)
  const p = await open(kind); await w(p, 1200)
  const off = () => p.evaluate((k) => k === 'suspense' ? window.__suspend() : window.__on(false), kind), on = () => p.evaluate((k) => k === 'suspense' ? window.__resume() : window.__on(true), kind)
  const cyc = async (ms = 400) => { await off(); await w(p, ms); const m = await st(p); await on(); await w(p, 500); return m }
  await scrollTo(p, 3600, 200); await w(p, 200); await cell(p, 'a103', 'qty').click(); await w(p)
  const b = await st(p); const mid = await cyc(); let a = await st(p)
  ck('スクロールが戻る', Math.abs(a.top - b.top) < 2 && a.left === b.left && a.vis[0] === b.vis[0], [b.top, b.left, b.vis, a.top, a.left, a.vis])
  ck('選択が残る', (await p.evaluate(() => window.__h.a?.getSelectionRanges?.()))?.length === 1)
  console.log('  隠した間/後のリスナー', JSON.stringify(b.L), JSON.stringify(mid.L), JSON.stringify(a.L))
  // text editing
  await cell(p, 'a104', 'name').dblclick(); await p.keyboard.type('KEEP'); await cyc(); a = await st(p); let r = await rows(p, 'a'); console.log('  編集中', a.ed, r[104].name, a.act)
  if (a.ed) { await p.locator('.ssg-cell-editor input,input.ssg-cell-editor').first().focus(); await p.keyboard.press('Enter'); await w(p, 200); r = await rows(p, 'a'); console.log('  →Enter', r[104].name) }
  // select editor open
  await cell(p, 'a105', 'cat').dblclick(); await w(p, 200); const m2 = await cyc(); a = await st(p); console.log('  select 開いたまま: 間のポップ', m2.pop, '後', a.pop, a.ed); await p.keyboard.press('Escape'); await w(p); 
  // date
  await cell(p, 'a105', 'date').dblclick(); await w(p, 300); const m3 = await cyc(); a = await st(p); console.log('  date 開いたまま: 間', m3.pop, '後', a.pop, a.ed); await p.keyboard.press('Escape'); await w(p)
  // context menu
  await cell(p, 'a106', 'name').click({ button: 'right' }); await w(p, 200); const m4 = await cyc(); a = await st(p); console.log('  右クリック 開いたまま: 間', m4.pop, '後', a.pop); await p.keyboard.press('Escape'); await w(p)
  // find
  await cell(p, 'a106', 'name').click(); await p.keyboard.press('Control+f'); await w(p); await p.keyboard.type('item10'); await w(p, 400); await cyc(); console.log('  検索', await p.locator('.ssg-find-bar').count(), await p.locator('.ssg-find-bar-input').first().inputValue().catch(() => null)); await p.keyboard.press('Escape'); await w(p); await p.evaluate(() => window.__h.a.closeFind()); 
  // filter popover
  await p.evaluate(() => { window.__h.a.scrollToTop?.() }); await w(p, 200); await cell(p, 'a1', 'name').click(); await p.keyboard.press('Alt+ArrowDown'); await w(p, 300); const m5 = await cyc(); a = await st(p); console.log('  列メニュー: 間', m5.pop, '後', a.pop); await p.keyboard.press('Escape'); await w(p)
  // after: still functional
  await cell(p, 'a2', 'name').click(); await p.keyboard.type('OK'); await p.keyboard.press('Enter'); await w(p, 200); r = await rows(p, 'a'); ck('後で編集', r[2].name === 'OK', r[2].name); await p.keyboard.press('Control+z'); await w(p, 200); r = await rows(p, 'a'); ck('後で undo', r[2].name === 'a-item2')
  // rows changed while hidden
  await off(); await w(p, 200); await p.evaluate(() => window.__set.a((x) => x.slice(0, 3))); await w(p, 200); await on(); await w(p, 400); ck('隠した間に行が減る', (await st(p)).vis.join() === 'a0,a1,a2', (await st(p)).vis)
  // drag-in-progress hidden
  const h = await cell(p, 'a0', 'name').boundingBox(); await p.mouse.move(h.x + 10, h.y + 10); await p.mouse.down(); await p.mouse.move(h.x + 10, h.y + 60, { steps: 3 }); await off(); await w(p, 200); await p.mouse.up(); await on(); await w(p, 300); await p.mouse.move(h.x + 200, h.y + 60, { steps: 3 }); await w(p); console.log('  ドラッグの途中で隠す', JSON.stringify(await p.evaluate(() => window.__h.a.getSelectionRanges())))
  ck('エラーなし', p.errs.length === 0, p.errs.slice(0, 4))
}
await done()