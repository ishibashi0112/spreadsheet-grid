const { open } = require('./lib.cjs')
const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&count=400000'
;(async () => {
  const { browser, page, consoleMsgs } = await open(url)
  const info = async (label) => {
    const r = await page.evaluate(() => {
      const root = document.querySelector('.ssg-root'); const sc = root.querySelector('.ssg-scroll-container')
      const sel = [...root.querySelectorAll('[aria-selected="true"]')].map((e) => ({ cls: e.className.slice(0, 60), row: e.closest('.ssg-body-row')?.getAttribute('data-row-key'), pane: e.closest('[data-pane]')?.getAttribute('data-pane') }))
      const left = [...root.querySelectorAll('[data-pane="left"] .ssg-body-row[data-row-key]')].map((e) => +e.getAttribute('data-row-key'))
      const center = [...root.querySelectorAll('[data-pane="center"] .ssg-body-row[data-row-key]')].map((e) => +e.getAttribute('data-row-key'))
      const st = window.__rh5.grid().getState?.()
      return { scrollTop: sc.scrollTop, sh: sc.scrollHeight, sel, leftRange: [Math.min(...left), Math.max(...left), left.length], centerRange: [Math.min(...center), Math.max(...center), center.length], active: document.activeElement?.className?.slice?.(0, 40) }
    })
    console.log(label, JSON.stringify(r))
  }
  const c = await page.evaluate(() => { const r = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); return { x: r.left + 400, y: r.top + 100 } })
  await page.mouse.click(c.x, 200)
  await page.keyboard.press('Control+End')
  await page.waitForTimeout(600)
  await info('after ctrl+end')
  await page.keyboard.press('Control+F'); await page.waitForTimeout(200)
  await page.keyboard.type('EQ-15000'); await page.keyboard.press('Enter')
  for (const w of [300, 800, 1500]) { await page.waitForTimeout(w); await info('find +' + w) }
  const bar = await page.evaluate(() => document.querySelector('.ssg-find-bar, [class*="find"]')?.textContent)
  console.log('bar', bar)
  await page.keyboard.press('Escape'); await page.waitForTimeout(500)
  await info('after esc')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH5/shots/probe10.png' })
  console.log(consoleMsgs.filter((m) => !m.includes('[vite]')).map((m) => m.split('\n')[0]).join('\n'))
  await browser.close()
})()
