// 新しい機能の表を実ブラウザで操作する
const { chromium } = require('playwright')
const { clickCell, dblCell, cellBox, settle } = require('./lib.cjs')
;(async () => {
  const port = process.argv[2] || 5816
  const browser = await chromium.launch()
  const context = await browser.newContext({ viewport: { width: 1400, height: 800 }, deviceScaleFactor: 1 })
  await context.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: `http://127.0.0.1:${port}` })
  const page = await context.newPage()
  const cons = []
  page.on('console', (m) => { if (!/vite|DevTools/.test(m.text())) cons.push(`[${m.type()}] ${m.text()}`) })
  page.on('pageerror', (e) => cons.push(`[pageerror] ${e.message}`))
  const k = page.keyboard
  await page.goto(`http://127.0.0.1:${port}/new.html`)
  await page.waitForSelector('.ssg-body-row')
  await settle(page, 400)
  const state = async (label) => {
    await settle(page)
    const s = await page.evaluate(() => {
      const log = window.__log.splice(0)
      const strip = document.querySelector('.ssg-row-edit-strip')
      const sb = strip?.getBoundingClientRect()
      const editing = [...document.querySelectorAll('.ssg-body-row--row-editing')].map((r) => r.getAttribute('data-row-index') + ':' + r.getAttribute('data-pane'))
      const errs = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key') + (c.getAttribute('aria-invalid') ? '*' : ''))
      const ae = document.activeElement
      const rows = [...document.querySelectorAll('[data-pane="center"].ssg-body-row')].map((r) => { const b = r.getBoundingClientRect(); return { i: Number(r.getAttribute('data-row-index')), a: r.getAttribute('aria-rowindex'), t: Math.round(b.top), h: Math.round(b.height) } }).filter((r) => r.t > 80 && r.t < 760).sort((p, q) => p.t - q.t)
      let gaps = []
      for (let i = 1; i < rows.length; i++) if (rows[i].t !== rows[i - 1].t + rows[i - 1].h) gaps.push(`${rows[i - 1].i}->${rows[i].i}`)
      return {
        log: log.map((l) => l.type === 'onRowEditStop' ? `stop(${l.reason},${l.changed},key=${l.rowKey})` : l.type === 'onRowsChange' ? 'RC' : l.type).join(' '),
        strip: strip ? { text: strip.innerText.replace(/\s+/g, ' '), top: Math.round(sb.top), bottom: Math.round(sb.bottom), left: Math.round(sb.left), right: Math.round(sb.right), role: strip.getAttribute('role'), label: strip.getAttribute('aria-label') } : null,
        editing,
        errs,
        active: ae ? `${ae.tagName}.${(ae.className || '').toString().slice(0, 30)}[${ae.getAttribute('aria-label') || ''}]=${'value' in ae ? ae.value : ''}` : null,
        gaps,
        heights: rows.slice(0, 8).map((r) => `${r.i}:${r.h}`).join(' '),
      }
    })
    console.log(`--- ${label}\n   ${JSON.stringify(s)}`)
    return s
  }
  await state('load')
  await dblCell(page, 1, 'name')
  await state('dblclick name row1')
  await k.press('Control+a')
  await k.type('六角ボルトX')
  await k.press('Tab')
  await state('typed + Tab')
  await k.press('Tab')
  await k.type('3')
  await state('qty typed 3')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH6/out/new-editing.png' })
  await k.press('Enter')
  await state('Enter save')
  const rows = await page.evaluate(() => window.__rows().slice(0, 3).map((r) => `${r.id}:${r.name}:${r.qty}`))
  console.log('rows', rows)
  // 検査エラー
  await dblCell(page, 2, 'name')
  await k.press('Control+a')
  await k.press('Backspace')
  await k.press('Enter')
  await state('empty name Enter (validate)')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH6/out/new-error.png' })
  await k.type('ナット')
  await state('typed fix')
  await clickCell(page, 6, 'qty')
  await state('click other row -> save')
  // 取消
  await dblCell(page, 3, 'qty')
  await k.press('Control+a')
  await k.type('77')
  await k.press('Tab')
  await k.type('88')
  await k.press('Escape')
  await state('Esc cancels all')
  // ほかの行の外を押す
  await dblCell(page, 4, 'name')
  await k.type('Z')
  await page.getByLabel('外の入力欄').click()
  await state('outside click saves')
  await k.press('Control+z')
  await state('Ctrl+Z in outer input (no effect expected)')
  await clickCell(page, 4, 'qty')
  await k.press('Control+z')
  await state('Ctrl+Z after save in grid')
  console.log(cons.join('\n'))
  await browser.close()
})()
