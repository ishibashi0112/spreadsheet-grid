// メモ: setCellNotes / getCellNotes / set_notes / read_rows の notes
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const t = await open(q, { policy: 'yes' })
  const { run, grid } = t
  show('getCellNotes start', await grid((g) => g.getCellNotes()))
  // read_rows: 見せない列(cost)のメモが漏れないか
  const rr = await run('parts_read_rows', { start: 0, count: 6, columns: null })
  show('read_rows notes', rr.rows.map((x) => ({ key: x.key, notes: x.notes })))
  show('read_rows columns=[cost]', await run('parts_read_rows', { start: 4, count: 1, columns: ['cost'] }))
  show('read_rows columns=[name]', (await run('parts_read_rows', { start: 0, count: 6, columns: ['name'] })).rows.map((x) => ({ key: x.key, notes: x.notes })))

  // ハンドル: 足す・直す・消す・読み取り専用・見せない列(ハンドルは見せない列の考えが無い)・無い列・無い行・同じ・空のメモを消す
  let r = await grid((g) => g.setCellNotes([
    { rowKey: 'P-0001', columnKey: 'name', text: '新しいメモ' },
    { rowKey: 'P-0002', columnKey: 'name', text: '旧品番あり(直した)' },
    { rowKey: 'P-0003', columnKey: 'qty', text: '読み取り専用を直す' },
    { rowKey: 'P-0004', columnKey: 'cost', text: '原価のメモ' },
    { rowKey: 'P-0004', columnKey: 'nope', text: 'x' },
    { rowKey: 'NOPE', columnKey: 'name', text: 'x' },
    { rowKey: 'P-0005', columnKey: 'cost', text: '原価は見直し中(社外秘)' },
    { rowKey: 'P-0006', columnKey: 'name', text: '   ' },
    { rowKey: 'P-0007', columnKey: 'name', text: '同じセルに 2 回 a' },
    { rowKey: 'P-0007', columnKey: 'name', text: '同じセルに 2 回 b' },
  ]))
  await t.frames()
  show('setCellNotes result', r)
  show('notesChange log', (await t.appLog()).filter((e) => e.type === 'notesChange').map((e) => ({ len: e.value.length, type: e.value.change.type, key: e.value.change.rowKey, col: e.value.change.columnKey, text: e.value.change.note?.text })))
  show('getCellNotes after', await grid((g) => g.getCellNotes()))
  show('screen notes', (await t.screenRows()).slice(0, 8).map((x) => `${x.key} ${x.notes ?? ''}`))
  await t.clearLog()
  // 消す
  r = await grid((g) => g.setCellNotes([{ rowKey: 'P-0001', columnKey: 'name', text: '' }, { rowKey: 'P-0008', columnKey: 'name', text: '' }]))
  show('delete note', r)
  show('notesChange log 2', (await t.appLog()).filter((e) => e.type === 'notesChange').map((e) => ({ len: e.value.length, type: e.value.change.type, key: e.value.change.rowKey, prev: e.value.change.previous?.text })))
  // dryRun
  r = await grid((g) => g.setCellNotes([{ rowKey: 'P-0009', columnKey: 'name', text: 'dry' }], { dryRun: true }))
  show('dryRun', { r, notes: (await grid((g) => g.getCellNotes())).length })
  await t.clearLog()

  // 道具: set_notes
  const def = await t.page.evaluate(() => window.agentTools.definitions.find((d) => d.name === 'parts_set_notes'))
  show('set_notes def', def.description)
  r = await run('parts_set_notes', { notes: [
    { rowKey: 'P-0010', column: 'name', text: 'AI のメモ' },
    { rowKey: 'P-0002', column: 'name', text: 'AI が直した' },
    { rowKey: 'P-0003', column: 'qty', text: 'AI が読み取り専用を直す' },
    { rowKey: 'P-0004', column: 'cost', text: 'AI の原価メモ' },
    { rowKey: 'P-0005', column: 'cost', text: '' },
    { rowKey: 'P-0011', column: 'name', text: '' },
    { rowKey: 'NOPE', column: 'name', text: 'x' },
  ] })
  show('set_notes result', r)
  show('confirm request', (await t.appLog()).filter((e) => e.type === 'confirm:open').map((e) => e.value))
  show('notesChange', (await t.appLog()).filter((e) => e.type === 'notesChange').map((e) => ({ type: e.value.change.type, key: e.value.change.rowKey, col: e.value.change.columnKey })))
  show('notes now', await grid((g, a, app) => app.notes()))
  // 同じセルを 2 回
  show('dup cell', await run('parts_set_notes', { notes: [{ rowKey: 'P-0012', column: 'name', text: 'a' }, { rowKey: 'P-0012', column: 'name', text: 'b' }] }))
  // 改行・長い文
  show('long', await run('parts_set_notes', { notes: [{ rowKey: 'P-0013', column: 'name', text: '1 行目\n2 行目' + 'あ'.repeat(600) }] }))
  const rr2 = await run('parts_read_rows', { start: 12, count: 1, columns: ['name'] })
  show('read long note', rr2.rows[0].notes?.name?.length)
  // 断る
  await t.page.evaluate(() => { window.__app.confirmPolicy.value = 'no' })
  show('declined', await run('parts_set_notes', { notes: [{ rowKey: 'P-0014', column: 'name', text: '断られる' }] }))
  show('warnings', t.warnings())
  await t.browser.close()
})()