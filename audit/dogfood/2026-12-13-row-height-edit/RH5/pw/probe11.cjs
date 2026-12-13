// 行の全体のエラーのとき、開いている欄の赤い枠と吹き出しはどの欄に出るか
const { open, cellBox, installHelpers, editingCol } = require('./lib.cjs')
const url = process.argv[2] ?? 'http://localhost:5805/?rows=signal&fail=0'
;(async () => {
  const { browser, page, consoleMsgs } = await open(url)
  await installHelpers(page)
  const look = async (label) => {
    const r = await page.evaluate(() => {
      const ed = document.querySelector('.ssg-cell-editor'); const cs = ed && getComputedStyle(ed)
      const tips = [...document.querySelectorAll('body *')].filter((e) => e.children.length === 0 && /今日より後/.test(e.textContent)).map((e) => `${e.className}|${e.closest('[data-ssg-row-edit-strip]') ? 'strip' : 'other'}|${e.getAttribute('role')}`)
      const errs = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => c.getAttribute('data-ssg-col-key'))
      return { edCls: ed?.className, edBorder: cs?.borderColor, outline: cs?.outlineColor, aria: ed?.querySelector('input,textarea')?.getAttribute('aria-invalid'), desc: ed?.querySelector('input,textarea')?.getAttribute('aria-describedby'), tips, errs }
    })
    console.log(label, await editingCol(page), JSON.stringify(r))
  }
  let b = await cellBox(page, 1, 'date')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(200)
  await page.keyboard.type('01052027'); await page.keyboard.press('Tab'); await page.waitForTimeout(150)
  await page.keyboard.press('Tab'); await page.waitForTimeout(150) // 測定値
  await look('before enter')
  await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  await look('after enter (opened on value)')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH5/shots/probe11-a.png', clip: { x: 0, y: 100, width: 1400, height: 200 } })
  await page.keyboard.press('Tab'); await page.waitForTimeout(200)
  await look('tab to inspector')
  await page.screenshot({ path: '/tmp/dogfood-rh/RH5/shots/probe11-b.png', clip: { x: 0, y: 100, width: 1400, height: 200 } })
  await browser.close()
})()
