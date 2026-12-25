import { open, done, w, ck, cell, ev, clr } from './lib.mjs'
const rows = (p, id) => p.evaluate((i) => window.__r[i].map((r) => ({ ...r })), id)
const act = (p) => p.evaluate(() => { const a = document.activeElement; return a?.className?.toString().slice(0, 60) || a?.id || a?.tagName })
// --- 2 grids
{
  const p = await open('two'); await w(p, 1200)
  await cell(p, 'a1', 'name').click(); await p.keyboard.type('XX'); await p.keyboard.press('Enter'); await w(p)
  await cell(p, 'b1', 'name').click(); await p.keyboard.type('YY'); await p.keyboard.press('Enter'); await w(p)
  await p.keyboard.press('Control+z'); await w(p)
  let a = await rows(p, 'a'), b = await rows(p, 'b')
  ck('undo は b だけ', a[1].name === 'XX' && b[1].name === 'b-item1', [a[1].name, b[1].name])
  // copy a->b
  await cell(p, 'a2', 'name').click(); await cell(p, 'a4', 'qty').click({ modifiers: ['Shift'] }); await p.keyboard.press('Control+c'); await w(p)
  await cell(p, 'b10', 'name').click(); await p.keyboard.press('Control+v'); await w(p, 300)
  b = await rows(p, 'b'); ck('a→b の貼り付け', b[10].name === 'a-item2' && b[12].qty === 4 && b[11].cat === 'D', [b[10], b[12]].map((x) => [x.name, x.cat, x.qty]))
  // cut a -> paste b
  await cell(p, 'a2', 'name').click(); await p.keyboard.press('Control+x'); await w(p); await cell(p, 'b15', 'name').click(); await p.keyboard.press('Control+v'); await w(p, 300)
  a = await rows(p, 'a'); b = await rows(p, 'b'); console.log('  切り取り a→b: ', a[2].name, b[15].name)
  await cell(p, 'a3', 'name').click(); await p.keyboard.press('Control+v'); await w(p, 300); a = await rows(p, 'a'); console.log('  続けて a へ貼る', a[2].name, a[3].name)
  // edit a open then click b
  await cell(p, 'a5', 'name').dblclick(); await p.keyboard.type('ZZ'); await cell(p, 'b5', 'cat').click(); await w(p, 300); a = await rows(p, 'a')
  ck('a の編集中に b を押すと確定', a[5].name.includes('ZZ'), a[5].name); ck('  フォーカスは b', await p.evaluate(() => document.querySelectorAll('.ssg-root')[1].contains(document.activeElement)))
  // select editor a open -> click b
  await cell(p, 'a6', 'cat').dblclick(); await w(p); await cell(p, 'b6', 'name').dblclick(); await w(p, 300); ck('select を開いたまま b を編集', await p.locator('.ssg-cell-editor').count() === 1, await p.locator('.ssg-cell-editor').count()); await p.keyboard.press('Escape')
  // ctx menu a then ctx menu b
  await cell(p, 'a7', 'name').click({ button: 'right' }); await w(p); await cell(p, 'b8', 'name').click({ button: 'right' }); await w(p, 300); ck('右クリックのメニューは 1 つ', await p.locator('[role=menu]').count() === 1, await p.locator('[role=menu]').count()); await p.keyboard.press('Escape')
  // find both
  await cell(p, 'a1', 'name').click(); await p.keyboard.press('Control+f'); await w(p); await cell(p, 'b1', 'name').click(); await p.keyboard.press('Control+f'); await w(p); const fb = await p.locator('.ssg-find-bar').count(); await p.keyboard.type('item3'); await w(p, 500); const m = await p.locator('.ssg-find-mark').evaluateAll((e) => e.map((x) => x.closest('[data-row-key]').dataset.rowKey[0])); ck('検索は b だけ', new Set(m).size === 1 && m[0] === 'b', [fb, new Set(m).size]); await p.keyboard.press('Escape')
  // dup ids
  ck('id の重複なし', (await p.evaluate(() => { const x = [...document.querySelectorAll('[id]')].map((e) => e.id); return x.filter((v, i) => x.indexOf(v) !== i) })).length === 0)
  // Tab order
  await p.locator('#before').focus(); const seq = []; for (let i = 0; i < 14; i++) { await p.keyboard.press('Tab'); seq.push(await act(p)) } console.log('  Tab', seq)
  ck('エラーなし', p.errs.length === 0, p.errs)
}
// nested
{
  const p = await open('nested'); await w(p, 1000)
  await p.evaluate(() => { window.__h.o.expandAllDetailRows ? 0 : 0 })
  await p.locator('.ssg-root').first().locator('[data-row-key="o0"] button').first().click(); await w(p, 500)
  ck('内側が出る', await p.locator('.ssg-root').count() === 2, await p.locator('.ssg-root').count())
  const I = '.ssg-root .ssg-root'
  await cell(p, 'o0', 'name').click(); await p.keyboard.type('OUT'); await p.keyboard.press('Enter'); await w(p)
  await cell(p, 'in-o00', 'name', I).click(); await p.keyboard.type('IN'); await p.keyboard.press('Enter'); await w(p, 200)
  let o = await rows(p, 'o'), i = await rows(p, 'in-o0'); ck('内の編集は内だけ', i[0].name === 'IN' && o[0].name === 'OUT', [i[0].name, o[0].name])
  await clr(p); await p.keyboard.press('Control+z'); await w(p, 200); await p.keyboard.press('Control+z'); await w(p, 200); o = await rows(p, 'o'); i = await rows(p, 'in-o0'); ck('内の Ctrl+Z(履歴なしでも外へ行かない)', o[0].name === 'OUT' && i[0].name !== 'IN', [o[0].name, i[0].name])
  await p.keyboard.press('Control+y'); await w(p, 200); o = await rows(p, 'o'); ck('内の Ctrl+Y', o[0].name === 'OUT')
  await cell(p, 'in-o02', 'name', I).click(); await p.keyboard.press('Control+a'); await w(p); console.log('  Ctrl+A 後', await p.evaluate(() => [window.__h.o.getSelectedRange?.(), window.__h['in-o0'].getSelectedRange?.(), window.__h.o.getSelectionRanges?.(), window.__h['in-o0'].getSelectionRanges?.()]))
  await cell(p, 'in-o02', 'name', I).click(); await clr(p); await p.keyboard.press('Delete'); await w(p, 200); ck('内の Delete', (await ev(p, 'o', 'rows')).length === 0 && (await ev(p, 'in-o0', 'rows')).length === 1, await ev(p))
  await p.evaluate(() => navigator.clipboard.writeText('P1\tB')); await cell(p, 'in-o03', 'name', I).click(); await clr(p); await p.keyboard.press('Control+v'); await w(p, 300); ck('内の貼り付け', (await ev(p, 'o', 'rows')).length === 0 && (await rows(p, 'in-o0'))[3].name === 'P1')
  await clr(p); await p.keyboard.press('Control+x'); await w(p, 200); await cell(p, 'in-o04', 'name', I).click(); await p.keyboard.press('Control+v'); await w(p, 300); ck('内の切り取り→貼り付け', (await ev(p, 'o', 'rows')).length === 0)
  await p.keyboard.press('Control+f'); await w(p, 200); ck('内の Ctrl+F は 1 つ', await p.locator('.ssg-find-bar').count() === 1 && await p.locator(I + ' .ssg-find-bar').count() === 1, [await p.locator('.ssg-find-bar').count(), await p.locator(I + ' .ssg-find-bar').count()]); await p.keyboard.type('item'); await w(p, 400); await p.keyboard.press('Escape'); await w(p); ck('内の検索の Esc', await p.locator('.ssg-find-bar').count() === 0)
  await cell(p, 'in-o05', 'name', I).click({ button: 'right' }); await w(p, 200); ck('内の右クリックは 1 つ', await p.locator('[role=menu]').count() === 1, await p.locator('[role=menu]').count()); await clr(p); await p.getByRole('menuitem', { name: '行を削除' }).click(); await w(p, 300); ck('内の行を削除は内', (await ev(p, 'o', 'rows')).length === 0 && (await rows(p, 'in-o0')).length === 9 && (await rows(p, 'o')).length === 20)
  await cell(p, 'in-o06', 'name', I).click(); await p.keyboard.press('Shift+F2'); await w(p, 400); console.log('  内の Shift+F2 でメモの画面', await p.locator('.ssg-note-editor').count()); await p.keyboard.press('Escape')
  await cell(p, 'in-o06', 'name', I).click(); await p.keyboard.press('Alt+ArrowDown'); await w(p, 300); console.log('  内の Alt+↓', await p.locator('.ssg-menu-panel').count()); await p.keyboard.press('Escape'); await w(p)
  // 内の fill handle drag
  await cell(p, 'in-o06', 'qty', I).click(); await w(p); await clr(p); const fh = p.locator(I + ' .ssg-fill-handle').first(); const bb = await fh.boundingBox(); if (bb) { await p.mouse.move(bb.x + 3, bb.y + 3); await p.mouse.down(); await p.mouse.move(bb.x + 3, bb.y + 60, { steps: 5 }); await p.mouse.up(); await w(p, 300); ck('内のフィル', (await ev(p, 'o', 'rows')).length === 0 && (await ev(p, 'in-o0', 'rows')).length === 1, await ev(p)) }
  await p.keyboard.press('Escape')
  // 内の range drag → 外の選択が変わらない
  await clr(p); await cell(p, 'in-o01', 'name', I).hover(); await p.mouse.down(); await cell(p, 'in-o03', 'cat', I).hover(); await p.mouse.up(); await w(p); ck('内のドラッグの範囲で外は変わらない', (await ev(p, 'o')).length === 0, await ev(p, 'o'))
  // 内の列幅ドラッグ・ソート
  // 内の編集中に外のセルを押す
  await cell(p, 'in-o01', 'name', I).dblclick(); await p.keyboard.type('Q'); await cell(p, 'o0', 'name').click(); await w(p, 300); ck('内の編集中に外を押すと確定', (await rows(p, 'in-o0'))[1].name.includes('Q'), (await rows(p, 'in-o0'))[1].name)
  // 内の編集の Esc / 内のエディタの Escape が外へ
  ck('エラーなし', p.errs.length === 0, p.errs)
  await p.screenshot({ path: 'nested.png' })
}
// cell grid
{
  const p = await open('cellgrid'); await w(p, 1200); const I = '.ssg-root .ssg-root'
  ck('セルの中の表が出る', await p.locator(I).count() >= 3, await p.locator(I).count())
  await clr(p); await cell(p, 'in-o00', 'name', I).click(); await w(p); console.log('  活性', await ev(p)); await p.keyboard.type('IN'); await p.keyboard.press('Enter'); await w(p, 300); let i = await rows(p, 'in-o0'); ck('セルの中の表に打てる', i[0].name === 'IN', [i[0].name, await ev(p)])
  await clr(p); await p.keyboard.press('ArrowDown'); await w(p); await p.keyboard.press('Delete'); await w(p, 200); console.log('  ↓ Delete', await ev(p))
  await cell(p, 'in-o00', 'name', I).dblclick(); await w(p, 200); console.log('  dbl', await p.locator('.ssg-cell-editor').count()); await p.keyboard.press('Escape'); await w(p)
  await cell(p, 'in-o00', 'name', I).click({ button: 'right' }); await w(p, 200); console.log('  右クリック', await p.locator('[role=menu]').count()); await p.keyboard.press('Escape'); await w(p)
  await clr(p); await cell(p, 'in-o01', 'name', I).hover(); await p.mouse.down(); await cell(p, 'in-o02', 'cat', I).hover(); await p.mouse.up(); await w(p); console.log('  ドラッグ', await ev(p), await p.evaluate(() => [window.__h.o.getSelectionRanges(), window.__h['in-o0'].getSelectionRanges()]))
  await clr(p); await p.keyboard.press('Control+z'); await w(p, 200); console.log('  Ctrl+Z', await ev(p)); 
  await clr(p); await p.evaluate(() => navigator.clipboard.writeText('PP')); await p.keyboard.press('Control+v'); await w(p, 300); console.log('  貼り付け', await ev(p), (await rows(p, 'o')).slice(0, 2).map((r) => r.name))
  ck('エラーなし', p.errs.length === 0, p.errs)
}
await done()