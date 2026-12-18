// 使い方: node run.cjs <url> <label> <dsf> <out.json> [steps(カンマ区切りの接頭辞)]
'use strict'
const fs = require('fs')
const { chromium } = require('playwright')
const { INIT_SCRIPT, snapshotInPage } = require('./lib.cjs')

const [url, label, dsfArg, outPath, onlyArg] = process.argv.slice(2)
const dsf = Number(dsfArg || 1)
const only = onlyArg ? onlyArg.split(',') : null
const timings = {}

async function settle(page, timeoutMs) {
  return page.evaluate((t) => window.__settle(t), timeoutMs || 20000)
}

async function centerPoint(page, yOffset = 160) {
  return page.evaluate((yo) => {
    const root = document.querySelector('.ssg-root')
    const sc = root.querySelector('.ssg-scroll-container')
    const scr = sc.getBoundingClientRect()
    const rows = [...root.querySelectorAll('.ssg-header-row[data-pane]')]
    const last = (p) => rows.filter((r) => r.getAttribute('data-pane') === p).pop()
    const l = last('left')
    const r = last('right')
    const c = last('center')
    const L = l ? l.getBoundingClientRect().right : scr.left
    const R = r ? r.getBoundingClientRect().left : scr.right
    return { x: Math.round((L + Math.min(R, scr.right)) / 2), y: Math.round((c ? c.getBoundingClientRect().bottom : scr.top) + yo) }
  }, yOffset)
}

async function wheel(page, dx, dy = 0, times = 1) {
  const p = await centerPoint(page)
  await page.mouse.move(p.x, p.y)
  for (let i = 0; i < times; i++) await page.mouse.wheel(dx, dy)
}

async function setScroll(page, left, top) {
  await page.evaluate(({ left, top }) => {
    const sc = document.querySelector('.ssg-scroll-container')
    if (left === 'max') left = sc.scrollWidth
    if (left != null) sc.scrollLeft = left
    if (top != null) sc.scrollTop = top
  }, { left, top })
}

async function clickCell(page, rowIndex, key) {
  const cell = page.locator(`.ssg-body-row[data-row-index="${rowIndex}"] .ssg-body-cell[data-ssg-col-key="${key}"]`).first()
  await cell.click()
}

async function openColumnMenu(page, key) {
  const h = page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first()
  await h.hover()
  await h.locator('button[aria-haspopup="menu"]').click()
  await page.locator('.ssg-menu-item').first().waitFor()
}

async function menuItem(page, text) {
  await page.locator('.ssg-menu-item', { hasText: text }).first().click()
}

async function dragBy(page, locator, dx, steps = 12) {
  const box = await locator.boundingBox()
  if (!box) throw new Error('no box')
  const x = box.x + box.width / 2
  const y = box.y + box.height / 2
  await page.mouse.move(x, y)
  await page.mouse.down()
  for (let i = 1; i <= steps; i++) await page.mouse.move(x + (dx * i) / steps, y)
  await page.mouse.up()
}

async function resizeColumn(page, key, dx) {
  const h = page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first()
  await h.hover()
  await dragBy(page, h.locator('.ssg-header-resize'), dx)
}

async function dragHeader(page, key, dx) {
  const h = page.locator(`[role="columnheader"][data-ssg-col-key="${key}"]`).first()
  await h.hover()
  const grip = h.locator('.ssg-header-grip')
  await grip.waitFor({ state: 'visible' })
  await dragBy(page, grip, dx, 20)
}

async function firstVisibleCenterKey(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.ssg-root')
    const lp = [...root.querySelectorAll('.ssg-header-row[data-pane="left"]')].pop()
    const L = lp ? lp.getBoundingClientRect().right : 0
    const cells = [...root.querySelectorAll('[role="columnheader"][data-ssg-col-key]')].filter((c) => c.closest('[data-pane]').getAttribute('data-pane') === 'center')
    const v = cells.map((c) => [c.getAttribute('data-ssg-col-key'), c.getBoundingClientRect()]).filter(([, r]) => r.left >= L - 0.5).sort((a, b) => a[1].left - b[1].left)
    return v.length ? v[0][0] : null
  })
}

async function toolPanelToggle(page, text) {
  await page.locator('.ssg-toolpanel .ssg-chooser-toggle', { hasText: text }).first().click()
}

const STEPS = [
  ['a00-load', async () => {}],
  // 横にホイールで少しずつ
  ...Array.from({ length: 8 }, (_, i) => [`a${String(i + 1).padStart(2, '0')}-wheel+100`, async (page) => wheel(page, 100)]),
  ['a09-wheel+2500', async (page) => wheel(page, 2500)],
  ['a10-wheel+6000', async (page) => wheel(page, 6000)],
  ['a11-wheel-4000', async (page) => wheel(page, -4000)],
  ['a12-wheel+40000(end)', async (page) => wheel(page, 40000)],
  ['a13-wheel-3x40(small back at end)', async (page) => wheel(page, -40, 0, 3)],
  ['a14-wheel-60000(start)', async (page) => wheel(page, -60000)],
  ['a15-shift+wheel', async (page) => { await page.keyboard.down('Shift'); await wheel(page, 0, 600); await page.keyboard.up('Shift') }],
  ['a16-wheel-diagonal', async (page) => wheel(page, 800, 1500)],
  ['a17-wheel-burst20x150', async (page) => wheel(page, 150, 0, 20)],
  // スクロールバーの位置を直接書く
  ['b01-scrollLeft=5000', async (page) => setScroll(page, 5000)],
  ['b02-scrollLeft=12345', async (page) => setScroll(page, 12345)],
  ['b03-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['b04-scrollLeft=7777.5', async (page) => setScroll(page, 7777.5)],
  ['b05-scrollLeft=0', async (page) => setScroll(page, 0)],
  ['b06-scroll=9000,300000', async (page) => setScroll(page, 9000, 300000)],
  ['b07-scroll=quick-sequence', async (page) => { for (const x of [100, 3000, 15000, 200, 18000, 6400]) await setScroll(page, x) }],
  ['b08-scroll=0,0', async (page) => setScroll(page, 0, 0)],
  // キーボード
  ['c01-click-cell(2,name)', async (page) => clickCell(page, 2, 'name')],
  ['c02-End', async (page) => page.keyboard.press('End')],
  ['c03-Home', async (page) => page.keyboard.press('Home')],
  ['c04-Ctrl+Right', async (page) => page.keyboard.press('Control+ArrowRight')],
  ['c05-Ctrl+Left', async (page) => page.keyboard.press('Control+ArrowLeft')],
  ['c06-Right x25', async (page) => { for (let i = 0; i < 25; i++) await page.keyboard.press('ArrowRight') }],
  ['c07-Left x10', async (page) => { for (let i = 0; i < 10; i++) await page.keyboard.press('ArrowLeft') }],
  ['c08-Ctrl+End', async (page) => page.keyboard.press('Control+End')],
  ['c09-Ctrl+Home', async (page) => page.keyboard.press('Control+Home')],
  ['c10-Right x60 fast', async (page) => { for (let i = 0; i < 60; i++) await page.keyboard.press('ArrowRight', { delay: 0 }) }],
  ['c11-Home', async (page) => page.keyboard.press('Home')],
  // Tab で端まで
  ['d01-click-cell(1,name)', async (page) => clickCell(page, 1, 'name')],
  ['d02-Tab x40', async (page) => { for (let i = 0; i < 40; i++) await page.keyboard.press('Tab') }],
  ['d03-Tab x40', async (page) => { for (let i = 0; i < 40; i++) await page.keyboard.press('Tab') }],
  ['d04-Tab x40', async (page) => { for (let i = 0; i < 40; i++) await page.keyboard.press('Tab') }],
  ['d05-Tab x25(near end)', async (page) => { for (let i = 0; i < 25; i++) await page.keyboard.press('Tab') }],
  ['d06-Tab x10(leave grid)', async (page) => { for (let i = 0; i < 10; i++) await page.keyboard.press('Tab') }],
  ['d07-scroll=0', async (page) => setScroll(page, 0, 0)],
  // 列の幅を広げて縮める
  ['e01-resize s02 +200', async (page) => resizeColumn(page, 's02', 200)],
  ['e02-resize s02 -150', async (page) => resizeColumn(page, 's02', -150)],
  ['e03-scroll=8000', async (page) => setScroll(page, 8000)],
  ['e04-resize first visible +300', async (page) => { const k = await firstVisibleCenterKey(page); await resizeColumn(page, k, 300) }],
  ['e05-wheel+3000', async (page) => wheel(page, 3000)],
  ['e06-resize first visible -80', async (page) => { const k = await firstVisibleCenterKey(page); await resizeColumn(page, k, -80) }],
  ['e07-dblclick resize (autosize one)', async (page) => { const k = await firstVisibleCenterKey(page); const h = page.locator(`[role="columnheader"][data-ssg-col-key="${k}"]`).first(); await h.hover(); await h.locator('.ssg-header-resize').dblclick() }],
  ['e08-scroll=0', async (page) => setScroll(page, 0)],
  ['e09-autosize all (menu)', async (page) => {
    await openColumnMenu(page, 'name')
    const t = Date.now()
    await menuItem(page, 'すべての列の幅を自動調整')
    // 幅の自動調整は後から(時間を分けて)入るので、幅が変わるまで待つ
    await page.waitForFunction(() => { const w = window.__grid && window.__grid.getState().columnWidths; return w && Object.keys(w).length > 10 }, null, { timeout: 30000, polling: 'raf' })
    timings.autosizeMs = Date.now() - t
  }],
  ['e10-wheel+5000', async (page) => wheel(page, 5000)],
  ['e11-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['e12-scroll=0', async (page) => setScroll(page, 0)],
  // ツールパネルで列を隠して出す
  ['f01-open tool panel', async (page) => { await openColumnMenu(page, 'name'); await menuItem(page, '列の表示'); await page.locator('.ssg-toolpanel .ssg-chooser-toggle').first().waitFor() }],
  ['f02-hide 得意先', async (page) => toolPanelToggle(page, '得意先')],
  ['f03-hide group 売上', async (page) => { await page.locator('.ssg-toolpanel [data-chooser-group="sales"] > .ssg-chooser-group-heading .ssg-chooser-toggle').click() }],
  ['f04-hide 在庫 2 & 在庫 3', async (page) => { await toolPanelToggle(page, '在庫 2'); await toolPanelToggle(page, '在庫 3') }],
  ['f05-close panel', async (page) => page.keyboard.press('Escape')],
  ['f06-wheel+4000', async (page) => wheel(page, 4000)],
  ['f07-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['f08-scroll=0', async (page) => setScroll(page, 0)],
  ['f09-reopen & show all', async (page) => {
    await openColumnMenu(page, 'name'); await menuItem(page, '列の表示'); await page.locator('.ssg-toolpanel .ssg-chooser-toggle').first().waitFor()
    await toolPanelToggle(page, '得意先')
    await page.locator('.ssg-toolpanel [data-chooser-group="sales"] > .ssg-chooser-group-heading .ssg-chooser-toggle').click()
    await toolPanelToggle(page, '在庫 2'); await toolPanelToggle(page, '在庫 3')
  }],
  ['f10-close panel', async (page) => page.keyboard.press('Escape')],
  ['f11-wheel+2500', async (page) => wheel(page, 2500)],
  ['f12-scroll=0', async (page) => setScroll(page, 0)],
  // 列を並べ替える
  ['g01-scroll to misc', async (page) => setScroll(page, 5600)],
  ['g02-drag header (first visible) +420', async (page) => { const k = await firstVisibleCenterKey(page); await dragHeader(page, k, 420) }],
  ['g03-scroll=0', async (page) => setScroll(page, 0)],
  ['g04-drag region -260 (in group)', async (page) => dragHeader(page, 'region', -260)],
  ['g05-wheel+3000', async (page) => wheel(page, 3000)],
  ['g06-scroll=0', async (page) => setScroll(page, 0)],
  // 表を外して付け直す
  ['h01-scroll=6000', async (page) => setScroll(page, 6000)],
  ['h02-unmount', async (page) => page.click('[data-testid=toggle-mount]')],
  ['h03-mount', async (page) => page.click('[data-testid=toggle-mount]')],
  ['h04-wheel+3000 right after', async (page) => wheel(page, 3000)],
  ['h05-remount+immediate scrollLeft=10000', async (page) => {
    await page.click('[data-testid=toggle-mount]'); await page.click('[data-testid=toggle-mount]')
    await page.waitForSelector('.ssg-scroll-container')
    await setScroll(page, 10000)
  }],
  ['h06-remount+immediate wheel', async (page) => {
    await page.click('[data-testid=toggle-mount]'); await page.click('[data-testid=toggle-mount]')
    await page.waitForSelector('.ssg-scroll-container')
    await wheel(page, 2200)
  }],
  ['h07-scroll=0', async (page) => setScroll(page, 0)],
  // タブで隠して出し直す
  ['i01-scroll=4000', async (page) => setScroll(page, 4000)],
  ['i02-tab summary(hide)', async (page) => page.click('[data-testid=tab-summary]')],
  ['i03-tab grid(show)', async (page) => page.click('[data-testid=tab-grid]')],
  ['i04-wheel+2000 right after', async (page) => wheel(page, 2000)],
  ['i05-hide/show+immediate scrollLeft=15000', async (page) => {
    await page.click('[data-testid=tab-summary]'); await page.click('[data-testid=tab-grid]'); await setScroll(page, 15000)
  }],
  ['i06-hide/show+immediate wheel', async (page) => {
    await page.click('[data-testid=tab-summary]'); await page.click('[data-testid=tab-grid]'); await wheel(page, -2500)
  }],
  ['i07-hide, resize window, show', async (page) => {
    await page.click('[data-testid=tab-summary]')
    await page.setViewportSize({ width: 1000, height: 760 })
    await page.click('[data-testid=tab-grid]')
  }],
  ['i08-wheel+1200', async (page) => wheel(page, 1200)],
  ['i09-restore window', async (page) => page.setViewportSize({ width: 1400, height: 800 })],
  ['i10-scroll=0', async (page) => setScroll(page, 0)],
  // 表の幅を変える
  ['j01-width 700', async (page) => page.click('[data-testid=width-700]')],
  ['j02-wheel+1500', async (page) => wheel(page, 1500)],
  ['j03-width 1100', async (page) => page.click('[data-testid=width-1100]')],
  ['j04-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['j05-width full', async (page) => page.click('[data-testid=width-full]')],
  ['j06-wheel-3000', async (page) => wheel(page, -3000)],
  ['j07-width 700 then immediate wheel', async (page) => { await page.click('[data-testid=width-700]'); await wheel(page, 900) }],
  ['j08-width full', async (page) => page.click('[data-testid=width-full]')],
  ['j09-scroll=0', async (page) => setScroll(page, 0)],
  // 列の数を入れ替える
  ['k01-scroll=12000', async (page) => setScroll(page, 12000)],
  ['k02-cols 40', async (page) => page.click('[data-testid=cols-narrow]')],
  ['k03-wheel+1000', async (page) => wheel(page, 1000)],
  ['k04-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['k05-cols 150', async (page) => page.click('[data-testid=cols-wide]')],
  ['k06-wheel+3000', async (page) => wheel(page, 3000)],
  ['k07-scrollLeft=16000', async (page) => setScroll(page, 16000)],
  ['k08-cols 40 + immediate scrollLeft=2000', async (page) => { await page.click('[data-testid=cols-narrow]'); await setScroll(page, 2000) }],
  ['k09-cols 150 + immediate wheel', async (page) => { await page.click('[data-testid=cols-wide]'); await wheel(page, 4000) }],
  ['k10-scroll=0', async (page) => setScroll(page, 0)],
  // ウィンドウの大きさ
  ['l01-window 820x700', async (page) => page.setViewportSize({ width: 820, height: 700 })],
  ['l02-wheel+2000', async (page) => wheel(page, 2000)],
  ['l03-window 1920x1000', async (page) => page.setViewportSize({ width: 1920, height: 1000 })],
  ['l04-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['l05-window 600x700', async (page) => page.setViewportSize({ width: 600, height: 700 })],
  ['l06-wheel-1500', async (page) => wheel(page, -1500)],
  ['l07-window 1400x800', async (page) => page.setViewportSize({ width: 1400, height: 800 })],
  ['l08-scroll=0', async (page) => setScroll(page, 0, 0)],
  // 隠したまま付ける・狭い幅で付ける
  ['q01-scroll=5000', async (page) => setScroll(page, 5000)],
  ['q02-tab summary, unmount, mount(hidden)', async (page) => { await page.click('[data-testid=tab-summary]'); await page.click('[data-testid=toggle-mount]'); await page.evaluate(() => window.__settle()); await page.click('[data-testid=toggle-mount]') }],
  ['q03-resize window while hidden', async (page) => page.setViewportSize({ width: 1100, height: 760 })],
  ['q04-tab grid(show)', async (page) => page.click('[data-testid=tab-grid]')],
  ['q05-wheel+2500', async (page) => wheel(page, 2500)],
  ['q06-window 1400x800', async (page) => page.setViewportSize({ width: 1400, height: 800 })],
  ['q07-width 700, unmount, mount', async (page) => { await page.click('[data-testid=width-700]'); await page.click('[data-testid=toggle-mount]'); await page.evaluate(() => window.__settle()); await page.click('[data-testid=toggle-mount]') }],
  ['q08-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['q09-width full', async (page) => page.click('[data-testid=width-full]')],
  ['q10-wheel-4000', async (page) => wheel(page, -4000)],
  ['q11-hidden: cols 40, show', async (page) => { await page.click('[data-testid=tab-summary]'); await page.click('[data-testid=cols-narrow]'); await page.evaluate(() => window.__settle()); await page.click('[data-testid=tab-grid]') }],
  ['q12-hidden: cols 150, width 1100, show', async (page) => { await page.click('[data-testid=tab-summary]'); await page.click('[data-testid=cols-wide]'); await page.click('[data-testid=width-1100]'); await page.evaluate(() => window.__settle()); await page.click('[data-testid=tab-grid]') }],
  ['q13-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['q14-width full, scroll=0', async (page) => { await page.click('[data-testid=width-full]'); await setScroll(page, 0, 0) }],
  // 列のグループの開閉
  ['n01-collapse sales-q1', async (page) => page.locator('.ssg-col-group-cell[data-ssg-col-group="sales-q1"] button[aria-expanded]').first().click()],
  ['n02-wheel+2000', async (page) => wheel(page, 2000)],
  ['n03-scroll=0 & expand sales-q1', async (page) => { await setScroll(page, 0); await page.evaluate(() => window.__settle()); await page.locator('.ssg-col-group-cell[data-ssg-col-group="sales-q1"] button[aria-expanded]').first().click() }],
  ['n04-collapse qty-q2,qty-q3 (handle) & scrollLeft=max', async (page) => { await page.evaluate(() => { window.__grid.setColumnGroupOpen('qty-q2', false); window.__grid.setColumnGroupOpen('qty-q3', false) }); await setScroll(page, 'max') }],
  ['n05-expand qty-q2,qty-q3 (handle)', async (page) => page.evaluate(() => { window.__grid.setColumnGroupOpen('qty-q2', true); window.__grid.setColumnGroupOpen('qty-q3', true) })],
  ['n06-wheel-1500', async (page) => wheel(page, -1500)],
  ['n07-scroll=0', async (page) => setScroll(page, 0, 0)],
  // 列メニューで固定する / 外す
  ['o01-scroll=3600', async (page) => setScroll(page, 3600)],
  ['o02-pin first visible left', async (page) => { const k = await firstVisibleCenterKey(page); await openColumnMenu(page, k); await menuItem(page, '列の固定'); await menuItem(page, '左に固定') }],
  ['o03-wheel+2500', async (page) => wheel(page, 2500)],
  ['o04-pin first visible right', async (page) => { const k = await firstVisibleCenterKey(page); await openColumnMenu(page, k); await menuItem(page, '列の固定'); await menuItem(page, '右に固定') }],
  ['o05-scrollLeft=max', async (page) => setScroll(page, 'max')],
  ['o06-reset columns (menu)', async (page) => { await openColumnMenu(page, 'code'); await menuItem(page, '列のリセット') }],
  ['o07-wheel-800', async (page) => wheel(page, -800)],
  ['o08-scroll=0', async (page) => setScroll(page, 0, 0)],
  // Shift+Tab で戻る
  ['p01-click cell(3,status)', async (page) => clickCell(page, 3, 'status')],
  ['p02-Shift+Tab x30', async (page) => { for (let i = 0; i < 30; i++) await page.keyboard.press('Shift+Tab') }],
  ['p03-Shift+Tab x60', async (page) => { for (let i = 0; i < 60; i++) await page.keyboard.press('Shift+Tab') }],
  ['p04-Shift+Tab x70(leave)', async (page) => { for (let i = 0; i < 70; i++) await page.keyboard.press('Shift+Tab') }],
  ['p05-scroll=0', async (page) => setScroll(page, 0, 0)],
  // 列フィルターの値の一覧
  ['m01-open set filter 得意先', async (page) => { await openColumnMenu(page, 'customer'); await menuItem(page, 'フィルター…'); await page.locator('.ssg-filter-option').first().waitFor() }],
  ['m02-list wheel small x3', async (page) => { const b = await page.locator('.ssg-filter-list').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); for (let i = 0; i < 3; i++) await page.mouse.wheel(0, 60) }],
  ['m03-list scrollTop=30000', async (page) => page.evaluate(() => { document.querySelector('.ssg-filter-list').scrollTop = 30000 })],
  ['m04-list scrollTop=bottom', async (page) => page.evaluate(() => { const l = document.querySelector('.ssg-filter-list'); l.scrollTop = l.scrollHeight })],
  ['m05-list wheel up big', async (page) => { const b = await page.locator('.ssg-filter-list').boundingBox(); await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2); await page.mouse.wheel(0, -9000) }],
  ['m06-list fractional scrollTop=12345.5', async (page) => page.evaluate(() => { document.querySelector('.ssg-filter-list').scrollTop = 12345.5 })],
  ['m07-search 29', async (page) => { await page.locator('.ssg-filter-input').fill('29') }],
  ['m08-list scrollTop=bottom', async (page) => page.evaluate(() => { const l = document.querySelector('.ssg-filter-list'); l.scrollTop = l.scrollHeight })],
  ['m09-click 顧客2999', async (page) => page.locator('.ssg-filter-option', { hasText: '顧客2999 商事' }).first().click()],
  ['m10-search clear', async (page) => { await page.locator('.ssg-filter-input').fill('') }],
  ['m11-list scrollTop=bottom', async (page) => page.evaluate(() => { const l = document.querySelector('.ssg-filter-list'); l.scrollTop = l.scrollHeight })],
  ['m12-close filter', async (page) => { await page.locator('.ssg-filter-btn-primary').click() }],
  ['m13-wheel+5000', async (page) => wheel(page, 5000)],
  ['m14-scroll=0', async (page) => setScroll(page, 0, 0)],
  ['m15-reopen filter & clear', async (page) => {
    await openColumnMenu(page, 'customer'); await menuItem(page, 'フィルター…'); await page.locator('.ssg-filter-option').first().waitFor()
    await page.locator('.ssg-filter-btn-secondary').click()
  }],
  ['m16-close filter', async (page) => { const b = page.locator('.ssg-filter-btn-primary'); if (await b.count()) await b.click(); else await page.keyboard.press('Escape') }],
  ['m17-scrollLeft=max', async (page) => setScroll(page, 'max')],
]

;(async () => {
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: dsf })
  await context.addInitScript(INIT_SCRIPT)
  const page = await context.newPage()
  let cur = 'boot'
  const logs = []
  page.on('console', (m) => logs.push({ step: cur, type: m.type(), text: m.text() }))
  page.on('pageerror', (e) => logs.push({ step: cur, type: 'pageerror', text: e.message }))
  const t0 = Date.now()
  await page.goto(url)
  await page.waitForSelector('.ssg-scroll-container', { timeout: 120000 })
  const results = []
  for (const [name, fn] of STEPS) {
    if (only && !only.some((p) => name.startsWith(p))) continue
    cur = name
    const st = Date.now()
    let error = null
    try {
      await fn(page)
    } catch (e) {
      error = String(e && e.message ? e.message.split('\n')[0] : e)
    }
    let s1 = await settle(page)
    // 遅れて走る後処理(次のフレームの書き込みなど)も拾うため、もう一度待つ
    let s2 = await settle(page)
    const snap = await page.evaluate(snapshotInPage)
    const stepLogs = logs.filter((l) => l.step === name)
    results.push({ name, error, settle: [s1, s2], ms: Date.now() - st, snap, logs: stepLogs })
    process.stdout.write(`${label} ${name} ${Date.now() - st}ms${error ? ' ERR ' + error : ''}${s1.ok && s2.ok ? '' : ' SETTLE-TIMEOUT'}\n`)
  }
  fs.writeFileSync(outPath, JSON.stringify({ label, url, dsf, totalMs: Date.now() - t0, timings, results, bootLogs: logs.filter((l) => l.step === 'boot') }, null, 1))
  await browser.close()
})()