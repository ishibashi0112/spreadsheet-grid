import { run, open, sleep } from './lib.mjs'
await run('look', async (b, r) => {
  const s = await open(b, '?screen=quotes')
  await s.shot('q-list')
  console.log(await s.page.locator('.ssg-card').first().evaluate((e) => e.outerHTML.slice(0, 1800)))
  await s.openCard(1); await s.shot('q-form1')
  console.log(await s.text())
  await s.page.locator('.ssg-card-form').evaluate((e) => { const sc = [...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && getComputedStyle(x).overflowY !== 'visible'); sc.scrollTop = 500 }); await sleep(300); await s.shot('q-form2')
  await s.page.locator('.ssg-card-form').evaluate((e) => { const sc = [...e.querySelectorAll('*')].find((x) => x.scrollHeight > x.clientHeight + 40 && getComputedStyle(x).overflowY !== 'visible'); sc.scrollTop = 5000 }); await sleep(300); await s.shot('q-form3')
  console.log((await s.form().innerHTML()).slice(0, 3500))
  console.log(s.errors)
  const o = await open(b, '?screen=orders'); await o.shot('o-list'); await o.openCard(1); await o.shot('o-form'); console.log(await o.text(), o.errors)
})