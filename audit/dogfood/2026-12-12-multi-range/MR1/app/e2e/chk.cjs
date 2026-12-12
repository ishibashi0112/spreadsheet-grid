const L = require('./lib.cjs')
;(async () => { const { browser, page } = await L.open(); console.log(await page.evaluate(() => window.__app.rows().filter((r) => ['EX-00637', 'EX-00056'].includes(r.id)).map((r) => r.id + ':' + r.approved))); await browser.close() })()
