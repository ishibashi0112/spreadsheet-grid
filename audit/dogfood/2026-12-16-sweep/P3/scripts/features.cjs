// 全機能の動き(dev / StrictMode / React 18)。手順ごとに結果を出し、コンソールを集める
// node features.cjs <url> <label>
const { open, settle, openColumnMenu, clickMenuItem } = require('./lib.cjs')
;(async () => {
  const [url, label, onlyArg] = process.argv.slice(2); const only = onlyArg ? onlyArg.split(',') : null
  const { browser, page, consoleLog } = await open(url, { width: 1400, height: 900 })
  const out = (k, v) => console.log(label, k, typeof v === 'string' ? v : JSON.stringify(v))
  const step = async (name, fn) => { if (only && !only.includes(name)) return; try { const r = await fn(); out(name, r ?? 'ok') } catch (e) { out(name, 'FAIL ' + e.message.split('\n')[0].slice(0, 300)) } ; out(name + ':after', (await page.locator('.ssg-bar--top').innerText().catch(() => '')).replace(/\s+/g, ' ').slice(0, 70) + ' | focus=' + await page.evaluate(() => { const a = document.activeElement; return a ? a.tagName + (a.getAttribute('aria-label') ? '[' + a.getAttribute('aria-label') + ']' : '') + (a.className ? '.' + String(a.className).split(' ')[0] : '') : 'none' })) }
  const t0 = Date.now()
  await page.goto(url)
  const cellOf = (key, n) => page.locator(`[role=row]:not(.ssg-pinned-row):not(.ssg-total-row) .ssg-body-cell[data-ssg-col-key="${key}"]`).nth(n)
  await cellOf('temp', 3).waitFor({ timeout: 180000 })
  await settle(page, 5); await page.waitForTimeout(800)
  out('loadMs', Date.now() - t0)
  const topBar = () => page.locator('.ssg-bar--top').innerText().catch(() => '')
  const bottomBar = () => page.locator('.ssg-bar--bottom').innerText().catch(() => '')
  await step('initial', async () => ({
    pinnedTop: await page.locator('.ssg-pinned-rows--top .ssg-pinned-row').count(),
    pinnedBottom: await page.locator('.ssg-pinned-rows--bottom .ssg-pinned-row').count(),
    total: await page.locator('.ssg-total-row').count(),
    headerFilterInputs: await page.locator('.ssg-header-filter-input').count(),
    cfBar: await page.locator('.ssg-body-cell--cf-bar').count(),
    cfScale: await page.locator('.ssg-body-cell--cf-scale').count(),
    chips: await page.locator('.ssg-chip').count(),
    totalText: (await page.locator('.ssg-total-row').first().innerText()).replace(/\s+/g, ' ').slice(0, 200),
    pinnedBottomText: (await page.locator('.ssg-pinned-rows--bottom').first().innerText()).replace(/\s+/g, ' ').slice(0, 160),
    top: (await topBar()).replace(/\s+/g, ' ').slice(0, 200), bottom: (await bottomBar()).replace(/\s+/g, ' ').slice(0, 200),
  }))
  await page.screenshot({ path: `../shots/${label}-01-initial.png` })

  // 選択範囲の集計
  await step('selectionAggregates', async () => {
    const a = await cellOf('humidity', 1).boundingBox(); const b = await cellOf('current', 6).boundingBox()
    await page.mouse.move(a.x + 5, a.y + 5); await page.mouse.down(); await page.mouse.move(b.x + 5, b.y + 5, { steps: 6 }); await page.mouse.up()
    await settle(page, 3)
    return (await bottomBar()).replace(/\s+/g, ' ').slice(0, 240)
  })
  await page.screenshot({ path: `../shots/${label}-02-selection.png` })

  // 見出しのフィルター欄
  await step('headerFilter', async () => {
    const inp = page.locator('input[aria-label="温度 ℃ のフィルター"]')
    await inp.click(); await page.keyboard.type('>40'); await page.keyboard.press('Enter')
    const s = Date.now()
    await page.waitForFunction(() => /行\s*[\d,]+\s*\/\s*1,?000,?000/.test(document.querySelector('.ssg-bar--top')?.textContent ?? '') && !/行\s*1,?000,?000\s*\//.test(document.querySelector('.ssg-bar--top')?.textContent ?? ''), null, { timeout: 30000 }).catch(() => {})
    const ms = Date.now() - s
    const firstTemps = []
    for (let i = 0; i < 5; i++) firstTemps.push(await cellOf('temp', i).innerText())
    const r = { ms, top: (await topBar()).replace(/\s+/g, ' ').slice(0, 160), firstTemps, total: (await page.locator('.ssg-total-row').first().innerText()).replace(/\s+/g, ' ').slice(0, 120) }
    await page.screenshot({ path: `../shots/${label}-03-headerfilter.png` })
    await inp.click(); await page.keyboard.press('Control+a'); await page.keyboard.press('Backspace'); await page.keyboard.press('Enter'); await page.keyboard.press('Escape')
    await page.waitForTimeout(1500)
    r.afterClear = (await topBar()).replace(/\s+/g, ' ').slice(0, 80)
    return r
  })

  // Ctrl+F
  await step('find', async () => {
    const c = await cellOf('pressure', 2).boundingBox(); await page.mouse.click(c.x + 5, c.y + 5)
    await page.keyboard.press('Control+f'); await page.locator('.ssg-find-bar').waitFor({ timeout: 5000 })
    await page.keyboard.type('S-12345')
    await page.waitForTimeout(3000)
    const bar = (await page.locator('.ssg-find-bar').innerText()).replace(/\s+/g, ' ')
    await page.keyboard.press('Enter'); await page.waitForTimeout(500)
    const marks = await page.locator('.ssg-find-mark').count()
    await page.screenshot({ path: `../shots/${label}-04-find.png` })
    await page.keyboard.press('Escape'); await page.waitForTimeout(200)
    return { bar, marks, barOpenAfterEsc: await page.locator('.ssg-find-bar').count() }
  })

  // 編集と元に戻す(ハンドル)
  await step('editUndo', async () => {
    const c = cellOf('humidity', 2); const before = await c.innerText(); const b = await c.boundingBox()
    await page.mouse.click(b.x + 5, b.y + 5); await page.keyboard.type('77'); await page.keyboard.press('Enter'); await page.waitForTimeout(400)
    const after = await cellOf('humidity', 2).innerText()
    await page.locator('button:has-text("元に戻す")').click(); await page.waitForTimeout(400)
    const undone = await cellOf('humidity', 2).innerText()
    await page.locator('button:has-text("やり直す")').click(); await page.waitForTimeout(400)
    const redone = await cellOf('humidity', 2).innerText()
    return { before, after, undone, redone }
  })

  // フィルハンドル
  await step('fillHandle', async () => {
    const a = cellOf('current', 1); const b0 = await a.boundingBox()
    await page.mouse.click(b0.x + 5, b0.y + 5)
    await page.keyboard.press('Shift+ArrowDown'); await page.waitForTimeout(200)
    const vals0 = []; for (let i = 1; i <= 6; i++) vals0.push(await cellOf('current', i).innerText())
    const h = page.locator('.ssg-fill-handle').first(); await h.waitFor({ timeout: 3000 })
    const hb = await h.boundingBox()
    const target = await cellOf('current', 6).boundingBox()
    await page.mouse.move(hb.x + hb.width / 2, hb.y + hb.height / 2); await page.mouse.down()
    await page.mouse.move(hb.x + hb.width / 2, target.y + target.height / 2, { steps: 10 }); await page.mouse.up()
    await page.waitForTimeout(500)
    const vals1 = []; for (let i = 1; i <= 6; i++) vals1.push(await cellOf('current', i).innerText())
    await page.screenshot({ path: `../shots/${label}-05-fill.png` })
    await page.keyboard.press('Control+z'); await page.waitForTimeout(400)
    const vals2 = []; for (let i = 1; i <= 6; i++) vals2.push(await cellOf('current', i).innerText())
    return { vals0, vals1, afterUndo: vals2 }
  })

  // ライブ更新(highlightChanges と animateRows)
  await step('live', async () => {
    await page.locator('label:has-text("ライブ更新") input').check()
    let flashes = 0, maxChanged = 0
    for (let i = 0; i < 8; i++) { await page.waitForTimeout(400); const n = await page.locator('.ssg-body-cell--changed').count(); flashes += n; maxChanged = Math.max(maxChanged, n) }
    await page.screenshot({ path: `../shots/${label}-06-live.png` })
    // ライブ更新の間に編集して元に戻す
    const c = cellOf('pressure', 5); const before = await c.innerText(); const b = await c.boundingBox()
    await page.mouse.click(b.x + 5, b.y + 5); await page.keyboard.type('12'); await page.keyboard.press('Enter'); await page.waitForTimeout(2500)
    const after = await cellOf('pressure', 5).innerText()
    await page.keyboard.press('Control+z'); await page.waitForTimeout(1500)
    const undone = await cellOf('pressure', 5).innerText()
    await page.locator('label:has-text("ライブ更新") input').uncheck()
    return { flashes, maxChanged, before, after, undone }
  })

  // グループ化と集計
  await step('group', async () => {
    const s = Date.now()
    await page.locator('label:has-text("グループ化") input').check()
    await page.locator('[role=row][data-ssg-group-row]').first().waitFor({ timeout: 60000 })
    const ms = Date.now() - s
    await settle(page, 3)
    const groupRows = await page.locator('[role=row][data-ssg-group-row][data-pane=left]').count()
    const firstGroup = (await page.locator('[role=row][data-ssg-group-row]').first().innerText()).replace(/\s+/g, ' ').slice(0, 200)
    await page.screenshot({ path: `../shots/${label}-07-group.png` })
    const s2 = Date.now(); await page.locator('button:has-text("すべて折りたたむ")').click(); await settle(page, 3); const collapseMs = Date.now() - s2
    const collapsed = await page.locator('.ssg-group-toggle[aria-expanded=false]').count(); const topAfterCollapse = (await topBar()).replace(/\s+/g, ' ').slice(0, 60)
    await page.screenshot({ path: `../shots/${label}-08-group-collapsed.png` })
    const s3 = Date.now(); await page.locator('button:has-text("すべて展開")').click(); await settle(page, 3); const expandMs = Date.now() - s3
    // グループ中に並べ替え
    const s4 = Date.now(); await openColumnMenu(page, 'power'); await clickMenuItem(page, /降順で並び替え/); await settle(page, 5); const sortMs = Date.now() - s4
    const total = (await page.locator('.ssg-total-row').first().innerText()).replace(/\s+/g, ' ').slice(0, 160)
    await page.locator('label:has-text("グループ化") input').uncheck(); await settle(page, 5)
    return { ms, groupRows, firstGroup, collapseMs, collapsed, topAfterCollapse, expandMs, sortMs, total }
  })

  // 展開行
  await step('detail', async () => {
    const t = page.locator('.ssg-body-cell--detail-toggle').nth(2)
    const b = await t.boundingBox(); await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2)
    await page.locator('.ssg-detail-card').first().waitFor({ timeout: 5000 })
    await settle(page, 3)
    const nested = await page.locator('.ssg-detail-card .ssg-root').count()
    const nestedCells = await page.locator('.ssg-detail-card .ssg-body-cell').count()
    await page.screenshot({ path: `../shots/${label}-09-detail.png` })
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2); await page.waitForTimeout(400)
    return { nested, nestedCells, afterClose: await page.locator('.ssg-detail-card').count() }
  })

  // 列のドラッグ(live)
  await step('columnDragLive', async () => {
    const order0 = await page.evaluate(() => [...document.querySelectorAll('[role=columnheader][data-ssg-col-key]')].map((e) => e.getAttribute('data-ssg-col-key')).slice(0, 10))
    const h = page.locator('[role=columnheader][data-ssg-col-key="humidity"]')
    await h.hover(); await page.waitForTimeout(200)
    const grip = h.locator('.ssg-header-grip').first()
    const gb = (await grip.count()) ? await grip.boundingBox() : await h.boundingBox()
    const dest = await page.locator('[role=columnheader][data-ssg-col-key="vibration"]').boundingBox()
    await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down()
    await page.mouse.move(dest.x + dest.width - 5, gb.y + gb.height / 2, { steps: 20 })
    await page.screenshot({ path: `../shots/${label}-10-coldrag.png` })
    const floating = await page.locator('.ssg-col-dragging, .ssg-col-drag-float').count()
    await page.mouse.up(); await page.waitForTimeout(700)
    const order1 = await page.evaluate(() => [...document.querySelectorAll('[role=columnheader][data-ssg-col-key]')].map((e) => e.getAttribute('data-ssg-col-key')).slice(0, 10))
    return { grip: await grip.count(), floating, order0, order1 }
  })

  // 先頭へ / 末尾へ / Ctrl+End
  await step('handles', async () => {
    await page.locator('button:has-text("末尾へ")').click(); await settle(page, 5); await page.waitForTimeout(500)
    const lastRow = await page.evaluate(() => Math.max(...[...document.querySelectorAll('[role=row][aria-rowindex]')].map((e) => +e.getAttribute('aria-rowindex'))))
    await page.screenshot({ path: `../shots/${label}-11-bottom.png` })
    await page.locator('button:has-text("先頭へ")').click(); await settle(page, 5); await page.waitForTimeout(500)
    const firstRow = await page.evaluate(() => Math.min(...[...document.querySelectorAll('[role=row][aria-rowindex]')].map((e) => +e.getAttribute('aria-rowindex'))))
    return { lastRow, firstRow }
  })
  await page.waitForTimeout(500)
  const filtered = consoleLog.filter((l) => !/Download the React DevTools/.test(l))
  out('console', { count: filtered.length, items: filtered.slice(0, 30).map((s) => s.slice(0, 300)) })
  await browser.close()
})().catch((e) => { console.error('FEATURES FAIL', e); process.exit(1) })
