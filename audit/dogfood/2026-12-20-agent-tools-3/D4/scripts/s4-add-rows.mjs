// add_rows: 確認・値の規則・位置・dryRun・元に戻す(本物の Ctrl+Z)/ やり直す・アクティブセルとスクロール・絞り込みで隠れる行
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(500)
const state = () =>
  page.evaluate(() => ({
    rows: window.__app.rows().length,
    rowsChanges: window.__app.rowsChanges.length,
    createRow: window.__app.createRowCalls(),
    active: window.grid.getActiveCell(),
    scrollTop: window.grid.getScrollPosition().top,
    range: window.grid.getVisibleRowRange(),
    changes: (() => {
      const c = window.grid.getChanges()
      return { rowCount: c.rowCount, cellCount: c.cellCount, addedCount: c.addedCount, removedCount: c.removedCount }
    })(),
    canUndo: window.grid.canUndo(),
  }))
console.log('start', short(await state()))

// 1. 最後に 2 行(値の規則: 全角・候補に無い値・見せない列・min を下回る値)
const r1 = await call(page, 'items_add_rows', {
  rows: [
    { cells: [{ column: 'name', value: '新しい品A' }, { column: 'qty', value: '１２' }, { column: 'category', value: '食品' }, { column: 'cost', value: 5 }, { column: 'status', value: '不明' }] },
    { cells: [{ column: 'name', value: '新しい品B' }, { column: 'price', value: -5 }, { column: 'code', value: 'X-1' }] },
  ],
  before: null,
  after: null,
})
console.log('1 add', r1.ms, 'ms', short(r1.out, 2000))
console.log('1 confirm', short(await page.evaluate(() => window.__app.confirms.at(-1)), 1500))
console.log('1 state', short(await state()))
const added = await page.evaluate(() => window.__app.rows().slice(-2))
console.log('1 rows', short(added))
console.log('1 dom', short(await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-body-row--added')).map((r) => r.getAttribute('data-row-key') ?? r.textContent.slice(0, 30)))))
await page.screenshot({ path: '/tmp/dogfood/D4-3-shots/s4-after-add.png' })

// 2. 本物の Ctrl+Z / Ctrl+Y
await page.locator('.ssg-body-cell').first().click()
await page.keyboard.press('Control+z')
await page.waitForTimeout(300)
console.log('2 after ctrl+z', short(await state()))
await page.keyboard.press('Control+y')
await page.waitForTimeout(300)
console.log('2 after ctrl+y', short(await state()))

// 3. 位置: after 10 / before 1 / 両方 / 無いキー / 文字のキー
const r3a = await call(page, 'items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'after10' }] }], before: null, after: 10 })
console.log('3a after 10', short(r3a.out), 'pos', await page.evaluate((k) => window.__app.rows().findIndex((r) => r.id === k), r3a.out.rowKeys?.[0]))
const r3b = await call(page, 'items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'before1' }] }], before: '1', after: null })
console.log('3b before "1"', short(r3b.out), 'pos', await page.evaluate((k) => window.__app.rows().findIndex((r) => r.id === k), r3b.out.rowKeys?.[0]))
console.log('3b state', short(await state()))
console.log('3c both', short((await call(page, 'items_add_rows', { rows: [{ cells: [] }], before: 1, after: 2 })).out))
console.log('3d missing', short((await call(page, 'items_add_rows', { rows: [{ cells: [] }], before: 99999, after: null })).out))
console.log('3e empty rows', short((await call(page, 'items_add_rows', { rows: [], before: null, after: null })).out))
console.log('3f row without cells', short((await call(page, 'items_add_rows', { rows: [{}], before: null, after: null })).out))
console.log('3g dup column', short((await call(page, 'items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'a' }, { column: 'name', value: 'b' }] }], before: null, after: null })).out))

// 4. ハンドルの dryRun
const c0 = await state()
const dry = await page.evaluate(() => window.grid.insertRows({ count: 3, dryRun: true }))
const dry2 = await page.evaluate(() => window.grid.insertRows({ values: [{ name: 'x', status: '無い' }, { qty: 'abc' }], after: 3, dryRun: true }))
const c1 = await state()
console.log('4 dryRun', short(dry), short(dry2), 'createRow', c0.createRow, '->', c1.createRow, 'rowsChanges', c0.rowsChanges, '->', c1.rowsChanges)
const real2 = await page.evaluate(() => window.grid.insertRows({ values: [{ name: 'x', status: '無い' }, { qty: 'abc' }], after: 3 }))
console.log('4 real', short(real2))

// 5. 絞り込みで隠れる
const sv = await call(page, 'items_set_view', { mode: 'replace', filters: [{ column: 'name', op: 'contains', value: 'りんご', to: null, values: null }], sort: null, search: null, hide: null, show: null })
console.log('5 set_view', short(sv.out, 600))
const before5 = await state()
const r5 = await call(page, 'items_add_rows', { rows: [{ cells: [{ column: 'name', value: 'ばなな' }] }, { cells: [{ column: 'name', value: 'りんご新' }] }], before: null, after: null })
console.log('5 add hidden', short(r5.out, 1200))
console.log('5 state', short(before5), '->', short(await state()))
await page.screenshot({ path: '/tmp/dogfood/D4-3-shots/s4-filter-add.png' })
console.log('console', short(consoleMessages, 3000))
await browser.close()