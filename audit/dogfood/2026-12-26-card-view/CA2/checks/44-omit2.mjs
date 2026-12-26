import { run, open, sleep, diff } from './lib.mjs'
await run('44-omit2', async (b, r) => {
  let S = await open(b, '?screen=quotes&view=cards&omit=multiSelect,selectSearch'); let p = S.page; const before = await S.rows(); console.log(before[2].tags, before[2].material)
  await S.openCard(before[2].id); await S.tap(S.field('tags')); await sleep(500); await S.shot('om-tags'); console.log('札', await p.evaluate(() => [...document.querySelectorAll('[data-ssg-card-panel] [role=option]')].slice(0, 9).map((e) => e.textContent + ':' + e.getAttribute('aria-selected'))), await p.evaluate(() => document.activeElement.outerHTML.slice(0, 200)))
  const o = p.locator('[data-ssg-card-panel] [role=option]'); if (await o.count()) { await S.tap(o.nth(2)); await sleep(200); await S.tap(o.nth(3)).catch(() => {}); await S.tap('.ssg-card-form-back'); await sleep(400) }
  console.log((await S.text()).match(/材料[\s\S]{0,60}/)?.[0]); await S.tap(S.field('material')); await sleep(500); await S.shot('om-mat'); console.log('材料の画面', await p.locator('[data-ssg-card-panel] [role=option]').count(), await p.locator('[data-ssg-card-panel] input').count())
  if (await o.count()) { await S.tap(o.nth(3)); await sleep(400) }
  await S.tap(S.main()); await sleep(400); console.log(diff(before, await S.rows())); await S.context.close()
  S = await open(b, '?screen=quotes&view=cards&omit=cardView'); p = S.page; S.errors.length = 0
  await p.evaluate(() => { const g = window.app.grid(); console.log(typeof g.openCard); try { g.openCard(2) } catch (e) { console.error('例外', e.message) } }); await sleep(300); console.log('openCard:', S.errors); await S.context.close()
  S = await open(b, '?screen=quotes&view=cards&omit=toolPanel,filtering'); await S.shot('om-tp'); console.log(await S.page.locator('.ssg-root').innerText().then((t) => t.slice(0, 80)))
})