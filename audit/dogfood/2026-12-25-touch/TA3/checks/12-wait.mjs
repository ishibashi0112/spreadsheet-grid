// 取り直しを待つ間に長押し → 届いた後にバーが出る → 「消す」がどの行に効くか(押した行 / 同じ番号の別の行 / 何もしない)
import { launch, open, shot, bar, sheet, marks, tapBtn, done, sleep, check } from './lib.mjs'
const b = await launch(); const tab = process.env.TAB ?? 'sales'
for (const store of (process.env.STORES ?? 'async,asyncLatest,signal').split(',')) for (const act of (process.env.ACTS ?? '消す,貼り付け,シート消す').split(',')) for (const when of store === 'signal' ? ['開いたまま'] : ['待つ間に押す', '開いたまま']) {
  const { page, f, ctx } = await open(`tab=${tab}&store=${store}&n=60&delay=1500`, { viewport: { width: 390, height: 844 } })
  await page.waitForSelector('.ssg-body-row[data-row-key]'); await sleep(300)
  await page.evaluate(() => navigator.clipboard.writeText('貼った人')); await page.evaluate(() => document.querySelector('.ssg-scroll-container').scrollTo(330, 0)); await sleep(300)
  const cell = (key) => page.evaluate((key) => { const q = document.querySelector(`.ssg-body-row[data-row-key="${key}"] .ssg-body-cell[data-ssg-col-key="staff"]`).getBoundingClientRect(); return { x: q.x + q.width / 2, y: q.y + q.height / 2 } }, key)
  const staff = () => page.evaluate(() => Object.fromEntries(window.__t.sales.rows().map((r) => [r.id, r.staff])))
  const st = () => page.evaluate(() => { const g = window.__t.salesGrid; const s = g.getSelection(); return `選択=${s?.range ? g.getRowKey(s.range.start.row) : null} バー=${!!document.querySelector('.ssg-touch-bar')} つまみ=${[...document.querySelectorAll('.ssg-touch-handle-mark')].filter((e) => getComputedStyle(e).visibility !== 'hidden' && e.getBoundingClientRect().width).length} 案内=${document.querySelector('[class*=notice]')?.textContent ?? ''}` })
  const change = () => page.evaluate(() => { const s = window.__t.sales; if (s.refetch) s.refetch(); else s.setRows((r) => [{ ...r[0], id: 900001 }, ...r]) })
  console.log(`--- ${store} / ${act} / ${when}`)
  const p = await cell(41)
  if (when === '待つ間に押す') { await change(); await sleep(200); await f.press(p); console.log('  待つ間', await st()); await sleep(1900) }
  else { await f.press(p); await change(); await sleep(store === 'signal' ? 500 : 2200) }
  console.log('  届いた後', await st()); if (act === '消す') await shot(page, `wait-${store}-${when === '開いたまま' ? 'open' : 'press'}`)
  const m = await staff()
  if (await bar(page)) { if (act === 'シート消す') { await tapBtn(page, f, 'ほかの操作', '.ssg-touch-bar'); await sleep(300); console.log('  シート', (await sheet(page))?.text.slice(0, 40)); await tapBtn(page, f, '消す', '.ssg-touch-sheet') } else await tapBtn(page, f, act, '.ssg-touch-bar') }
  await sleep(500); const n = await staff(); const d = Object.keys(n).filter((k) => n[k] !== m[k]).map((k) => `${k}:${m[k]}→${n[k]}`); console.log('  変わった行', JSON.stringify(d), await st()); check('変わるのは押した行 41 だけか、何も変わらない', d.every((x) => x.startsWith('41:')), d)
  if (page.msgs.length) console.log('  コンソール', page.msgs.slice(0, 3)); await ctx.close()
}
await done(b)
