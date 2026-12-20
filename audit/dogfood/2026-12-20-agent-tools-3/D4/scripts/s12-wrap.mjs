// 自分の部品でグリッドを包む: forwardRef あり / なし(React 18 では ref が届かない)
import { open, call, short } from './lib.mjs'
for (const path of ['/?wrap=forward', '/?wrap=plain', '/full.html?wrap=plain']) {
  const { browser, page, consoleMessages } = await open(path)
  await page.waitForSelector('.ssg-body-row', { timeout: 15000 })
  await page.waitForTimeout(1000)
  const r = await call(page, 'items_get_view', {})
  console.log('=====', path, 'grid', await page.evaluate(() => window.grid !== null && window.grid !== undefined), 'get_view', short(r.out.ok ? 'ok' : r.out.error))
  console.log('console', short(consoleMessages.map((m) => m.text.slice(0, 220)), 1500))
  await browser.close()
}