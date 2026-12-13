const { open } = require('./lib.cjs')
;(async () => {
  for (const url of ['http://localhost:5805/?rows=signal', 'http://localhost:5815/']) {
    const { browser, page } = await open(url)
    const r = await page.evaluate(() => {
      const q = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.top*10)/10, Math.round(r.height*10)/10] }
      return { root: q('.ssg-root'), shell: q('.ssg-shell'), sc: q('.ssg-scroll-container'), header: q('.ssg-header-row'), bottomBar: q('.ssg-bottom-bar, .ssg-status-bar, [class*="bottom-bar"]'), toolbar: q('.toolbar, header, nav'), app: q('#root > *'), parent: (() => { const e = document.querySelector('.ssg-root').parentElement; const r = e.getBoundingClientRect(); return [e.tagName, e.className, r.top, r.height] })() }
    })
    console.log(url, JSON.stringify(r))
    await browser.close()
  }
})()
