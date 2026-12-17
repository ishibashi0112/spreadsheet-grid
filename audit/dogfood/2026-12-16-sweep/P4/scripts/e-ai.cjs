const { open, sleep, waitLoaded, serverLog } = require('./lib.cjs')
const lang = process.argv[2] || 'ja'
;(async () => {
  const { browser, page, consoleMsgs } = await open()
  const out = {}
  const barState = () => page.evaluate(() => ({
    chips: [...document.querySelectorAll('.ssg-ask-chip')].map((e) => e.textContent),
    notes: [...document.querySelectorAll('.ssg-ask-note, .ssg-ask [role="status"], .ssg-ask [role="alert"]')].map((e) => e.textContent).filter(Boolean),
    askText: document.querySelector('.ssg-ask')?.textContent?.slice(0, 400),
    state: (({ filters, sort }) => ({ filters, sort }))(window.__grid.current.getState()),
  }))
  try {
    await waitLoaded(page)
    if (lang === 'en') { await page.click('[data-testid="lang-en"]'); await sleep(500) }
    await sleep(500)
    const ex = page.locator('.ssg-ask-examples button')
    out.examples = await ex.allTextContents()
    await ex.nth(0).click()
    await sleep(1500)
    out.a1 = await barState()
    const req = await page.evaluate(() => window.__askLog.at(-1))
    out.promptHasCredit = /creditLimit|与信/.test(req.prompt + req.system)
    out.schemaOps = JSON.stringify(req.schema).match(/"enum":\[[^\]]*\]/g)?.slice(0, 6)
    out.prompt = req.prompt.slice(0, 1500)
    await page.screenshot({ path: `/tmp/dogfood/P4/shots/50-ai-${lang}.png` })
    await ex.nth(1).click()
    await sleep(1500)
    out.a2 = await barState()
    await ex.nth(2).click()
    await sleep(1500)
    out.a3 = await barState()
    await page.screenshot({ path: `/tmp/dogfood/P4/shots/51-ai-hidden-${lang}.png` })
    // 元に戻す
    const undo = page.locator('.ssg-ask button', { hasText: lang === 'en' ? /Undo/i : '元に戻す' })
    out.undoCount = await undo.count()
    if (out.undoCount) { await undo.first().click(); await sleep(800); out.afterUndo = await barState() }
    const q = (await serverLog(page)).filter((e) => e.type === 'getRows').at(-1)
    out.lastQuery = q.query
  } catch (e) { out.error = String(e.stack || e) }
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('React DevTools') && !m.includes('find の replace'))
  console.log(JSON.stringify(out, null, 1))
  await browser.close()
})()
