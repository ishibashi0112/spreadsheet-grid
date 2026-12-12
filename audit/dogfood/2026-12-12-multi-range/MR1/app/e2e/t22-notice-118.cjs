const { chromium } = require('playwright')
;(async () => {
  for (const base of ['http://localhost:5781/', 'http://localhost:5791/']) {
    const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 800, height: 600 } }); const page = await ctx.newPage()
    await page.goto(base + '?mr=0'); await page.waitForSelector('.ssg-body-cell'); await page.waitForTimeout(500)
    const c = await page.locator('[data-row-key="EX-00003"] [data-ssg-col-key="note"]').boundingBox()
    await page.mouse.click(c.x + c.width / 2, c.y + c.height / 2, { button: 'right' }); await page.waitForTimeout(200)
    await page.locator('[role="menu"] [role^="menuitem"]', { hasText: '貼り付け' }).click(); await page.waitForTimeout(400)
    console.log(base, await page.evaluate(() => { const n = document.querySelector('.ssg-grid-notice'); const r = n?.getBoundingClientRect(); return n && { text: n.textContent, x: [Math.round(r.left), Math.round(r.right)] } }), 'cell', [Math.round(c.x), Math.round(c.x + c.width)])
    await b.close()
  }
})()
