// 1 つのブラウザを開いたままにして、HTTP で page の操作を受ける(点検用。ポート 5411)。
const http = require('http')
const { chromium } = require('playwright')

;(async () => {
  // WebMCP を試せるように有効にして起動する
  const browser = await chromium.launch({ args: ['--enable-features=WebMCP'] })
  const context = await browser.newContext({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 1 })
  let page
  const consoleLog = []
  const open = async () => {
    if (page) await page.close()
    page = await context.newPage()
    page.on('console', (msg) => consoleLog.push({ type: msg.type(), text: msg.text() }))
    page.on('pageerror', (err) => consoleLog.push({ type: 'pageerror', text: String(err) }))
    await page.goto('http://localhost:5311/')
    await page.waitForFunction(() => window.agentTools && window.grid)
  }
  await open()
  const server = http.createServer(async (req, res) => {
    let body = ''
    req.on('data', (c) => (body += c))
    req.on('end', async () => {
      try {
        let result
        if (req.url === '/reload') {
          consoleLog.length = 0
          await open()
          result = 'reloaded'
        } else if (req.url === '/console') {
          result = consoleLog
        } else if (req.url === '/shot') {
          await page.screenshot({ path: body || '/tmp/d1-3/shot.png' })
          result = 'ok'
        } else if (req.url === '/eval') {
          result = await page.evaluate(`(async () => { ${body} })()`)
        } else if (req.url === '/pw') {
          // Playwright の page を使う処理(関数の本体)
          const fn = new Function('page', `return (async () => { ${body} })()`)
          result = await fn(page)
        } else if (req.url === '/quit') {
          res.end('bye')
          await browser.close()
          process.exit(0)
        }
        res.setHeader('content-type', 'application/json')
        res.end(JSON.stringify(result, null, 1))
      } catch (e) {
        res.statusCode = 500
        res.end(String((e && e.stack) || e))
      }
    })
  })
  server.listen(5411, () => console.log('driver ready'))
})()