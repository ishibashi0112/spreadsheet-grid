// clientSide: 背の高い行での検索の移動・行の矩形と getRowHeight の照合
const { open, sleep, cellLocator, cellText, logs, clearLogs, strip, active } = require('./lib.cjs')
const expectH = (note) => (note.length > 60 ? 88 : note.length > 20 ? 56 : 36)
async function checkRows(page, label) {
  const r = await page.evaluate(() => {
    const body = document.querySelector('.ssg-root [role="grid"]')
    const header = document.querySelector('.ssg-header-row, [role="row"][aria-rowindex="1"]')
    const hb = header ? header.getBoundingClientRect() : null
    const rows = [...document.querySelectorAll('.ssg-body-row[data-row-index][data-pane="center"]')]
      .map((el) => ({ idx: +el.dataset.rowIndex, key: el.dataset.rowKey, aria: +el.getAttribute('aria-rowindex'), top: el.getBoundingClientRect().top, h: el.getBoundingClientRect().height }))
      .sort((a, b) => a.idx - b.idx)
    const notes = Object.fromEntries(window.__client.rows().map((r) => [r.id, r.note]))
    return { rows, notes, headerBottom: hb ? hb.bottom : null }
  })
  let bad = []
  for (let i = 0; i < r.rows.length; i++) {
    const row = r.rows[i]
    const want = row.key in r.notes ? (r.notes[row.key].length > 60 ? 88 : r.notes[row.key].length > 20 ? 56 : 36) : null
    if (want !== null && Math.abs(row.h - want) > 0.5) bad.push(`h idx${row.idx} ${row.h}!=${want}`)
    if (i > 0) {
      const prev = r.rows[i - 1]
      if (row.idx === prev.idx + 1 && Math.abs(prev.top + prev.h - row.top) > 0.5) bad.push(`gap idx${prev.idx}->${row.idx} ${prev.top + prev.h} vs ${row.top}`)
      if (row.aria !== prev.aria + (row.idx - prev.idx)) bad.push(`aria ${prev.aria}->${row.aria}`)
    }
  }
  console.log(`[${label}] rows ${r.rows.length} (${r.rows[0]?.idx}..${r.rows.at(-1)?.idx}) headerBottom=${r.headerBottom} problems=${bad.length} ${bad.slice(0, 5).join('; ')}`)
}
async function currentVisible(page) {
  return page.evaluate(() => {
    const m = document.querySelector('.ssg-find-mark--current')
    const viewport = document.querySelector('.ssg-root [role="grid"]')
    if (!m) return 'no current mark'
    const cell = m.closest('.ssg-body-cell')
    const row = m.closest('.ssg-body-row')
    const cb = cell.getBoundingClientRect()
    const header = [...document.querySelectorAll('[role="columnheader"]')].map((h) => h.getBoundingClientRect().bottom).reduce((a, b) => Math.max(a, b), 0)
    const bar = document.querySelector('.ssg-bottom-bar, .ssg-bar--bottom, [class*="bottom-bar"]')
    const bottomLimit = bar ? bar.getBoundingClientRect().top : window.innerHeight
    const scroller = document.querySelector('.ssg-root [data-ssg-scroller], .ssg-shell')
    return { idx: row.dataset.rowIndex, aria: row.getAttribute('aria-rowindex'), top: cb.top, bottom: cb.bottom, headerBottom: header, bottomLimit, fully: cb.top >= header - 0.5 && cb.bottom <= bottomLimit + 0.5 }
  })
}
;(async () => {
  const { browser, page, consoleMsgs } = await open('', 'client')
  await page.waitForSelector('.ssg-body-row[data-row-index="0"]')
  await sleep(500)
  await checkRows(page, 'top')
  // 検索: 「上長」(備考の長い行 = 88px の行だけに当たる)
  await (await cellLocator(page, 0, 'code')).click()
  await page.keyboard.press('Control+f')
  await page.keyboard.type('上長', { delay: 20 })
  await sleep(800)
  const fc = (await logs(page, 'client')).filter((e) => e.type === 'findChange').at(-1)
  console.log('find:', JSON.stringify(fc?.data))
  for (let i = 0; i < 12; i++) {
    await page.keyboard.press('Enter')
    await sleep(250)
    const v = await currentVisible(page)
    if (!v.fully) console.log('  NOT fully visible at step', i, JSON.stringify(v))
  }
  console.log('after 12 next:', JSON.stringify(await currentVisible(page)))
  await checkRows(page, 'after find next')
  // 前へを 5 回
  for (let i = 0; i < 5; i++) {
    await page.keyboard.press('Shift+Enter')
    await sleep(250)
    const v = await currentVisible(page)
    if (!v.fully) console.log('  prev NOT fully visible at step', i, JSON.stringify(v))
  }
  // 遠い当たり: C002999 を検索
  await page.keyboard.press('Control+a')
  await page.keyboard.type('C002999', { delay: 20 })
  await sleep(800)
  console.log('far match:', JSON.stringify(await currentVisible(page)))
  await checkRows(page, 'far')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t9-far.png' })
  await page.keyboard.press('Escape')
  // Ctrl+End / Ctrl+Home / PageDown
  await page.keyboard.press('Control+Home')
  await sleep(300)
  await checkRows(page, 'ctrl+home')
  for (let i = 0; i < 8; i++) { await page.keyboard.press('PageDown'); await sleep(120) }
  await sleep(300)
  const act = await page.evaluate(() => { const c = document.querySelector('.ssg-active-cell, [class*="active-cell"]'); const b = c?.getBoundingClientRect(); return b ? { top: b.top, bottom: b.bottom, h: b.height } : null })
  console.log('active after PageDown x8', JSON.stringify(act), JSON.stringify(await page.evaluate(() => window.__client.grid.current.getActiveCell?.())))
  await checkRows(page, 'pagedown')
  await page.keyboard.press('Control+End')
  await sleep(400)
  await checkRows(page, 'ctrl+end')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH4/shots/t9-end.png' })
  console.log(consoleMsgs.filter((m) => !m.includes('vite') && !m.includes('DevTools')).join('\n'))
  await browser.close()
})()
