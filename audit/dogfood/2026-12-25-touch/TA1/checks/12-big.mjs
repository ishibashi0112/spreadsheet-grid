import { launch, open, sleep, diffRows, Report } from './lib.mjs'
const R = new Report('12-big'); const b = await launch()
for (const tab of ['east', 'west']) { const s = await open(b, { query: '?rows=100000', tab }); const P = tab === 'east' ? 'E' : 'W'; const n = (await s.rows()).length
  let c = await s.show(P + 60000, 'counted'); await s.longPress(c.x, c.y); await s.pressBar('消す'); await s.page.evaluate(([t, k]) => window.app[t].grid().setCellValues([{ rowKey: k + 60000, columnKey: 'counted', value: 7 }]), [tab, P]); await sleep(300)
  c = await s.show(P + 60000, 'counted'); await s.tap(c.x, c.y); await sleep(500); const f = (await s.handles()).filter((x) => x.cls.includes('--fill') && !/mark/.test(x.cls)).at(-1); const t = await s.cell(P + 60002, 'counted'); await s.drag({ x: f.x, y: f.y }, { x: f.x, y: t.y }, { wait: 180, steps: 10 }); await sleep(500)
  const got = await s.page.evaluate(([t, k]) => window.app[t].rows().slice(59998, 60005).map((r) => r.id + ':' + r.counted).join(' '), [tab, P]); R.check(tab + ' 10 万行の 6 万行目でフィル', got.includes(`${P}60001:7 ${P}60002:7`) && got.includes(`${P}60003:null`), n + ' ' + got)
  // 下の端への自動スクロール
  const h = (await s.handles()).filter((x) => x.cls.includes('--end') && !/mark/.test(x.cls)).at(-1); const top = (await s.scroll()).top; await s.send('touchStart', [{ x: h.x, y: h.y }]); const bottom = 570; for (let i = 1; i <= 8; i++) { await s.send('touchMove', [{ x: h.x, y: h.y + ((bottom - h.y) * i) / 8 }]); await sleep(16) } await sleep(1500); await s.send('touchEnd', []); await sleep(300); console.log('   自動スクロール', top, '→', (await s.scroll()).top, await s.selection())
  await s.page.evaluate((t) => window.app[t].grid().scrollToBottom(), tab); await sleep(600); c = await s.cell(P + 100000, 'counted'); await s.longPress(c.x, c.y); R.check(tab + ' 末尾の行の長押し', !!(await s.bar()), await s.selection()); await s.shot('12-end-' + tab)
  R.check('例外・警告なし', s.errors.length === 0, s.errors.join(' | ').slice(0, 300)); await s.context.close() }
R.end(); await b.close()
