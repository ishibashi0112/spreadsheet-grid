const L = require('./lib.cjs')
const show = async (page, label) => { const s = await L.snapshot(page); console.log(label.padEnd(36), s.ranges.map(L.fmtRange).join(' '), '| active', JSON.stringify(s.active), '| aria', s.selected.join(',')); return s }
;(async () => {
  for (const [base, mr] of [['http://localhost:5781/', 0], ['http://localhost:5791/', 0], ['http://localhost:5791/', 1]]) {
    for (const [btn, rm] of [['prepend', 0], ['remove', 9], ['remove', 5], ['remove', 1]]) {
      const { browser, page } = await L.open({ url: `${base}?mr=${mr}&rm=${rm}`, viewport: { width: 1800, height: 800 } })
      await L.drag(page, ['EX-00002', 'applicant'], ['EX-00003', 'applicant'])
      if (mr) await L.drag(page, ['EX-00006', 'dept'], ['EX-00008', 'dept'], ['Control'])
      await page.click(`[data-testid="${btn}"]`); await page.waitForTimeout(250)
      await show(page, `${base.slice(-5, -1)} mr${mr} ${btn}${btn === 'remove' ? ' idx' + rm : ''}`)
      await browser.close()
    }
  }
})()
