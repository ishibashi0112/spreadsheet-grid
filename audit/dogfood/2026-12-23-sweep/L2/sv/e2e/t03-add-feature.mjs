// 表ができた後に機能を 1 つ足す: 作り直されないか・状態が残るか・機能が効くか・読んだファイル
import { open, waitGrid, sleep, short, solidNotices } from './lib.mjs'

const CHECKS = {
  find: async (page) => {
    await page.evaluate(() => window.__grid.openFind('ボールペン'))
    await sleep(800)
    return { bar: await page.locator('.ssg-find-bar').count(), marks: await page.locator('.ssg-find-mark').count() }
  },
  pagination: async (page) => ({ pageInfo: await page.evaluate(() => window.__grid.getPageInfo()), pager: await page.locator('.ssg-pager').count() }),
  columnGroups: async (page) => ({ groupCells: await page.locator('.ssg-col-group-cell').count() }),
  totalRow: async (page) => ({ totalRow: await page.locator('.ssg-total-row').count(), text: (await page.locator('.ssg-total-row').first().innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 80) }),
  fillHandle: async (page) => {
    await page.evaluate(() => window.__grid.scrollToTop())
    await sleep(600)
    const h = page.locator('.ssg-fill-handle').first()
    const count = await page.locator('.ssg-fill-handle').count()
    let filled = null
    if (count) {
      // 範囲 (5..7, 1..3) の右下の四角を 3 行下へ引く
      const box = await h.boundingBox()
      await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2)
      await page.mouse.down()
      await page.mouse.move(box.x + box.width / 2, box.y + 100, { steps: 8 })
      await page.mouse.up()
      await sleep(600)
      filled = await page.evaluate(() => window.__app.getRows().slice(5, 12).map((r) => r.name))
    }
    return { fillHandle: count, filled }
  },
  contextMenuStandard: async (page) => {
    const cell = page.locator('.ssg-root [role="gridcell"]').nth(12)
    await cell.click({ button: 'right' })
    await sleep(800)
    const items = await page.locator('[role="menu"] [role^="menuitem"]').allInnerTexts()
    await page.keyboard.press('Escape')
    return { menuItems: items.slice(0, 6) }
  },
  trackChanges: async (page) => {
    await page.evaluate(() => { window.__grid.setActiveCell({ row: 0, col: 1 }); window.__grid.focus() })
    await page.keyboard.type('ChangeX')
    await page.keyboard.press('Enter')
    await sleep(800)
    return { unsaved: await page.locator('.ssg-body-cell--unsaved').count(), changes: await page.locator('#changes').innerText(), getChanges: await page.evaluate(() => window.__grid.getChanges().rows?.length ?? window.__grid.getChanges()) }
  },
  treeData: async (page) => ({ toggles: await page.locator('.ssg-tree-toggle').count(), rowCounts: await page.evaluate(() => window.__grid.getRowCounts()) }),
  headerFilters: async (page) => ({ row: await page.locator('.ssg-header-filter-row').count() }),
  spanRows: async (page) => ({ spanned: await page.locator('.ssg-body-cell--spanned').count() }),
  conditionalFormat: async (page) => ({ bars: await page.locator('.ssg-cf-bar').count() }),
  pinnedTopRows: async (page) => ({ pinned: await page.locator('.ssg-pinned-row').count() }),
  newRow: async (page) => {
    const ok = await page.evaluate(() => window.__grid.focusNewRow())
    await sleep(800)
    return { focusNewRow: ok, newRow: await page.locator('.ssg-body-row--new').count() }
  },
  rangeDecorations: async (page) => {
    await page.evaluate(() => window.__grid.scrollToTop())
    await sleep(600)
    return { deco: await page.locator('.ssg-range-decoration').count() }
  },
  rowEdit: async (page) => {
    const ok = await page.evaluate(() => window.__grid.startEditing(1, 1))
    await sleep(800)
    const r = { startEditing: ok, strip: await page.locator('.ssg-row-edit-strip').count(), editing: await page.locator('.ssg-body-row--row-editing').count() }
    await page.keyboard.press('Escape')
    return r
  },
}

async function settle(page, timeout = 30000) {
  const end = Date.now() + timeout
  let calm = 0
  while (Date.now() < end) {
    const busy = await page.evaluate(() => !!document.querySelector('.ssg-root--loading, .ssg-root [aria-busy="true"], .ssg-root[aria-busy="true"]'))
    calm = busy ? 0 : calm + 1
    if (calm >= 4) return true
    await sleep(250)
  }
  return false
}

export async function runOne(key, { quiet = false } = {}) {
  const { browser, page, consoleMsgs, errors, requests } = await open('/')
  await waitGrid(page)
  await sleep(2500)
  // 状態を作る: 編集(元に戻すの履歴)→ 範囲の選択 → スクロール
  await page.evaluate(() => { window.__grid.setActiveCell({ row: 2, col: 1 }); window.__grid.focus() })
  await page.keyboard.type('EditA')
  await page.keyboard.press('Enter')
  await sleep(400)
  await page.evaluate(() => {
    window.__grid.selectRange({ start: { row: 5, col: 1 }, end: { row: 7, col: 3 } }, { scrollIntoView: false })
  })
  await sleep(400)
  await page.evaluate(() => {
    window.__grid.setScrollPosition({ top: 1200, left: 40 })
    window.__rootBefore = document.querySelector('.ssg-root')
    window.__gridBefore = window.__grid
  })
  await sleep(600)
  const before = await page.evaluate(() => ({
    active: window.__grid.getActiveCell(), sel: window.__grid.getSelection(), scroll: window.__grid.getScrollPosition(),
    canUndo: window.__grid.canUndo(), logLen: window.__log.length, row2: window.__app.getRows()[2].name,
  }))
  requests.length = 0
  const noticeStart = consoleMsgs.length
  const t0 = Date.now()
  await page.evaluate((k) => window.__app.setFeature(k, true), key)
  const busySeen = await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => r(!!document.querySelector('.ssg-root--loading')))))
  const settled = await settle(page)
  const ms = Date.now() - t0
  const after = await page.evaluate(() => ({
    sameRoot: window.__rootBefore === document.querySelector('.ssg-root'), rootConnected: window.__rootBefore.isConnected,
    sameHandle: window.__gridBefore === window.__grid,
    active: window.__grid.getActiveCell(), sel: window.__grid.getSelection(), scroll: window.__grid.getScrollPosition(), canUndo: window.__grid.canUndo(),
    newLog: window.__log.slice(0), roots: document.querySelectorAll('.ssg-root').length,
  }))
  after.newLog = after.newLog.slice(before.logLen).filter((e) => e.kind !== 'activeCell' || true)
  const check = CHECKS[key] ? await CHECKS[key](page).catch((e) => ({ checkError: String(e).slice(0, 200) })) : null
  // 元に戻す: 最初の編集まで戻るか
  const undo = await page.evaluate(async () => {
    const before = window.__app.getRows()[2].name
    let n = 0
    while (window.__grid.canUndo() && n < 5) { window.__grid.undo(); n++ }
    await new Promise((r) => setTimeout(r, 300))
    return { before, after: window.__app.getRows()[2].name, undos: n }
  })
  const res = {
    key, settled, ms, busySeen, before, after, check, undo,
    loaded: requests.filter((u) => u.includes('spreadsheet-grid') || u.includes('/assets/')).map(short).map((u) => u.replace(/.*\/dist\//, '')),
    notices: solidNotices(consoleMsgs.slice(noticeStart)), errors,
  }
  if (!quiet) console.log(JSON.stringify(res, null, 1))
  await page.screenshot({ path: `/tmp/dogfood-lazy/solid-vite-shots/03-${key}.png` })
  await browser.close()
  return res
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const keys = process.argv.slice(2)
  for (const k of keys) await runOne(k)
}