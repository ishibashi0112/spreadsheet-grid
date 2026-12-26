import { run, open, sleep } from './lib.mjs'
await run('27', async (b) => {
  const S = await open(b, '?screen=orders'); const p = S.page
  console.log(await p.evaluate(() => { const i = document.querySelector('.ssg-bar-input'); const c = getComputedStyle(i), d = getComputedStyle(i, '::placeholder'); return [c.webkitTextFillColor, d.webkitTextFillColor, d.color] }))
  await S.tap(p.locator('button', { hasText: '絞り込み' })); await sleep(600)
  await p.locator('.ssg-toolpanel select').first().selectOption({ label: '状態' }); await sleep(1500)
  console.log(await p.evaluate(() => [...document.body.children].map((e) => e.className + ':' + e.innerText?.slice(0, 60).replace(/\n/g, ' ')))); await S.shot('dbg')
  console.log((await p.locator('.ssg-toolpanel').innerText().catch(() => '')).replace(/\n/g, ' '))
})