const { open, sleep, waitIdle } = require('./helpers.cjs')
;(async () => {
  const { browser, page, logs } = await open({ init: () => {
    window.__iframes = []
    new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) if (n.tagName === 'IFRAME') {
        const rec = { t: performance.now(), srcdoc: n.srcdoc?.length, src: n.src, style: n.getAttribute('style'), attrs: [...n.attributes].map(a => a.name).join(',') }
        window.__iframes.push(rec)
        try {
          const w = n.contentWindow
          rec.initialPrintPatched = true
          const orig = w.print
          w.print = function () { rec.printCalled = (rec.printCalled || 0) + 1; rec.html = w.document.documentElement.outerHTML; return orig.call(this) }
        } catch (e) { rec.err = String(e) }
        n.addEventListener('load', () => {
          rec.loaded = performance.now()
          try {
            const w = n.contentWindow
            const orig = w.print
            w.print = function () { rec.printCalled = (rec.printCalled || 0) + 1; rec.html = w.document.documentElement.outerHTML; return orig.call(this) }
            rec.loadPatched = true
          } catch (e) { rec.err2 = String(e) }
        })
      }
      for (const m of muts) for (const n of m.removedNodes) if (n.tagName === 'IFRAME') window.__iframes.push({ removed: performance.now() })
    }).observe(document, { childList: true, subtree: true })
  } })
  await page.evaluate(() => { window.__serverConfig.failMode = 'off' })
  await sleep(2000); await waitIdle(page)
  const res = await page.evaluate(async () => {
    const t0 = performance.now()
    const r = await window.__grid.current.print({ title: 'テスト' })
    return { r, dt: performance.now() - t0 }
  })
  console.log('print result', JSON.stringify(res))
  await sleep(1000)
  const ifr = await page.evaluate(() => window.__iframes.map(r => ({ ...r, html: r.html ? r.html.length : undefined })))
  console.log(JSON.stringify(ifr, null, 1))
  const html = await page.evaluate(() => window.__iframes.find(r => r.html)?.html)
  require('fs').writeFileSync('../shots/10-print.html', html || '')
  console.log('still iframes in doc:', await page.evaluate(() => document.querySelectorAll('iframe').length))
  console.log(logs.filter(l => !l.includes('vite') && !l.includes('DevTools')).join('\n'))
  await browser.close()
})()
