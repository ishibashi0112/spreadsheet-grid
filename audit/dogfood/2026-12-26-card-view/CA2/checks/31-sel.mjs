import { run, open, sleep } from './lib.mjs'
await run('31-sel', async (b, r) => {
  const S = await open(b, '?screen=quotes&sel'); const p = S.page
  await S.tap(p.locator('.ssg-card-check').first()); await S.tap(p.locator('.ssg-card-check').nth(2)); await sleep(300); await S.shot('v-s3')
  console.log(await p.evaluate(() => { const g = window.app.grid(); return [Object.keys(g).filter((k) => /elect/i.test(k)), JSON.stringify(g.getSelectedRows?.())?.slice(0, 200), JSON.stringify(g.getRowSelection?.() ?? g.getCheckedRowKeys?.())?.slice(0, 200)] })); console.log(await p.locator('.ssg-card--checked').count())
})