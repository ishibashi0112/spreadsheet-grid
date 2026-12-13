const L = require('./lib.cjs')
const { chromium } = require('playwright')
;(async () => {
  for (const kind of ['mantine', 'native']) {
    for (const target of (process.env.T ? process.env.T.split(',') : ['editor', 'checkbox', 'save', 'cancel'])) {
      const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 1000, height: 700 } })
      const errs = []; page.on('pageerror', (e) => errs.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.text().slice(0, 120)) })
      await page.goto('http://localhost:5801/repro/dialog.html?kind=' + kind, { waitUntil: 'networkidle' }); await page.waitForTimeout(600)
      const c = await page.evaluate(() => { const e = document.querySelector('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]'); const r = e.getBoundingClientRect(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 } })
      await page.mouse.dblclick(c.x, c.y); await page.waitForTimeout(150); await page.keyboard.type('X')
      if (target === 'checkbox') { await page.keyboard.press('Tab'); await page.keyboard.press('Tab') }
      if (target === 'save') { await page.keyboard.press('Tab'); await page.keyboard.press('Tab'); await page.keyboard.press('Tab') }
      if (target === 'cancel') { for (let i = 0; i < 4; i++) await page.keyboard.press('Tab') }
      await page.waitForTimeout(100)
      const focus = await page.evaluate(() => document.activeElement?.getAttribute('data-ssg-row-edit-button') || document.activeElement?.tagName)
      await page.keyboard.press('Escape'); await page.waitForTimeout(500)
      const open = await page.evaluate(() => kind => kind === 'native' ? document.getElementById('dlg').open : !!document.querySelector('.mantine-Modal-content'))
      const isOpen = await page.evaluate((kind) => kind === 'native' ? document.getElementById('dlg').open : !!document.querySelector('.mantine-Modal-content'), kind)
      console.log(kind, 'focus=' + focus, 'ev', JSON.stringify(await page.evaluate(() => window.__ev)), 'dialogOpen', isOpen, errs.length ? JSON.stringify(errs) : '')
      await browser.close()
    }
  }
})()
