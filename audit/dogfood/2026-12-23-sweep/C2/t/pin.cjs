const { boot } = require('./lib2.cjs')
;(async () => { const h = await boot('view=signal'); const { page } = h
 const st = () => h.ev(() => t.cols().slice(0, 4).map((c) => c.key + ':' + (c.pinned ?? '-')).join(' '))
 console.log(await st())
 for (const it of ['pinLeft', 'pinNone']) { await h.click('E0001', 'name'); await h.key('Alt+ArrowDown'); await page.waitForSelector('[data-my=menu]'); console.log(await h.ev(() => document.querySelector('[data-my=menu]').textContent.slice(0, 60))); await page.click(`[data-item=${it}]`); await h.wait(250); console.log(it, await st()) }
 await h.close() })()
