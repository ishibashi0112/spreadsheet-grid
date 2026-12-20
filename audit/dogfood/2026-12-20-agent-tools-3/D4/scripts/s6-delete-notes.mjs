// delete_rows と set_notes: 見せない列・無いキー・文字のキー・確認の中身・trackChanges・メモが残るか・元に戻す
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(500)
// 1. 消す: 1(原価に値 → hiddenColumns)/ 2 / '3' / 99999 / 2(重複)
const d1 = await call(page, 'items_delete_rows', { rowKeys: [1, 2, '3', 99999, 2] })
console.log('1 delete', short(d1.out, 2000))
console.log('1 confirm', short(await page.evaluate(() => window.__app.confirms.at(-1)), 1500))
console.log('1 changes', short(await page.evaluate(() => { const c = window.grid.getChanges(); return { removedCount: c.removedCount, removed: c.removed?.map((r) => r.rowKey ?? r.row?.id) } })))
console.log('1 notes after delete (getCellNotes)', short(await page.evaluate(() => window.grid.getCellNotes())))
console.log('1 notes prop', short(await page.evaluate(() => window.__app.notes())))
// 2. dryRun(ハンドル)
console.log('2 dry', short(await page.evaluate(() => window.grid.deleteRows([5, 6, 7777], { dryRun: true }))))
console.log('2 rows still', await page.evaluate(() => window.__app.rows().length))
// 3. 全部見つからない / 空 / 形の違い / 上限
console.log('3a none', short((await call(page, 'items_delete_rows', { rowKeys: [99998] })).out))
console.log('3b empty', short((await call(page, 'items_delete_rows', { rowKeys: [] })).out))
console.log('3c bad', short((await call(page, 'items_delete_rows', { rowKeys: [{ id: 1 }] })).out))
console.log('3d too many', short((await call(page, 'items_delete_rows', { rowKeys: Array.from({ length: 51 }, (_, i) => i + 100) })).out))
// 4. メモ: 書く・直す・消す・見るだけ・見せない列・無い行・同じ・空白・2 回
const n1 = await call(page, 'items_set_notes', {
  notes: [
    { rowKey: 10, column: 'name', text: '新しいメモ' },
    { rowKey: 3, column: 'qty', text: '見るだけを直す' },
    { rowKey: 2, column: 'cost', text: '原価' },
    { rowKey: 4, column: 'memo', text: '' },
    { rowKey: 99999, column: 'name', text: '無い行' },
    { rowKey: 11, column: 'nope', text: '無い列' },
    { rowKey: 12, column: 'code', text: '書けない列(code)のメモ' },
  ],
})
console.log('4 set_notes', short(n1.out, 2000))
console.log('4 confirm', short(await page.evaluate(() => window.__app.confirms.at(-1)), 1500))
console.log('4 changes', short(await page.evaluate(() => window.__app.notesChanges.map((c) => [c.change.type, c.change.rowKey, c.change.columnKey, c.length]))))
const n2 = await call(page, 'items_set_notes', { notes: [{ rowKey: 10, column: 'name', text: '新しいメモ' }, { rowKey: 1, column: 'name', text: '  ' }] })
console.log('4b same + delete by spaces', short(n2.out))
console.log('4b changes', short(await page.evaluate(() => window.__app.notesChanges.map((c) => [c.change.type, c.change.rowKey, c.change.columnKey, c.length]))))
const n3 = await call(page, 'items_set_notes', { notes: [{ rowKey: 10, column: 'name', text: 'a' }, { rowKey: '10', column: 'name', text: 'b' }] })
console.log('4c twice', short(n3.out))
// Ctrl+Z はメモを戻さない(行の削除が戻る)
await page.locator('[data-pane="center"].ssg-body-row .ssg-body-cell').nth(1).click()
const beforeZ = await page.evaluate(() => ({ rows: window.__app.rows().length, notes: window.grid.getCellNotes().length }))
await page.keyboard.press('Control+z')
await page.waitForTimeout(300)
console.log('5 ctrl+z', short(beforeZ), '->', short(await page.evaluate(() => ({ rows: window.__app.rows().length, notes: window.grid.getCellNotes().length, first: window.__app.rows().slice(0, 4).map((r) => r.id) }))))
// 6. 画面: 行 10 の品名にメモの印
console.log('6 has-note', short(await page.evaluate(() => Array.from(document.querySelectorAll('.ssg-body-cell--has-note')).map((c) => c.closest('.ssg-body-row')?.getAttribute('data-row-key') + ':' + c.getAttribute('aria-description')))))
// 7. read_rows で消した行のメモ・空白のメモ
console.log('7 read_rows', short((await call(page, 'items_read_rows', { start: 0, count: 12, columns: ['name', 'qty', 'memo'] })).out, 2500))
console.log('console', short(consoleMessages, 2000))
await browser.close()