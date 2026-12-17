// ライブ更新の間の CPU プロファイル(圧縮しないビルドで関数名を見る)
const fs = require('fs')
const { open, settle } = require('./lib.cjs')
;(async () => {
  const url = process.argv[2], out = process.argv[3], scenario = process.argv[4]; const { openColumnMenu, clickMenuItem } = require('./lib.cjs')
  const { browser, page, cdp } = await open(url)
  await page.goto(url)
  await page.locator('.ssg-body-cell[data-ssg-col-key="temp"]').nth(3).waitFor({ timeout: 180000 })
  await settle(page, 5); await page.waitForTimeout(1500)
  if (scenario === 'sort') { await openColumnMenu(page, 'temp'); await clickMenuItem(page, /降順で並び替え/); await settle(page, 5); await page.waitForTimeout(3000) }
  await page.locator('label:has-text("ライブ更新") input').check()
  await page.waitForTimeout(2500)
  await cdp.send('Profiler.enable')
  await cdp.send('Profiler.setSamplingInterval', { interval: 200 })
  await cdp.send('Profiler.start')
  await page.waitForTimeout(5000)
  const { profile } = await cdp.send('Profiler.stop')
  fs.writeFileSync(out, JSON.stringify(profile))
  // 自分の時間(self)と含む時間(total)を関数ごとに足す
  const byId = new Map(profile.nodes.map((n) => [n.id, n]))
  const dt = new Map()
  profile.samples.forEach((id, i) => dt.set(id, (dt.get(id) || 0) + (profile.timeDeltas[i] || 0)))
  const self = new Map(), total = new Map()
  const parent = new Map()
  for (const n of profile.nodes) for (const c of n.children || []) parent.set(c, n.id)
  const keyOf = (n) => `${n.callFrame.functionName || '(anon)'} @${(n.callFrame.url.split('/').pop() || '')}:${n.callFrame.lineNumber}`
  for (const [id, t] of dt) {
    const n = byId.get(id)
    self.set(keyOf(n), (self.get(keyOf(n)) || 0) + t)
    const seen = new Set()
    let cur = id
    while (cur != null) { const k = keyOf(byId.get(cur)); if (!seen.has(k)) { total.set(k, (total.get(k) || 0) + t); seen.add(k) } cur = parent.get(cur) }
  }
  const top = (m, n) => [...m].sort((a, b) => b[1] - a[1]).slice(0, n).map(([k, v]) => `${(v / 1000).toFixed(1).padStart(8)}ms  ${k}`).join('\n')
  console.log('== self'); console.log(top(self, 25))
  console.log('== total'); console.log(top(total, 45))
  await browser.close()
})()
