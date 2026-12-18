// 表 2 に後から機能を足して、表が作り直されないか・その機能が効くか・警告が出ないかを見る
// 使い方: node s2.mjs <機能> [遅延ms]
//   機能: fillHandle / rowDrag / menu-custom / menu-standard / rowEdit / pagination / newRow / find
import { open, sleep, interesting, appLog, waitForGrid, step, markRoot, rootSame, cell } from './lib.mjs'

const feature = process.argv[2]
const DELAY = Number(process.argv[3] ?? 2500)
const chunks = {
  fillHandle: ['fillHandle'],
  rowDrag: ['rowDrag'],
  'menu-custom': ['contextMenu', 'standardContextMenu'],
  'menu-standard': ['contextMenu', 'standardContextMenu'],
  rowEdit: ['rowEdit'],
  pagination: ['pagination'],
  newRow: ['newRow'],
  find: ['find'],
}[feature]
const patch = {
  fillHandle: { fillHandle: true },
  rowDrag: { rowDrag: true },
  'menu-custom': { contextMenu: 'custom' },
  'menu-standard': { contextMenu: 'standard' },
  rowEdit: { rowEdit: true },
  pagination: { pagination: true },
  newRow: { newRow: true },
  find: { find: true },
}[feature]
const re = new RegExp(`/(${chunks.join('|')})-[A-Za-z0-9_-]+\\.js`)
const delayed = []
const { browser, page, consoleMessages } = await open({
  routes: async (p) => {
    await p.route(re, async (route) => {
      delayed.push(route.request().url().replace(/^.*\//, ''))
      await sleep(DELAY)
      await route.continue()
    })
  },
})
const out = { feature, entry: null, checks: {} }
const check = (name, value) => {
  out.checks[name] = value
}
try {
  await waitForGrid(page, 't2')
  out.entry = await page.evaluate(() => window.__app.entry)
  step.name = 'setup'
  // 1. 編集して元に戻すの履歴を作る
  await (await cell(page, 't2', 0, 'name')).click()
  await page.keyboard.type('EDIT-A')
  await page.keyboard.press('Enter')
  await sleep(300)
  check('edited', await page.evaluate(() => window.__app.rows2()[0].name))
  // 2. 範囲を選ぶ
  await (await cell(page, 't2', 2, 'qty')).click()
  await (await cell(page, 't2', 5, 'price')).click({ modifiers: ['Shift'] })
  await sleep(200)
  const selBefore = await page.evaluate(() => JSON.stringify(window.__app.t2().getSelectionRanges()))
  // 3. スクロール
  await page.evaluate(() => window.__app.t2().setScrollPosition({ top: 300 }))
  await sleep(400)
  const scrollBefore = await page.evaluate(() => window.__app.t2().getScrollPosition())
  const handleBefore = await page.evaluate(() => window.__app.log.filter((e) => e.table === 't2' && e.type === 'ref').at(-1)?.detail)
  await markRoot(page, 't2')
  const focusBefore = await page.evaluate(() => !!document.activeElement?.closest('[data-testid=t2]'))

  // 4. 機能を足す(フォーカスは動かさない)
  step.name = 'add'
  const tAdd = Date.now()
  await page.evaluate((p) => window.__app.setT2(p), patch)
  await sleep(Math.min(600, DELAY / 3))
  const during = await page.evaluate(() => {
    const root = document.querySelector('[data-testid=t2] .ssg-root')
    return {
      cls: root?.className.match(/ssg-root--loading/) ? 'loading' : 'not-loading',
      inert: !!document.querySelector('[data-testid=t2] [inert]'),
      ref: !!window.__app.t2(),
      cells: root?.querySelectorAll('[role=gridcell]').length ?? 0,
    }
  })
  check('duringLoad', during)
  // 読み込み中に打って編集が始まるか(loading と同じく止まるはず)
  await page.keyboard.type('Q')
  await sleep(200)
  const editorDuring = await page.evaluate(() => !!document.querySelector('[data-testid=t2] .ssg-cell-editor'))
  check('editorOpenedByTypingDuringLoad', editorDuring)
  if (editorDuring) {
    await page.keyboard.press('Escape')
    await sleep(200)
  }
  // 読み込み終わりを待つ
  await page.waitForFunction(() => !document.querySelector('[data-testid=t2] .ssg-root')?.className.includes('ssg-root--loading'), null, { timeout: DELAY + 15000 })
  check('loadedAfterMs', Date.now() - tAdd)
  check('delayedRequests', delayed)
  await sleep(500)

  // 5. 作り直されていないか
  check('rootSame', await rootSame(page, 't2'))
  const selAfter = await page.evaluate(() => JSON.stringify(window.__app.t2().getSelectionRanges()))
  check('selectionKept', selAfter === selBefore ? true : { before: selBefore, after: selAfter })
  const scrollAfter = await page.evaluate(() => window.__app.t2().getScrollPosition())
  check('scrollKept', scrollAfter.top === scrollBefore.top ? true : { before: scrollBefore, after: scrollAfter })
  const handleAfter = await page.evaluate(() => window.__app.log.filter((e) => e.table === 't2' && e.type === 'ref').at(-1)?.detail)
  check('handleSame', handleAfter === handleBefore ? true : { before: handleBefore, after: handleAfter })
  check('focusInGrid', { before: focusBefore, after: await page.evaluate(() => !!document.activeElement?.closest('[data-testid=t2]')) })
  // 6. 元に戻す
  step.name = 'undo'
  await page.keyboard.press('Control+z')
  await sleep(300)
  check('undoWorks', await page.evaluate(() => window.__app.rows2()[0].name))

  // 7. 機能が効くか
  step.name = 'use'
  if (feature === 'fillHandle') {
    await page.evaluate(() => window.__app.t2().setScrollPosition({ top: 0 }))
    await sleep(300)
    await (await cell(page, 't2', 1, 'qty')).click()
    await sleep(200)
    const fh = page.locator('[data-testid=t2] .ssg-fill-handle').first()
    check('fillHandleVisible', await fh.isVisible())
    const box = await fh.boundingBox()
    const target = await (await cell(page, 't2', 4, 'qty')).boundingBox()
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
    await page.mouse.down()
    await page.mouse.move(box.x + 2, target.y + target.height / 2, { steps: 8 })
    await page.mouse.up()
    await sleep(400)
    check('fillResult', await page.evaluate(() => window.__app.rows2().slice(1, 5).map((r) => r.qty)))
  } else if (feature === 'rowDrag') {
    await page.evaluate(() => window.__app.t2().setScrollPosition({ top: 0 }))
    await sleep(300)
    const handles = page.locator('[data-testid=t2] .ssg-row-drag-handle')
    check('dragHandles', await handles.count())
    const h0 = await handles.first().boundingBox()
    const target = await (await cell(page, 't2', 4, 'name')).boundingBox()
    await page.mouse.move(h0.x + h0.width / 2, h0.y + h0.height / 2)
    await page.mouse.down()
    await page.mouse.move(h0.x + h0.width / 2, target.y + target.height - 4, { steps: 12 })
    await page.mouse.up()
    await sleep(600)
    check('rowsAfterDrag', await page.evaluate(() => window.__app.rows2().slice(0, 6).map((r) => r.id)))
  } else if (feature === 'menu-custom' || feature === 'menu-standard') {
    await page.evaluate(() => window.__app.t2().setScrollPosition({ top: 0 }))
    await sleep(400)
    await (await cell(page, 't2', 3, 'name')).click({ button: 'right' })
    await sleep(500)
    const items = await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem], [role=menu] .ssg-menu-label')].map((el) => el.textContent.trim()))
    check('menuItems', items)
    if (feature === 'menu-custom') {
      await page.getByRole('menuitem', { name: 'この行を記録' }).click()
      await sleep(300)
      check('menuLog', (await appLog(page)).filter((l) => l.includes('menu:log-row')))
    } else {
      const before = await page.evaluate(() => window.__app.rows2().length)
      await page.getByRole('menuitem', { name: /下に行を挿入/ }).click()
      await sleep(300)
      check('insertBelow', { before, after: await page.evaluate(() => window.__app.rows2().length) })
    }
  } else if (feature === 'rowEdit') {
    await (await cell(page, 't2', 7, 'name')).dblclick()
    await sleep(400)
    check('strip', await page.evaluate(() => document.querySelector('[data-testid=t2] .ssg-row-edit-strip')?.textContent ?? null))
    await page.keyboard.press('Control+a')
    await page.keyboard.press('Delete')
    await page.keyboard.press('Enter')
    await sleep(400)
    check('validateRowError', await page.evaluate(() => document.querySelector('[data-testid=t2] .ssg-row-edit-strip')?.textContent ?? null))
    await page.keyboard.press('Escape')
    await sleep(300)
    check('rowEditLog', (await appLog(page)).filter((l) => l.includes('rowEdit')))
  } else if (feature === 'pagination') {
    check('pager', await page.evaluate(() => document.querySelector('[data-testid=t2] .ssg-pager')?.textContent ?? null))
    check('pageInfo', await page.evaluate(() => window.__app.t2().getPageInfo()))
    await page.locator('[data-testid=t2] .ssg-pager-button--next').click()
    await sleep(400)
    check('pageInfoAfterNext', await page.evaluate(() => window.__app.t2().getPageInfo()))
  } else if (feature === 'newRow') {
    await page.evaluate(() => window.__app.t2().focusNewRow())
    await sleep(400)
    check('newRowEl', await page.evaluate(() => !!document.querySelector('[data-testid=t2] [data-ssg-new-row]')))
    const before = await page.evaluate(() => window.__app.rows2().length)
    await page.keyboard.type('NEWNAME')
    await page.keyboard.press('Enter')
    await sleep(500)
    check('newRowAdded', { before, after: await page.evaluate(() => window.__app.rows2().length), last: await page.evaluate(() => window.__app.rows2().at(-1).name) })
  } else if (feature === 'find') {
    await (await cell(page, 't2', 1, 'name')).click()
    await page.keyboard.press('Control+f')
    await sleep(400)
    check('findBar', await page.evaluate(() => !!document.querySelector('[data-testid=t2] .ssg-find-bar, .ssg-find-bar')))
    await page.keyboard.type('製品 12')
    await sleep(800)
    check('findCount', await page.evaluate(() => document.querySelector('.ssg-find-bar-count')?.textContent ?? null))
  }
  await page.screenshot({ path: `/tmp/dogfood-lazy/shots/s2-${feature}-${out.entry}.png` })
} catch (error) {
  out.error = String(error).slice(0, 500)
  await page.screenshot({ path: `/tmp/dogfood-lazy/shots/s2-${feature}-error.png` }).catch(() => {})
}
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 220) }))
console.log(JSON.stringify(out, null, 1))
await browser.close()