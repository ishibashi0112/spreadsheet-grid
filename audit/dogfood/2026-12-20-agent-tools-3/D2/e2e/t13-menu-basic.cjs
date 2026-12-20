// 右クリックのメニューが 1 回目に開かない条件を探す
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const cases = {
    fresh: async () => {},
    click: async (t) => { await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click() },
    clickDown: async (t) => { await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click(); await t.page.keyboard.press('ArrowDown') },
    clickUndoNothing: async (t) => { await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click(); await t.page.keyboard.press('Control+z') },
    editUndo: async (t) => {
      await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click()
      await t.page.keyboard.type('abc'); await t.page.keyboard.press('Enter')
      await t.page.keyboard.press('Control+z')
    },
    insertHandle: async (t) => { await t.grid((g) => g.insertRows({ after: 'P-0002' })) },
    insertHandleClick: async (t) => { await t.grid((g) => g.insertRows({ after: 'P-0002' })); await t.frames(); await t.page.locator('.ssg-body-row[data-row-key="P-0001"] [data-ssg-col-key="name"]').first().click() },
  }
  for (const [name, fn] of Object.entries(cases)) {
    const t = await open(q, { policy: 'yes' })
    await fn(t)
    await t.frames(4)
    await t.page.waitForTimeout(200)
    const active = await t.grid((g) => { const c = g.getActiveCell(); return c && { key: g.getRowKey(c.row), col: c.col } })
    await t.page.locator('.ssg-body-row[data-row-key="P-0021"] [data-ssg-col-key="name"]').first().click({ button: 'right' })
    await t.page.waitForTimeout(300)
    const n = await t.page.evaluate(() => document.querySelectorAll('[role="menuitem"]').length)
    console.log(name.padEnd(20), 'menu items:', n, 'active before:', JSON.stringify(active), 'warnings:', t.warnings().length)
    await t.browser.close()
  }
})()