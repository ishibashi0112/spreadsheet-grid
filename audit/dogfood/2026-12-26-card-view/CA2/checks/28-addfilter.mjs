// 「+ フィルターを追加…」がカードと表で開くか
import { run, open, sleep, devices } from './lib.mjs'
await run('28-addfilter', async (b, r) => {
  for (const [q, dev] of [['?screen=orders&view=cards', 'iPhone 13'], ['?screen=orders&view=table', 'iPhone 13'], ['?screen=quotes&view=cards', 'iPhone 13'], ['?screen=quotes&view=table', 'iPhone 13'], ['?screen=orders&view=cards', 'Desktop Chrome']]) {
    const S = await open(b, q, { device: devices[dev] }); const p = S.page
    const btn = p.locator('.ssg-root button').filter({ hasText: /絞り込み|フィルター/ }).first(); console.log(q, dev, 'ボタン', await btn.innerText().catch(() => '無'))
    if (dev.startsWith('Desk')) await btn.click(); else await S.tap(btn); await sleep(700)
    const sel = p.locator('.ssg-toolpanel select').first(); await sel.focus(); const v = await sel.evaluate((e) => [...e.options].find((o) => /状態|数量/.test(o.text))?.value); await sel.selectOption(v); await sleep(1200)
    r.check(q + ' ' + dev + ' 開く', (await p.locator('.ssg-filter-popover').count()) === 1, await p.evaluate(() => [...document.querySelectorAll('body > .ssg-popover')].map((e) => e.className)))
    await S.context.close()
  }
})