// /lazy でメモの props を後から足す: 機能が届くまでの getCapabilities・set_notes・read_rows・ハンドルの setCellNotes
import { open, waitHandle, call, short } from './lib.mjs'
const path = process.argv[2] ?? '/?notesLater=1'
const { browser, page, consoleMessages } = await open(path)
await waitHandle(page)
await page.waitForTimeout(500)
const before = await page.evaluate(() => ({ caps: window.grid.getCapabilities(), notes: window.grid.getCellNotes() }))
console.log('before toggle', short(before))
console.log('set_notes before', short((await call(page, 'items_set_notes', { notes: [{ rowKey: 6, column: 'name', text: 'A' }] })).out))
console.log('read_rows before', short((await call(page, 'items_read_rows', { start: 0, count: 2, columns: null })).out, 600))
// メモを有効にした直後(同じタスクの中)に呼ぶ
const sameTick = await page.evaluate(async () => {
  window.__app.setNotesOn(true)
  const out = []
  const t0 = performance.now()
  out.push({ at: 'sync', ref: window.grid === window.__app.grid(), caps: window.grid?.getCapabilities().cellNotes, edit: window.grid?.getCapabilities().editNotes })
  const p = window.agentTools.execute('items_set_notes', { notes: [{ rowKey: 7, column: 'name', text: 'B' }] })
  const direct = window.grid?.setCellNotes?.([{ rowKey: 8, columnKey: 'name', text: 'C' }])
  out.push({ at: 'direct', direct })
  // 50ms ごとに capabilities を見る
  for (let i = 0; i < 40; i += 1) {
    await new Promise((r) => setTimeout(r, 50))
    const g = window.__app.grid()
    out.push({ at: Math.round(performance.now() - t0), grid: g ? 'ok' : 'null', cellNotes: g?.getCapabilities().cellNotes, editNotes: g?.getCapabilities().editNotes })
    if (g?.getCapabilities().editNotes) break
  }
  out.push({ at: 'toolResult', res: await p })
  return out
})
console.log('after toggle', short(sameTick, 4000))
console.log('set_notes after', short((await call(page, 'items_set_notes', { notes: [{ rowKey: 6, column: 'name', text: 'A' }] })).out))
const after = await page.evaluate(() => ({ notes: window.grid.getCellNotes(), changes: window.__app.notesChanges.map((c) => c.change), log: window.__app.log.filter((e) => e.type.startsWith('handle')).map((e) => [e.t, e.type]) }))
console.log('after', short(after, 3000))
console.log('read_rows after', short((await call(page, 'items_read_rows', { start: 0, count: 8, columns: ['name'] })).out, 1500))
console.log('console', short(consoleMessages, 3000))
await browser.close()