// 画面の向き・表が外れる・隠れる・タブ・touch を外す・編集中の長押し・ダイアログ
import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const tab = process.argv[2] ?? 'east'; const P = tab === 'east' ? 'E' : 'W'
const R = new Report('05-interrupt2 ' + tab); const b = await launch()
const fresh = async () => { const s = await open(b, { tab }); await s.page.evaluate((t) => window.app[t].setRows((r) => r.map((x, i) => ({ ...x, counted: i * 3 + 1 }))), tab); await sleep(250); return s }
const desc = async (s) => `bar=${!!(await s.bar())} sheet=${!!(await s.sheet())} sel=${await s.selection().catch(() => '-')}`
for (const how of ['bar', 'sheet']) {
  for (const what of ['向き', '隠す→出す', '外す→付ける', 'touch を外す', 'readOnly', 'タブを切り替えて戻る']) {
    const s = await fresh()
    const c = await s.show(P + 5, 'counted'); await s.longPress(c.x, c.y)
    if (how === 'sheet') { await s.pressBar('ほかの操作'); await sleep(250) }
    const before = await s.rows()
    if (what === '向き') { await s.page.setViewportSize({ width: 844, height: 390 }); await sleep(600); await s.shot(`05-${how}-rotate`) }
    if (what === '隠す→出す') { await s.page.evaluate((t) => window.app[t].setHidden(true), tab); await sleep(400); console.log('   隠した間:', await desc(s)); await s.shot(`05-${how}-hidden`); await s.page.evaluate((t) => window.app[t].setHidden(false), tab); await sleep(400) }
    if (what === '外す→付ける') { await s.page.evaluate((t) => window.app[t].setMounted(false), tab); await sleep(400); R.check(`${how}: 外したらバーもシートも残らない`, !(await s.bar()) && !(await s.sheet())); await s.page.evaluate((t) => window.app[t].setMounted(true), tab); await sleep(500) }
    if (what === 'touch を外す') { await s.page.evaluate((t) => window.app[t].setTouch(false), tab); await sleep(400) }
    if (what === 'readOnly') { await s.page.evaluate((t) => window.app[t].setReadOnly(true), tab); await sleep(400) }
    if (what === 'タブを切り替えて戻る') { await s.page.evaluate(() => [...document.querySelectorAll('[role=tab]')].find((e) => e.getAttribute('aria-selected') === 'false').click()); await sleep(600); R.check(`${how}: 別のタブにバーもシートも残らない`, !(await s.bar()) && !(await s.sheet())); await s.page.getByRole('tab', { name: tab === 'east' ? '東倉庫' : '西倉庫' }).click(); await sleep(700) }
    const d0 = await desc(s); const bar = await s.bar(); const sheet = await s.sheet()
    let act = ''
    if (what === 'readOnly' && (bar || sheet)) { act = JSON.stringify((bar ?? sheet).items.map((i) => i.t + (i.dis ? '×' : ''))) ; if ((bar ?? sheet).items.some((i) => i.t === '消す' && !i.dis)) { bar ? await s.pressBar('消す') : await s.pressSheet('消す') } }
    if (what === '外す→付ける' || what.startsWith('タブ')) { /* 作り直した表 */ } else { const d = diffRows(before, await s.rows()); R.check(`${how}: ${what}: 値は同じ`, d.length === 0, d.join(' ')) }
    console.log(`   ${how}: ${what}: ${d0} ${act}`, s.errors.length ? s.errors.join('|').slice(0, 300) : '')
    if (s.errors.length) R.check(`${how}: ${what}: 例外なし`, false)
    // その後ふつうに使えるか
    if (!['touch を外す', 'readOnly'].includes(what)) {
      if (await s.sheet()) { const x = (await s.sheet()).items.find((i) => i.t === '閉じる'); await s.tap(x.x, x.y); await sleep(400) }
      const c2 = await s.show(P + 3, 'counted'); await s.longPress(c2.x, c2.y); R.check(`${how}: ${what}: その後も長押しが効く`, !!(await s.bar()), await desc(s))
    }
    await s.context.close()
  }
}
R.end(); await b.close()
