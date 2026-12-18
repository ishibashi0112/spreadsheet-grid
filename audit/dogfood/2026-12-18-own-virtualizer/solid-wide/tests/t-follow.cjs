// ツールパネルで列を隠したときにアクティブセルが列に付いていくか
'use strict'
const { chromium } = require('playwright')
const { INIT_SCRIPT } = require('./lib.cjs')
const urls = process.env.DEV ? { old: 'http://localhost:4412/', new: 'http://localhost:4411/' } : { old: 'http://localhost:4413/', new: 'http://localhost:4414/' }
const cases = process.argv[2] === 'group' ? [
  { start: 'status', group: 'sales' },
  { start: 'total', group: 'sales' },
  { start: 'm050', group: 'sales' },
  { start: 'm050', group: 'qty' },
] : [
  { start: null, hide: ['得意先'] },
  { start: 'm050', hide: ['得意先'] },
  { start: 'status', hide: ['得意先'] },
  { start: 'total', hide: ['得意先'] },
  { start: 'code', hide: ['得意先'] },
  { start: 'm050', hide: ['在庫 2', '在庫 3'] },
  { start: 'status', hide: ['在庫 2'] },
]
;(async () => {
  const browser = await chromium.launch()
  for (const v of ['old', 'new']) {
    for (const c of cases) {
      const ctx = await browser.newContext({ viewport: { width: 1400, height: 800 } })
      await ctx.addInitScript(INIT_SCRIPT)
      const page = await ctx.newPage()
      const warns = []
      page.on('console', (m) => { if (m.type() === 'warning' || m.type() === 'error') warns.push((m.text().match(/^\[[A-Z_]+\]/) || [m.text().slice(0, 60)])[0]) })
      page.on('pageerror', (e) => warns.push('pageerror ' + e.message))
      await page.goto(urls[v])
      await page.waitForSelector('.ssg-scroll-container')
      await page.evaluate(() => window.__settle())
      // 行 1 の目的の列を選ぶ(見えるところまで動かしてから押す)
      if (c.start) {
      await page.evaluate((key) => {
        const g = window.__grid
        g.setActiveCell({ row: 1, col: g.getColIndex(key) }, { scrollIntoView: true })
      }, c.start)
      await page.evaluate(() => window.__settle())
      await page.locator(`.ssg-body-row[data-row-index="1"] .ssg-body-cell[data-ssg-col-key="${c.start}"]`).first().click()
      await page.evaluate(() => window.__settle())
      }
      const before = await page.evaluate(() => { const g = window.__grid; const a = g.getActiveCell(); return { a, key: g.getState().columns ? null : null } })
      const keyAt = async () => page.evaluate(() => { const el = document.querySelector('.ssg-body-cell[aria-selected="true"]'); const a = window.__grid.getActiveCell(); return `${JSON.stringify(a)} ${el ? el.getAttribute('data-ssg-col-key') : '-'} scrollLeft=${document.querySelector('.ssg-scroll-container').scrollLeft}` })
      const b = await keyAt()
      // ツールパネルを開いて隠す
      const h = page.locator('[role="columnheader"][data-ssg-col-key="code"]').first()
      await h.hover()
      await h.locator('button[aria-haspopup="menu"]').click()
      await page.locator('.ssg-menu-item', { hasText: '列の表示' }).click()
      await page.locator('.ssg-toolpanel .ssg-chooser-toggle').first().waitFor()
      if (c.group) await page.locator(`.ssg-toolpanel [data-chooser-group="${c.group}"] > .ssg-chooser-group-heading .ssg-chooser-toggle`).click()
      else for (const t of c.hide) await page.locator('.ssg-toolpanel .ssg-chooser-toggle', { hasText: t }).first().click()
      await page.evaluate(() => window.__settle())
      const after = await keyAt()
      console.log(v, 'start', c.start, 'hide', c.group || c.hide.join('+'), '| before', b, '| after', after, '| warns', JSON.stringify(warns))
      await ctx.close()
    }
  }
  await browser.close()
})()