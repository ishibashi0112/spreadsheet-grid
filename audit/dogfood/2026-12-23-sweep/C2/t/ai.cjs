const { boot } = require('./lib2.cjs')
;(async () => { const [view, mode, ex] = [process.argv[2], process.argv[3], process.argv[4] ?? '']; const h = await boot('view=' + view + ex, { prod: mode === 'prod' }); const { page } = h
 const S = h.setStep; const snap = () => h.ev(() => JSON.stringify(t.rows())); const ids = () => h.ev(() => t.rows().map((r) => r.id).join())
 const c = async (l) => { await h.check(l); const u = await page.textContent('[data-unsaved]'); const g = await h.ev(() => { const x = t.grid.getChanges(); return `未保存 ${x.rowCount} 行 / ${x.cellCount} セル` }); if (u !== g) console.log('NG 表示', l, u, g) }
 const s0 = await snap(); const stack = [s0]
 const step = async (l, f) => { S(l); const r = await f(); await h.wait(150); const s = await snap(); if (s !== stack.at(-1)) stack.push(s); else console.log('  変化なし', l, JSON.stringify(r)?.slice(0, 300)); await c(l); return r }
 let r = await step('add_rows 末尾', () => h.tool('add_rows', { rows: [{ cells: [{ column: 'name', value: 'AI ポンプ' }, { column: 'owner', value: '森' }, { column: 'hours', value: '12' }, { column: 'tags', value: '油圧' }] }, { cells: [{ column: 'name', value: 'AI 弁' }] }], before: null, after: 'E0003' })); console.log('  ', JSON.stringify(r)); const [k1, k2] = r.rowKeys ?? r.added?.map((x) => x.rowKey ?? x) ?? []
 await step('人が AI の行を編集', async () => { await h.dbl(k1, 'name'); await h.key('Control+a'); await page.keyboard.type('Pump A'); await h.key('Enter') })
 await step('人が AI の行の日付', async () => { await h.dbl(k1, 'nextDate'); await page.waitForSelector('[data-my=calendar]'); await page.locator('[data-my=calendar] .my-cells button, [data-day]').nth(12).click() })
 await step('AI が人の直した行へ', () => h.tool('set_cells', { edits: [{ rowKey: k1, column: 'hours', value: 99 }, { rowKey: 'E0002', column: 'cost', value: 777 }] }))
 await step('delete_rows', () => h.tool('delete_rows', { rowKeys: [k2, 'E0001', 'E0005'] }))
 await step('人が行を消す', async () => { await h.click('E0006', 'name', { button: 'right' }); await page.click('[data-item=deleteRows]') })
 await step('actions finish', () => h.tool('finish', { rowKeys: ['E0007', k1] }))
 await step('入力行', async () => { await h.ev(() => t.grid.focusNewRow()); await h.wait(300); const n = page.locator('.ssg-body-row--new[data-pane=center] [data-ssg-col-key=name]'); await n.dblclick(); await page.keyboard.type('New'); await h.key('Tab'); await h.wait(100); await h.click('E0119', 'name') })
 await step('revert_changes 1 行', () => h.tool('revert_changes', { rowKeys: ['E0002'] }))
 await step('set_notes(行は変わらない)', () => h.tool('set_notes', { notes: [{ rowKey: 'E0003', column: 'name', text: 'AI メモ' }] }))
 console.log('  段の数', stack.length, 'メモ', JSON.stringify(await h.ev(() => t.notes())))
 S('undo/redo'); await h.click('E0119', 'name')
 for (let round = 0; round < 3; round++) {
  for (let i = stack.length - 2; i >= 0; i--) { await h.key('Control+z'); await h.wait(60); if ((await snap()) !== stack[i]) { console.log('NG undo', round, i, (await ids()).slice(0, 80)); break } if (round === 0) await c(`undo ${i}`) }
  if ((await snap()) !== s0) console.log('NG 最初に戻らない')
  for (let i = 1; i < stack.length; i++) { await h.key('Control+y'); await h.wait(60); if ((await snap()) !== stack[i]) { console.log('NG redo', round, i); break } if (round === 1) await c(`redo ${i}`) }
 }
 S('途中まで戻して AI が書く'); for (let i = 0; i < 3; i++) await h.key('Control+z'); await h.wait(100); await h.tool('set_cells', { edits: [{ rowKey: 'E0003', column: 'memo', value: 'AI' }] }); await h.wait(100); await c('枝分かれ'); await h.key('Control+y'); await h.wait(100); h.is('redo は消える', (await h.row('E0003')).memo, 'AI')
 S('編集中に AI が同じ行・別の行'); await h.dbl('E0003', 'memo'); await h.key('Control+a'); await page.keyboard.type('typed'); await h.tool('set_cells', { edits: [{ rowKey: 'E0003', column: 'hours', value: 5 }, { rowKey: 'E0004', column: 'memo', value: 'zz' }] }); console.log('  編集中', await h.ev(() => document.activeElement?.value)); await h.key('Enter'); await h.wait(150); h.is('打った値', [(await h.row('E0003')).memo, (await h.row('E0003')).hours, (await h.row('E0004')).memo], ['typed', 5, 'zz']); await c('編集中の AI')
 S('編集中に AI がその上へ行を足す・消す'); await h.dbl('E0007', 'memo'); await h.key('Control+a'); await page.keyboard.type('seven'); await h.tool('add_rows', { rows: [{ cells: [{ column: 'name', value: '割り込み' }] }], before: 'E0003', after: null }); await h.tool('delete_rows', { rowKeys: ['E0004'] }); await h.key('Enter'); await h.wait(150); h.is('打った行に入る', (await h.row('E0007')).memo, 'seven'); await c('編集中の行の足し引き')
 S('編集中の行を AI が消す'); await h.dbl('E0008', 'memo'); await h.key('Control+a'); await page.keyboard.type('gone'); await h.tool('delete_rows', { rowKeys: ['E0008'] }); await h.wait(100); await h.key('Enter'); await h.wait(150); console.log('  gone を持つ行', await h.ev(() => t.rows().filter((r) => r.memo === 'gone').map((r) => r.id))); await c('編集中の行が消える')
 S('保存 → 編集 → undo'); await page.click('[data-save]'); await h.ev(() => P.setBase()); await c('保存'); await h.tool('set_cells', { edits: [{ rowKey: 'E0010', column: 'memo', value: 'x' }] }); await h.wait(100); await c('保存後'); await h.click('E0010', 'name'); await h.key('Control+z'); await h.wait(100); await c('保存後 undo'); await h.key('Control+z'); await h.wait(100); await c('保存より前へ undo'); await h.key('Control+z', 'Control+z', 'Control+z'); await h.wait(100); await c('さらに undo'); for (let i = 0; i < 5; i++) await h.key('Control+y'); await h.wait(100); await c('redo で戻る')
 console.log('知らせ'); h.diag(); await h.close() })().catch((e) => { console.error('失敗', e); process.exit(1) })
