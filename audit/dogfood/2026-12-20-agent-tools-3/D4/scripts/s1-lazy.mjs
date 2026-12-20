// /lazy と全部入りの起動: ref が null の間の道具の答え・付いた後の getCapabilities・get_view の features・read_rows のメモ
import { open, waitHandle, call, short } from './lib.mjs'
const query = process.argv[2] ?? ''
for (const path of ['/' + query, '/full.html' + query]) {
  const { browser, page, consoleMessages, t0 } = await open(path)
  await waitHandle(page)
  const attachedAfter = Date.now() - t0
  await page.waitForTimeout(800)
  const info = await page.evaluate(() => ({
    entry: window.__app.entry,
    early: window.__app.earlyCalls.map((c) => ({ name: c.name, gridWasNull: c.gridWasNull, ok: c.output.ok, error: c.output.error })),
    log: window.__app.log.filter((e) => e.type.startsWith('handle')).map((e) => ({ t: e.t, type: e.type, caps: e.detail })),
    caps: window.grid.getCapabilities(),
    notesChanges: window.__app.notesChanges.length,
    notes: window.grid.getCellNotes(),
  }))
  console.log('=====', path, 'attached after', attachedAfter, 'ms')
  console.log(short(info, 5000))
  const gv = await call(page, 'items_get_view', {})
  console.log('get_view.features', short(gv.out.features), 'editableColumns', short(gv.out.editableColumns, 800))
  const rr = await call(page, 'items_read_rows', { start: 0, count: 5, columns: null })
  console.log('read_rows', short(rr.out, 2500))
  const rr2 = await call(page, 'items_read_rows', { start: 0, count: 3, columns: ['qty'] })
  console.log('read_rows qty only', short(rr2.out, 1200))
  console.log('console', short(consoleMessages, 3000))
  await browser.close()
}