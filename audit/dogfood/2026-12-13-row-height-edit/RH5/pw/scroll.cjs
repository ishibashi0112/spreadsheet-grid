// 行ごとの高さとスクロール・キー操作
const { open, rowRects, checkRows, activeInfo } = require('./lib.cjs')
const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal'
const results = []
const check = (name, ok, detail) => { results.push({ name, ok }); console.log(`${ok ? 'OK ' : 'NG '} ${name}${detail !== undefined ? ' :: ' + JSON.stringify(detail) : ''}`) }

async function snapshotView(page) {
  return page.evaluate(() => {
    const root = document.querySelector('.ssg-root')
    const sc = root.querySelector('.ssg-scroll-container')
    const scR = sc.getBoundingClientRect()
    // 列見出しの下端
    const hdr = [...root.querySelectorAll('.ssg-header-row, [role="row"][aria-rowindex="1"]')].map((e) => e.getBoundingClientRect().bottom)
    const headerBottom = Math.max(...hdr, scR.top)
    // 横スクロールバーぶんを引いた本体の下端
    const bodyBottom = scR.top + sc.clientHeight
    const active = root.querySelector('.ssg-active-cell, .ssg-body-cell--active, [aria-selected="true"]')
    const activeCellEl = root.querySelector('[role="gridcell"][tabindex="0"], .ssg-body-cell.ssg-body-cell--active')
    const rows = [...root.querySelectorAll('.ssg-body-row[data-row-index]')].filter((e) => e.closest('[data-pane]')?.getAttribute('data-pane') === 'left').map((e) => {
      const r = e.getBoundingClientRect()
      return { idx: +e.getAttribute('data-row-index'), key: +e.getAttribute('data-row-key'), aria: +e.getAttribute('aria-rowindex'), top: r.top, bottom: r.bottom, h: r.height }
    }).sort((a, b) => a.top - b.top)
    const visible = rows.filter((r) => r.bottom > headerBottom + 0.5 && r.top < bodyBottom - 0.5)
    return { headerBottom, bodyBottom, scrollTop: sc.scrollTop, scrollHeight: sc.scrollHeight, rows, visible }
  })
}

async function activeRowKey(page) {
  return page.evaluate(() => {
    const st = window.__rh5.grid().getState ? null : null
    const el = document.querySelector('.ssg-root [aria-selected="true"]')
    return el ? +el.closest('.ssg-body-row')?.getAttribute('data-row-key') : null
  })
}

async function verify(page, label, opts = {}) {
  await page.waitForTimeout(opts.wait ?? 350)
  const v = await snapshotView(page)
  const probs = []
  for (let i = 0; i < v.visible.length; i++) {
    const r = v.visible[i]
    const e = await page.evaluate((id) => window.__rh5.expectH(id), r.key)
    if (e != null && Math.abs(r.h - e) > 0.6) probs.push(`h key${r.key}=${r.h.toFixed(2)} exp ${e}`)
    if (i > 0) {
      const p = v.visible[i - 1]
      if (Math.abs(r.top - p.bottom) > 0.6) probs.push(`gap ${(r.top - p.bottom).toFixed(2)} @${p.idx}->${r.idx}`)
      if (r.aria !== p.aria + 1) probs.push(`aria ${p.aria}->${r.aria}`)
      if (r.idx !== p.idx + 1) probs.push(`idx ${p.idx}->${r.idx}`)
    }
  }
  let activeOk = true
  let activeDetail = null
  if (opts.activeKey !== undefined) {
    const k = opts.activeKey === 'auto' ? await page.evaluate(() => { const el = document.querySelector('.ssg-root [aria-selected="true"]'); return el ? +el.closest('.ssg-body-row')?.getAttribute('data-row-key') : null }) : opts.activeKey
    const ar = v.rows.find((r) => r.key === k)
    activeOk = !!ar && ar.top >= v.headerBottom - 0.6 && ar.bottom <= v.bodyBottom + 0.6
    activeDetail = ar ? { key: k, top: +ar.top.toFixed(1), bottom: +ar.bottom.toFixed(1), headerBottom: +v.headerBottom.toFixed(1), bodyBottom: +v.bodyBottom.toFixed(1) } : { key: k, notRendered: true }
  }
  const first = v.visible[0], last = v.visible[v.visible.length - 1]
  check(`${label}: 行の並び・高さ`, probs.length === 0, probs.length ? probs.slice(0, 6) : { first: first?.idx, last: last?.idx, scrollTop: Math.round(v.scrollTop), scrollHeight: v.scrollHeight })
  if (opts.activeKey !== undefined) check(`${label}: アクティブの行が全部見える`, activeOk, activeDetail)
  return v
}

;(async () => {
  const { browser, page, consoleMsgs } = await open(url)
  const total = await page.evaluate(() => window.__rh5.rows().length)
  console.log('rows:', total)
  // 最初のセルを押す
  const c = await page.evaluate(() => { const el = document.querySelector('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]'); const r = el.getBoundingClientRect(); return { x: r.left + 20, y: r.top + r.height / 2 } })
  await page.mouse.click(c.x, c.y)
  await verify(page, 'start', { activeKey: 1 })
  for (let i = 1; i <= 8; i++) {
    await page.keyboard.press('PageDown')
    await verify(page, `PageDown ${i}`, { activeKey: 'auto', wait: 150 })
  }
  for (let i = 1; i <= 3; i++) { await page.keyboard.press('PageUp'); await verify(page, `PageUp ${i}`, { activeKey: 'auto', wait: 150 }) }
  // ↓ を 40 回
  for (let i = 0; i < 40; i++) await page.keyboard.press('ArrowDown')
  await verify(page, 'ArrowDown x40', { activeKey: 'auto' })
  await page.keyboard.press('Control+End')
  let v = await verify(page, 'Ctrl+End', { activeKey: total })
  await page.keyboard.press('Control+Home')
  await verify(page, 'Ctrl+Home', { activeKey: 1 })
  for (const n of [0, 1, Math.floor(total / 2), total - 1]) {
    await page.evaluate((n) => window.__rh5.grid().scrollToRow(n, { align: 'start' }), n)
    v = await verify(page, `scrollToRow(${n}, start)`)
    const top = v.visible[0]
    check(`scrollToRow(${n}) 先頭の行`, top && (top.idx === n || (n === total - 1 && v.visible.some((r) => r.idx === n))), { firstVisible: top?.idx, topPx: top && +(top.top - v.headerBottom).toFixed(2) })
  }
  await page.evaluate(() => window.__rh5.grid().scrollToRow(12345, { align: 'center' }))
  await verify(page, 'scrollToRow(12345, center)')
  // ホイール
  await page.mouse.move(700, 500)
  for (let i = 0; i < 15; i++) { await page.mouse.wheel(0, 300); await page.waitForTimeout(30) }
  await verify(page, 'wheel x15')
  // スクロールバーのつまみを引く(縦のスクロールバー = scroll container の右端)
  const sb = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); const r = sc.getBoundingClientRect(); return { x: r.right - 6, top: r.top, bottom: r.bottom, sw: sc.offsetWidth - sc.clientWidth } })
  console.log('scrollbar:', sb)
  if (sb.sw > 0) {
    // つまみの位置を探す: scrollTop の割合
    const st = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container'); return { t: sc.scrollTop, h: sc.scrollHeight, c: sc.clientHeight } })
    const trackH = sb.bottom - sb.top - 30
    const thumbY = sb.top + 15 + (st.t / (st.h - st.c)) * trackH * (1 - st.c / st.h) + 5
    await page.mouse.move(sb.x, thumbY)
    await page.mouse.down()
    for (let y = thumbY; y < sb.bottom - 5; y += 40) { await page.mouse.move(sb.x, y); await page.waitForTimeout(20) }
    await page.mouse.move(sb.x, sb.bottom + 50)
    await page.mouse.up()
    v = await verify(page, 'scrollbar drag to bottom')
    console.log('   last visible idx', v.visible[v.visible.length - 1]?.idx, 'scrollTop', v.scrollTop, '/', v.scrollHeight)
  }
  // 検索
  await page.mouse.click(c.x, 200)
  await page.keyboard.press('Control+F')
  await page.waitForTimeout(200)
  const target = `EQ-${String(Math.min(total, 15000)).padStart(5, '0')}`
  await page.keyboard.type(target)
  await page.keyboard.press('Enter')
  await page.waitForTimeout(2000)
  v = await verify(page, `find ${target}`, { activeKey: 'auto' })
  await page.keyboard.press('Escape')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH5/shots/scroll-end.png' })
  console.log('--- console ---\n' + consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('DevTools')).map((m) => m.split('\n')[0]).join('\n'))
  console.log(`=== ${results.filter((r) => r.ok).length}/${results.length}`)
  await browser.close()
})().catch((e) => { console.error(e); process.exit(1) })
