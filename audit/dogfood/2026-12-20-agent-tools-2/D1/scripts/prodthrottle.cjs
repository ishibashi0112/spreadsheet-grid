// 本番のビルドを新しいページで開き、CPU を遅くしてスクリプトを n 回流す: node prodthrottle.cjs <url> <script> [n] [rate]
const { chromium } = require('playwright')
const fs = require('fs')
;(async () => {
  const url = process.argv[2]
  const script = fs.readFileSync(process.argv[3], 'utf8')
  const lib = fs.readFileSync('/tmp/dogfood/D1-tools/lib.js', 'utf8')
  const n = Number(process.argv[4] || 5)
  const rate = Number(process.argv[5] || 4)
  const browser = await chromium.launch()
  for (let i = 0; i < n; i++) {
    const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 })
    await page.goto(url)
    await page.waitForFunction(() => window.agentTools && window.grid)
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate })
    await page.evaluate(`(async () => { ${lib} })()`)
    console.log(JSON.stringify(await page.evaluate(`(async () => { ${script} })()`)))
    await page.close()
  }
  await browser.close()
})()