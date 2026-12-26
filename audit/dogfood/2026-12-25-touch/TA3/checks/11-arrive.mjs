// 行が途中で変わる: バー / シートを開いたまま・つまみを引いている間に、先頭へ 1 件入る(取り直し)→ 消す / 貼り付け / フィルがどの行に効くか
import { launch, open, shot, marks, bar, sheet, tapBtn, done, sleep, check, salesRows } from './lib.mjs'
const b = await launch(); const tab = process.env.TAB ?? 'sales'
const run = async (store, name, fn, delay = 1200) => {
  const { page, f, ctx } = await open(`tab=${tab}&store=${store}&n=60&delay=${delay}`, { viewport: { width: 390, height: 844 } })
  await page.waitForSelector('.ssg-body-row[data-row-key]'); await sleep(300)
  await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(330, 0)); await sleep(300)
  const cell = (key, col) => page.evaluate(([key, col]) => { const e = document.querySelector(`.ssg-body-row[data-row-key="${key}"] .ssg-body-cell[data-ssg-col-key="${col}"]`); if (!e) return null; const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }, [key, col])
  const ids = await page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((e) => e.dataset.rowKey))])
  const change = () => page.evaluate(() => { const s = window.__t.sales; if (s.refetch) s.refetch(); else if (s.push) s.push(); else s.setRows((r) => [{ ...r[0], id: 900001 }, ...r]) })
  const st = () => page.evaluate(() => { const g = window.__t.salesGrid; const s = g.getSelection(); const rs = s?.range ? [g.getRowKey(s.range.start.row), g.getRowKey(s.range.end.row), s.range.start.col, s.range.end.col] : null; return JSON.stringify({ sel: rs, pend: document.querySelector('[data-pending]')?.textContent, bar: !!document.querySelector('.ssg-touch-bar'), sheet: !!document.querySelector('.ssg-touch-sheet'), handles: [...document.querySelectorAll('.ssg-touch-handle-mark')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width).length, fallback: !!document.querySelector('.grid-area > .hint:not([data-pending])') }) })
  const base = async () => new Map((await salesRows(page)).map((x) => [x.split('|')[0], x]))
  const d = async (m) => (await salesRows(page)).filter((x) => m.has(x.split('|')[0]) && m.get(x.split('|')[0]) !== x).map((x) => m.get(x.split('|')[0]).split('|').slice(0, 6).join('|') + ' → ' + x.split('|').slice(0, 6).join('|'))
  console.log(`--- ${store} / ${name}`)
  try { await fn({ page, f, cell, ids, change, st, base, d }) } catch (e) { console.log('  !! ', e.message.slice(0, 200)) }
  if (page.msgs.length) check('コンソール', false, page.msgs.slice(0, 4)); await ctx.close()
}
const wait = 1900
for (const store of (process.env.STORES ?? 'signal,store,async,asyncLatest').split(',')) {
  const isAsync = store.startsWith('async')
  await run(store, 'バーを開いたまま行が届いて「消す」', async ({ page, f, cell, ids, change, st, base, d }) => {
    await f.press(await cell(ids[2], 'staff')); console.log('  前', await st()); await change(); if (isAsync) { await sleep(300); console.log('  待つ間', await st()); await shot(page, `arrive-${store}-wait`) } await sleep(isAsync ? wait : 500); console.log('  後', await st()); await shot(page, `arrive-${store}-after`)
    const m = await base(); if (await bar(page)) { await tapBtn(page, f, '消す', '.ssg-touch-bar'); await sleep(400) } const x = await d(m); check('消えるのは押した行だけ(か何もしない)', x.every((y) => y.startsWith(ids[2] + '|')) && x.length <= 1, [ids[2], x])
  })
  await run(store, 'シートを開いたまま行が届いて「消す」', async ({ page, f, cell, ids, change, st, base, d }) => {
    await f.press(await cell(ids[2], 'staff')); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); await change(); await sleep(isAsync ? wait : 500); console.log('  後', await st()); const m = await base(); if (await sheet(page)) { await shot(page, `arrive-${store}-sheet`); await tapBtn(page, f, '消す', '.ssg-touch-sheet'); await sleep(400) } const x = await d(m); check('消えるのは押した行だけ(か何もしない)', x.every((y) => y.startsWith(ids[2] + '|')) && x.length <= 1, [ids[2], x])
  })
  await run(store, '終わりのつまみを引いている間に届く', async ({ page, f, cell, ids, change, st, base, d }) => {
    const m = await base(); await f.tap(await cell(ids[1], 'qty')); const e = (await marks(page)).end; const t = await cell(ids[3], 'amount'); await change(); await f.down(e); for (let i = 1; i <= 10; i++) { await f.move({ x: e.x + (t.x - e.x) * i / 10, y: e.y + (t.y - e.y) * i / 10 }); await sleep(isAsync ? 170 : 16) } console.log('  引く途中', await st()); await sleep(200); await f.move({ x: t.x, y: t.y + 3 }); await sleep(100); await f.up(); await sleep(400); console.log('  後', ids.slice(0, 5), await st()); check('値は変わらない', (await d(m)).length === 0, await d(m))
  })
  await run(store, 'フィルを引いている間に届く', async ({ page, f, cell, ids, change, st, base, d }) => {
    const m = await base(); await f.tap(await cell(ids[1], 'staff')); const e = (await marks(page)).fill; const t = await cell(ids[3], 'staff'); if (isAsync) await change(); await f.down(e); await sleep(180); for (let i = 1; i <= 10; i++) { await f.move({ x: e.x + 12, y: e.y + (t.y - e.y) * i / 10 }); await sleep(isAsync ? 150 : 16); if (!isAsync && i === 5) await change() } await sleep(200); console.log('  引く途中', await st(), await page.evaluate(() => !!document.querySelector('[class*="fill-preview"],[class*="fill-overlay"]'))); await f.up(); await sleep(500); const x = await d(m); console.log('  後', ids.slice(0, 5), await st(), x.map((y) => y)); check('書かれるのは引いた行(3・4 番目)だけか何もしない', x.every((y) => [ids[2], ids[3]].includes(y.split('|')[0])), x)
  })
  await run(store, '長押しで押さえている間に届く', async ({ page, f, cell, ids, change, st, base, d }) => {
    const m = await base(); if (isAsync) { await change(); await sleep(900) } await f.down(await cell(ids[2], 'staff')); await sleep(200); if (!isAsync) await change(); await sleep(600); console.log('  押さえたまま', await st()); await f.up(); await sleep(300); console.log('  後', ids.slice(0, 5), await st()); check('値は変わらない', (await d(m)).length === 0)
  })
  if (isAsync) await run(store, '取り直しの間(行は前のまま)に長押し・つまみ・消す', async ({ page, f, cell, ids, change, st, base, d }) => {
    await change(); await sleep(150); console.log('  待つ間', await st()); const p = await cell(ids[2], 'staff'); if (!p) { console.log('  行が無い'); return } await f.press(p); console.log('  長押し', await st()); const m = await base(); if (await bar(page)) { await tapBtn(page, f, '消す', '.ssg-touch-bar'); await sleep(300) } console.log('  消した直後', await d(m), await st()); await sleep(4000); console.log('  届いた後', await st(), await d(m)) 
  }, 3000)
}
await done(b)
