import { open, w, done, cell, ck, clr } from './lib.mjs'
const T = 15000
const want = process.argv.slice(2)
if (want.includes('many')) {
  const p = await open('many&n=30&strict=0'); p.setDefaultTimeout(T); await w(p, 3000)
  const dup = await p.evaluate(() => { const m = {}; document.querySelectorAll('[id]').forEach((e) => (m[e.id] = (m[e.id] ?? 0) + 1)); return Object.entries(m).filter((x) => x[1] > 1).slice(0, 5) })
  ck('30 表 id 重複なし', !dup.length, dup)
  console.log('リスナー', JSON.stringify(await p.evaluate(() => Object.fromEntries(Object.entries(window.__L).filter((x) => x[1] > 0)))))
  for (const g of ['g0', 'g15', 'g29']) { const root = `.ssg-root:has([data-row-key="${g}2"])`; await cell(p, g + '2', 'name').scrollIntoViewIfNeeded(); await cell(p, g + '2', 'name').click(); await p.keyboard.type('X' + g); await p.keyboard.press('Enter'); await w(p, 200) }
  const r = await p.evaluate(() => Object.values(window.__r).flatMap((rows) => rows.filter((x) => String(x.name).startsWith('X')).map((x) => x.id + ':' + x.name)))
  ck('30 表 編集は押した表だけ', JSON.stringify(r) === '["g02:Xg0","g152:Xg15","g292:Xg29"]', r)
  const t = await p.evaluate(async () => { const e = document.querySelectorAll('.ssg-root')[29]; e.focus(); const a = performance.now(); for (let i = 0; i < 10; i++) { (document.activeElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true })); await new Promise(requestAnimationFrame) } return performance.now() - a }); console.log('矢印 10 回 ms', t | 0)
  console.log('errs', p.errs.slice(0, 3)); await p.context().close()
}
for (const s of ['defer', 'trans']) if (want.includes(s)) for (const st of [0, 1]) {
  const p = await open(`${s}&strict=${st}`); p.setDefaultTimeout(T); await w(p, 2000)
  const id = (n) => p.evaluate((n) => window.__r.a[n].id, n)
  const k = [await id(0), await id(1), await id(2), await id(3)]
  await cell(p, k[0], 'name').click()
  for (let i = 0; i < 4; i++) { await p.keyboard.type('Z' + i); await p.keyboard.press('Enter') }
  await w(p, 1500)
  let v = await p.evaluate(() => window.__r.a.slice(0, 5).map((r) => r.name)); ck(`${s}/${st} 続けて 4 セル打つ`, v.slice(0, 4).join() === 'Z0,Z1,Z2,Z3', v)
  // 同じタスクで連続
  await p.evaluate(() => { const h = window.__h.a; for (let i = 0; i < 5; i++) h.setCellValues([{ rowKey: window.__r.a[i].id, columnKey: 'note', value: 'n' + i }]) }); await w(p, 1000)
  v = await p.evaluate(() => window.__r.a.slice(0, 5).map((r) => r.note)); ck(`${s}/${st} 同じタスクで setCellValues を 5 回`, v.join() === 'n0,n1,n2,n3,n4', v)
  await cell(p, k[0], 'name').click(); await p.keyboard.press('Delete'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Delete'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Delete'); await w(p, 1200)
  v = await p.evaluate(() => window.__r.a.slice(0, 4).map((r) => r.name)); ck(`${s}/${st} 続けて Delete`, !v[0] && !v[1] && !v[2] && v[3] === 'Z3', v)
  for (let i = 0; i < 3; i++) await p.keyboard.press('Control+z'); await w(p, 1500)
  v = await p.evaluate(() => window.__r.a.slice(0, 4).map((r) => r.name)); ck(`${s}/${st} 続けて Ctrl+Z ×3`, v.join() === 'Z0,Z1,Z2,Z3', v)
  // 編集中に外の更新
  await cell(p, k[2], 'name').dblclick(); await p.keyboard.type('EE'); await p.evaluate((s) => { const f = () => window.__setRows((r) => r.slice(1)); s === 'trans' ? window.startTransition(f) : f() }, s); await p.keyboard.type('FF'); await w(p, 800); await p.keyboard.press('Enter'); await w(p, 1000)
  v = await p.evaluate(() => window.__r.a.slice(0, 4).map((r) => r.id + ':' + r.name)); ck(`${s}/${st} 編集中に上の行が消える`, v[1].endsWith('EEFF') || v[1].includes('EEFF'), v)
  if (s === 'defer') { await cell(p, k[2], 'name').dblclick(); await p.keyboard.type('Q'); await p.evaluate(() => window.__setC((c) => c.filter((x) => x.key !== 'name'))); await w(p, 1000); console.log('編集中の列を消す', await p.evaluate(() => [document.querySelector('.ssg-cell-editor,.ssg-root input:not([type=checkbox])')?.className, window.__r.a[1].name])) }
  console.log('errs', p.errs.slice(0, 3)); await p.context().close()
}
await done()