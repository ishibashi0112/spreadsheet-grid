// readOnly の間・上限(?max=3)・confirm なし・キーの形
const { open, show } = require('./lib.cjs')
;(async () => {
  {
    const t = await open('?readonly=1', { policy: 'yes' })
    const { run, grid } = t
    show('ro add_rows', await run('parts_add_rows', { rows: [{ cells: [] }], before: null, after: null }))
    show('ro delete_rows', await run('parts_delete_rows', { rowKeys: ['P-0003'] }))
    show('ro set_notes', await run('parts_set_notes', { notes: [{ rowKey: 'P-0003', column: 'name', text: '読み取り専用の表のメモ' }] }))
    show('ro handle insert', await grid((g) => g.insertRows()))
    show('ro handle delete', await grid((g) => g.deleteRows(['P-0003'])))
    show('ro handle notes', await grid((g) => g.setCellNotes([{ rowKey: 'P-0004', columnKey: 'name', text: 'x' }])))
    show('ro created', await grid((g, a, app) => app.createdCount()))
    // 読み取り専用を外す(チェックボックス)
    await t.page.click('#chk-readonly')
    await t.frames()
    show('after toggle add_rows', await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: '外した後' }] }], before: null, after: null }))
    // 聞いている間に読み取り専用にする
    await t.page.evaluate(() => { window.__app.confirmPolicy.value = 'dialog' })
    await t.start('parts_delete_rows', { rowKeys: ['P-0006'] })
    await t.page.waitForSelector('#confirm-ok')
    await t.page.click('#chk-readonly')
    await t.page.click('#confirm-ok')
    show('readOnly turned on during confirm (delete)', await t.finish())
    await t.start('parts_add_rows', { rows: [{ cells: [] }], before: null, after: null })
    show('add while readOnly (no dialog)', await t.finish())
    show('log confirm', (await t.appLog()).filter((e) => e.type.startsWith('confirm')).map((e) => e.type + ' ' + (e.value?.tool ?? e.value)))
    show('warnings', t.warnings())
    await t.browser.close()
  }
  {
    const t = await open('?max=3', { policy: 'yes' })
    const { run } = t
    show('max add 4', await run('parts_add_rows', { rows: [1, 2, 3, 4].map(() => ({ cells: [] })), before: null, after: null }))
    show('max delete 4', await run('parts_delete_rows', { rowKeys: ['P-0003', 'P-0006', 'P-0009', 'P-0012'] }))
    show('max notes 4', await run('parts_set_notes', { notes: [1, 2, 3, 4].map((i) => ({ rowKey: `P-000${i}`, column: 'name', text: 'x' })) }))
    show('max add 3', (await run('parts_add_rows', { rows: [1, 2, 3].map(() => ({ cells: [] })), before: null, after: null })).added)
    await t.browser.close()
  }
  {
    const t = await open('?noconfirm=1')
    const { run, grid } = t
    const c0 = await grid((g, a, app) => app.createdCount())
    const r = await run('parts_add_rows', { rows: [{ cells: [{ column: 'name', value: 'A' }] }, { cells: [{ column: 'name', value: 'B' }] }], before: null, after: 'P-0002' })
    show('noconfirm add', { r: r.rowKeys, created: (await grid((g, a, app) => app.createdCount())) - c0 })
    show('noconfirm delete dup + numeric + bad', await run('parts_delete_rows', { rowKeys: ['P-0003', 'P-0003', 123, 'P-0002'] }))
    show('noconfirm delete wrong type', await run('parts_delete_rows', { rowKeys: [null] }))
    show('noconfirm delete empty', await run('parts_delete_rows', { rowKeys: [] }))
    show('noconfirm delete 51', await run('parts_delete_rows', { rowKeys: Array.from({ length: 51 }, (_, i) => `P-${String(i + 1).padStart(4, '0')}`) }))
    show('noconfirm notes', await run('parts_set_notes', { notes: [{ rowKey: 'P-0010', column: 'name', text: '確認なし' }] }))
    show('noconfirm add via JSON string', await run('parts_add_rows', JSON.stringify({ rows: [{ cells: [{ column: 'name', value: 'JSON' }] }], before: null, after: null })))
    show('warnings', t.warnings())
    await t.browser.close()
  }
})()