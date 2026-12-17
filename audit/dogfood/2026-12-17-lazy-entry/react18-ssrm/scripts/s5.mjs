// 表 1(SSRM): 書き戻し・保存の失敗・取得の失敗と再試行・keep の取り直し・後から機能を足す・外して付け直す
import { open, sleep, interesting, appLog, waitForGrid, step, markRoot, rootSame, cell } from './lib.mjs'

const DELAY = Number(process.argv[2] ?? 1500)
const { browser, page, consoleMessages } = await open({
  routes: async (p) => {
    await p.route(/\/(find|fillHandle|contextMenu|standardContextMenu)-[A-Za-z0-9_-]+\.js/, async (route) => {
      await sleep(DELAY)
      await route.continue()
    })
  },
})
const out = { entry: null }
const stats = () => page.evaluate(() => ({ ...window.__app.stats, lastUpdates: undefined }))
const cellText = (row, key) => page.evaluate(([row, key]) => document.querySelector(`[data-testid=t1] [role=row][data-row-index="${row}"] [data-ssg-col-key="${key}"]`)?.textContent ?? null, [row, key])
try {
  await waitForGrid(page, 't1')
  out.entry = await page.evaluate(() => window.__app.entry)
  await sleep(800)
  // 1. 書き戻し
  step.name = 'write'
  await (await cell(page, 't1', 0, 'qty')).click()
  await page.keyboard.type('777')
  await page.keyboard.press('Enter')
  await sleep(150)
  out.write_optimistic = await cellText(0, 'qty')
  await sleep(1200)
  out.write_saved = { cell: await cellText(0, 'qty'), stats: await stats() }
  // 2. 保存の失敗 → ロールバック
  step.name = 'writeFail'
  await page.evaluate(() => (window.__app.server.failSaves = true))
  await (await cell(page, 't1', 1, 'qty')).click()
  const before = await cellText(1, 'qty')
  await page.keyboard.type('999')
  await page.keyboard.press('Enter')
  await sleep(1500)
  out.writeFail = {
    before,
    after: await cellText(1, 'qty'),
    errorBar: await page.evaluate(() => document.querySelector('[data-testid=t1] .ssg-ssrm-error-bar')?.textContent ?? null),
    log: (await appLog(page)).filter((l) => l.includes('writeError')),
  }
  await page.evaluate(() => (window.__app.server.failSaves = false))
  // 3. 取得の失敗 → エラーバー → 再試行
  step.name = 'readFail'
  await page.evaluate(() => (window.__app.server.failReads = true))
  await page.evaluate(() => window.__app.t1().refreshServerSide())
  await sleep(1500)
  out.readFail = {
    errorBar: await page.evaluate(() => [...document.querySelectorAll('[data-testid=t1] .ssg-ssrm-error-bar')].map((e) => e.textContent)),
    log: (await appLog(page)).filter((l) => l.includes('loadError')).length,
  }
  await page.evaluate(() => (window.__app.server.failReads = false))
  const retry = page.locator('[data-testid=t1] .ssg-ssrm-error-bar-retry')
  out.readFail.retryButtons = await retry.count()
  if (out.readFail.retryButtons > 0) await retry.first().click()
  await sleep(1500)
  out.readFail.recovered = await cellText(0, 'code')
  // 4. keep の取り直し
  step.name = 'keep'
  await page.evaluate(() => window.__app.setT1({ refetch: 'keep' }))
  await sleep(300)
  await page.evaluate(() => (window.__app.server.readDelayMs = 1500))
  await page.evaluate(() => window.__app.t1().applyState({ sort: [{ columnKey: 'qty', direction: 'desc' }] }))
  await sleep(700)
  out.keep_during = await page.evaluate(() => ({
    refetching: document.querySelector('[data-testid=t1] .ssg-root')?.classList.contains('ssg-root--refetching'),
    bar: !!document.querySelector('[data-testid=t1] .ssg-refetch-bar'),
    first: document.querySelector('[data-testid=t1] [role=row][data-row-index="0"] [data-ssg-col-key="code"]')?.textContent,
  }))
  await sleep(2500)
  out.keep_after = await page.evaluate(() => ({
    refetching: document.querySelector('[data-testid=t1] .ssg-root')?.classList.contains('ssg-root--refetching'),
    firstQty: document.querySelector('[data-testid=t1] [role=row][data-row-index="0"] [data-ssg-col-key="qty"]')?.textContent,
    lastQuery: window.__app.stats.lastQuery,
  }))
  await page.evaluate(() => (window.__app.server.readDelayMs = 400))
  await page.evaluate(() => window.__app.t1().applyState({ sort: [] }))
  await sleep(1500)

  // 5. 後から機能を足す(選択・スクロールが残るか)
  step.name = 'addFeatures'
  await page.evaluate(() => window.__app.t1().setScrollPosition({ top: 1000 }))
  await sleep(1500)
  const vr = await page.evaluate(() => window.__app.t1().getVisibleRowRange())
  const r0 = vr.startIndex + 3
  await page.evaluate((r0) => window.__app.t1().selectRange({ start: { row: r0, col: 4 }, end: { row: r0 + 2, col: 5 } }), r0)
  await (await cell(page, 't1', r0, 'qty')).click({ modifiers: ['Shift'] }).catch(() => {})
  await page.evaluate((r0) => window.__app.t1().selectRange({ start: { row: r0, col: 4 }, end: { row: r0 + 2, col: 5 } }), r0)
  await sleep(200)
  const selBefore = await page.evaluate(() => JSON.stringify(window.__app.t1().getSelectionRanges()))
  const scrollBefore = await page.evaluate(() => window.__app.t1().getScrollPosition().top)
  await markRoot(page, 't1')
  const getRowsBefore = (await stats()).getRows
  await page.evaluate(() => window.__app.setT1({ find: true, fillHandle: true, contextMenu: 'standard' }))
  await sleep(400)
  out.add_during = await page.evaluate(() => ({ loading: document.querySelector('[data-testid=t1] .ssg-root')?.classList.contains('ssg-root--loading') }))
  await sleep(DELAY + 1200)
  out.add_after = {
    rootSame: (await rootSame(page, 't1')).same,
    selectionKept: (await page.evaluate(() => JSON.stringify(window.__app.t1().getSelectionRanges()))) === selBefore,
    scroll: [scrollBefore, await page.evaluate(() => window.__app.t1().getScrollPosition().top)],
    getRowsDelta: (await stats()).getRows - getRowsBefore,
    fillHandle: await page.locator('[data-testid=t1] .ssg-fill-handle').count(),
  }
  // フィルハンドルで SSRM の行を埋める
  step.name = 'fillSSRM'
  const updBefore = (await stats()).updateRows
  const fh = page.locator('[data-testid=t1] .ssg-fill-handle').first()
  if (await fh.count()) {
    const b = await fh.boundingBox()
    const target = await (await cell(page, 't1', r0 + 5, 'qty')).boundingBox()
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2)
    await page.mouse.down()
    await page.mouse.move(b.x + 2, target.y + target.height / 2, { steps: 8 })
    await page.mouse.up()
    await sleep(1500)
    out.fillSSRM = {
      updateRowsCalls: (await stats()).updateRows - updBefore,
      lastUpdates: await page.evaluate(() => window.__app.stats.lastUpdates.map((r) => [r.id, r.qty, r.price])),
    }
  }
  // 右クリック "standard" の項目(SSRM)
  step.name = 'menuSSRM'
  await page.evaluate((r0) => window.__app.t1().scrollToRow(r0, { align: 'center' }), r0)
  await sleep(500)
  await (await cell(page, 't1', r0, 'customer')).click({ button: 'right' })
  await sleep(500)
  out.menuSSRM = await page.evaluate(() => [...document.querySelectorAll('[role=menu] [role=menuitem]')].map((e) => e.textContent.trim()))
  await page.keyboard.press('Escape')
  // 検索
  step.name = 'findSSRM'
  await (await cell(page, 't1', r0, 'customer')).click()
  await page.keyboard.press('Control+f')
  await sleep(300)
  await page.keyboard.type('ORD-0000')
  await sleep(1000)
  out.findSSRM = await page.evaluate(() => document.querySelector('[data-testid=t1] .ssg-find-bar-count, .ssg-find-bar-count')?.textContent ?? null)
  await page.keyboard.press('Escape')

  // 6. serverSideRefreshToken
  step.name = 'token'
  const g0 = (await stats()).getRows
  await page.locator('[data-testid=t1-token]').click()
  await sleep(1500)
  out.tokenGetRows = (await stats()).getRows - g0

  // 7. 外して付け直す
  step.name = 'remount'
  await page.evaluate(() => window.__app.setT1({ mounted: false }))
  await sleep(500)
  const g1 = (await stats()).getRows
  await page.evaluate(() => window.__app.setT1({ mounted: true }))
  await sleep(50)
  out.remount_immediate = await page.evaluate(() => ({
    inert: !!document.querySelector('[data-testid=t1] [inert]'),
    ref: window.__app.t1() !== null,
  }))
  await waitForGrid(page, 't1')
  await sleep(1200)
  out.remount_after = { getRows: (await stats()).getRows - g1, first: await cellText(0, 'qty'), ref: await page.evaluate(() => window.__app.t1() !== null) }
} catch (error) {
  out.error = String(error).slice(0, 500)
  await page.screenshot({ path: `/tmp/dogfood-lazy/shots/s5-error.png` })
}
out.log = (await appLog(page)).slice(-12)
out.console = interesting(consoleMessages).map((m) => ({ step: m.step, type: m.type, text: m.text.slice(0, 260) }))
console.log(JSON.stringify(out, null, 1))
await browser.close()