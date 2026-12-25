// 売上: グループ行・範囲・フィル・展開行の中の表・取り直し
import { launch, open, shot, marks, bar, sheet, tapBtn, done, sel, sleep, check, salesRows, scroll } from './lib.mjs'
const b = await launch(); const tab = process.env.TAB ?? 'sales'; const store = process.env.STORE ?? 'signal'
const { page, f } = await open(`tab=${tab}&store=${store}&n=${process.env.N ?? 400}`, { viewport: { width: 390, height: 844 } })
const P = `${tab}-${store}-`
// 外側・中の表を分けてセルを探す
const cell = (key, col, inner = false) => page.evaluate(([key, col, inner]) => {
  const roots = [...document.querySelectorAll('.ssg-root')]; const root = inner ? roots.find((r) => r.closest('.lines')) : roots.find((r) => !r.closest('.lines'))
  if (!root) return null
  const e = [...root.querySelectorAll(`.ssg-body-row[data-row-key="${key}"] .ssg-body-cell[data-ssg-col-key="${col}"]`)].find((x) => x.closest('.ssg-root') === root); if (!e) return null
  const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2, l: q.left, t: q.top, r: q.right, b: q.bottom }
}, [key, col, inner])
const pageDiff = (a, c) => { const m = new Map(a.map((x) => [x.split('|')[0], x])); return c.filter((x) => m.get(x.split('|')[0]) !== x).map((x) => `${m.get(x.split('|')[0])} → ${x}`) }
const allMarks = () => page.evaluate(() => [...document.querySelectorAll('.ssg-touch-handle-mark')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width > 0).map((e) => [e.className.match(/mark--(\w+)/)[1], e.closest('.lines') ? 'inner' : 'outer', Math.round(e.getBoundingClientRect().x + e.getBoundingClientRect().width / 2), Math.round(e.getBoundingClientRect().y + e.getBoundingClientRect().height / 2)]))
const mk = async (name, where) => { const m = (await allMarks()).find((x) => x[0] === name && x[1] === where); return m && { x: m[2], y: m[3] } }
const S = () => page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(330, 0)).then(() => sleep(350))
const r0 = await salesRows(page)
// グループ行の長押し
const g = await page.evaluate(() => { const e = document.querySelector('.ssg-group-toggle').closest('.ssg-body-cell'); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } })
await f.press(g); console.log('  グループ行の長押し', await bar(page), await sel(page, 'sales'), await sheet(page)); await shot(page, P + 'group-press')
if (await bar(page)) { const it = (await bar(page)).items; if (it.includes('ほかの操作')) { await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); console.log('  グループ行のシート', (await sheet(page))?.items, (await sheet(page))?.text.slice(0, 80)); await shot(page, P + 'group-sheet'); await tapBtn(page, f, '閉じる', '.ssg-touch-sheet') } else await page.keyboard.press('Escape') }
await sleep(200)
await S(); const ids = await page.evaluate(() => [...new Set([...document.querySelectorAll('.ssg-body-row[data-row-key]')].map((e) => e.dataset.rowKey))]); console.log('  行', ids.slice(0, 6), await scroll(page))
const [a1, a2, a3, a4, a5] = ids
await f.tap(await cell(a1, 'qty')); await f.drag(await mk('end', 'outer'), await cell(a2, 'amount')); check('数量〜金額 2 行', /^2,\d-3,\d$/.test(await sel(page, 'sales')), await sel(page, 'sales')); await shot(page, P + 'range')
await f.press(await cell(a1, 'qty')); await tapBtn(page, f, 'コピー', '.ssg-touch-bar'); const clip = await page.evaluate(() => navigator.clipboard.readText()); const v = (id) => r0.find((x) => x.startsWith(id + '|')).split('|'); check('コピーの中身', clip.replace(/\r/g, '').trim() === `${v(a1)[4]}\t${v(a1)[5]}\n${v(a2)[4]}\t${v(a2)[5]}`, [clip, v(a1), v(a2)])
const pt = ids[4]; await f.press(await cell(pt, 'qty')); await tapBtn(page, f, '貼り付け', '.ssg-touch-bar'); await sleep(400); let d = pageDiff(r0, await salesRows(page)); check('貼り付けは 2 行だけ', d.length === 2 && d.every((x) => x.startsWith(ids[4] + '|') || x.startsWith(ids[5] + '|')), d)
await f.press(await cell(a4, 'qty')); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); await tapBtn(page, f, '元に戻す', '.ssg-touch-sheet'); await sleep(400); d = pageDiff(r0, await salesRows(page)); check('元に戻した', d.length === 0, d); if (await sheet(page)) await tapBtn(page, f, '閉じる', '.ssg-touch-sheet')
// フィル
await f.tap(await cell(a1, 'qty')); let q = await mk('fill', 'outer'); let t = await cell(a3, 'qty'); await f.drag(q, { x: q.x + 10, y: t.y }, { hold: 180 }); await sleep(400); d = pageDiff(r0, await salesRows(page)); check('フィルは 2 行だけ', d.length === 2 && d.every((x) => x.startsWith(a2 + '|') || x.startsWith(a3 + '|')), d)
await shot(page, P + 'filled')
await page.evaluate(() => window.__t.salesGrid.undo()); await sleep(300); d = pageDiff(r0, await salesRows(page)); check('フィルを戻した', d.length === 0, d)
// 展開行を開く
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(0, 0)); await sleep(300)
const dt = await page.evaluate((k) => { const e = document.querySelector(`.ssg-body-row[data-row-key="${k}"] .ssg-detail-toggle`); const q = e.getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }, a1); await f.tap(dt); await sleep(700)
check('展開行の中の表が出る', await page.evaluate(() => !!document.querySelector('.lines .ssg-body-cell'))); await shot(page, P + 'detail')
const lines = await page.evaluate((id) => window.__t.sales.rows().find((r) => String(r.id) === id).lines, a1); const [l1, l2] = lines.map((l) => l.id); console.log('  中の行', lines, await allMarks())
await f.tap(await cell(l1, 'qty', true)); console.log('  中を押した後のつまみ', await allMarks()); check('中の表のつまみだけ', (await allMarks()).every((x) => x[1] === 'inner') && (await allMarks()).length === 3, await allMarks()); await shot(page, P + 'inner-tap')
if (l2 !== undefined) { await f.drag(await mk('end', 'inner'), await cell(l2, 'price', true)); const is = await page.evaluate((id) => JSON.stringify(window.__t.inner.get(Number(id)).getSelection()), a1); check('中のつまみで広げる', /"start":\{"row":0,"col":\d\},"end":\{"row":1/.test(is), is) }
await f.press(await cell(l1, 'qty', true)); console.log('  中の長押し', await bar(page), await page.evaluate(() => document.querySelectorAll('.ssg-touch-bar').length)); await shot(page, P + 'inner-bar'); await tapBtn(page, f, '消す', '.ssg-touch-bar'); await sleep(400); d = pageDiff(r0, await salesRows(page)); check('中の「消す」は外の 1 行だけ', d.length === 1 && d[0].startsWith(a1 + '|'), d)
console.log('  消した後のつまみ', await allMarks())
// 中の表で元に戻す
const il = await cell(l1, 'qty', true); if (il) { await f.press(il); await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); console.log('  中のシート', (await sheet(page))?.items); const has = (await sheet(page))?.items.some((x) => x === '元に戻す'); check('中のシートに元に戻す(押せる)', has, (await sheet(page))?.items); await shot(page, P + 'inner-sheet'); if (has) await tapBtn(page, f, '元に戻す', '.ssg-touch-sheet'); await sleep(400); d = pageDiff(r0, await salesRows(page)); check('中の元に戻す', d.length === 0, d); if (await sheet(page)) await tapBtn(page, f, '閉じる', '.ssg-touch-sheet') }
// 中の編集
await f.dtap(await cell(l1, 'qty', true)); await sleep(100); console.log('  中のダブルタップ', await page.evaluate(() => document.activeElement.tagName + '.' + document.activeElement.className)); await page.keyboard.press('Control+A'); await page.keyboard.type('7'); await f.tap(await cell(l2 ?? l1, 'item', true)); await sleep(400); d = pageDiff(r0, await salesRows(page)); check('中の編集が外の行に入る', d.length === 1 && d[0].includes('"qty":7'), d)
// 中の表のスワイプ(縦)で外側が動く・値は変わらない
const rr = await salesRows(page); const c1 = await cell(l1, 'item', true); await f.drag(c1, { x: c1.x, y: c1.y - 220 }, { steps: 6, dt: 8 }); await sleep(700); console.log('  中からの縦スワイプ', await page.evaluate(() => [...document.querySelectorAll('.ssg-scroll-container')].map((e) => [e.closest('.lines') ? 'inner' : 'outer', e.scrollTop]))); check('スワイプで値が変わらない', pageDiff(rr, await salesRows(page)).length === 0)
// 外側を押すと中のつまみが消えるか
await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(0, 0)); await sleep(400); await f.tap(await cell(l1, 'qty', true)); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(200, 0)); await sleep(300); await f.tap(await cell(a2, 'staff')); console.log('  中 → 外を押した後のつまみ', await allMarks()); await shot(page, P + 'inner-then-outer'); 
await f.press(await cell(a1, 'staff')); console.log('  外の長押し', (await bar(page))?.items, await sel(page, 'sales'), await page.evaluate(() => document.querySelectorAll('.ssg-touch-bar').length)); await page.keyboard.press('Escape')
check('コンソール', page.msgs.length === 0, page.msgs)
await done(b)
