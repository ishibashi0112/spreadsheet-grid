const { open, show } = require('./lib.cjs')
const settle = (t) => t.page.waitForTimeout(450)
;(async () => {
  const t = await open()
  await t.run('bom_set_view', { mode: 'replace', filters: [{ column: 'name', op: 'contains', value: 'モーター', values: null, to: null, join: null }], sort: null, search: null, hide: null, show: null })
  await t.clearLog()
  for (const [label, input] of [
    ['close P1-1-1 (matched row)', { target: 'treeRows', open: false, keys: ['P1-1-1'], column: null }],
    ['open P1-1-1 again', { target: 'treeRows', open: true, keys: ['P1-1-1'], column: null }],
    ['close P2 and P3', { target: 'treeRows', open: false, keys: ['P2', 'P3'], column: null }],
    ['close P2 again (already closed)', { target: 'treeRows', open: false, keys: ['P2'], column: null }],
    ['open filtered-out P3-2-2', { target: 'treeRows', open: true, keys: ['P3-2-2'], column: null }],
    ['open leaf under closed P2', { target: 'treeRows', open: true, keys: ['P2-1-1-1'], column: null }],
  ]) {
    const r = await t.run('bom_open_rows', input)
    await settle(t)
    const keys = input.keys
    const rr = []
    for (const k of keys) {
      const idx = await t.grid((g, k) => g.getViewRowIndex(k), k)
      rr.push(`${k}:viewIdx=${idx}`)
    }
    const scr = await t.screenRows()
    show(label, { result: { changed: r.changed, unchanged: r.unchanged }, screen: keys.map((k) => scr.find((s) => s.key === k)?.expanded ?? 'notOnScreen'), rr, treeOpenLog: (await t.appLog()).filter((l) => l.type === 'treeOpen').map((l) => l.value) })
    await t.clearLog()
  }
  // 絞り込みを外したあとの開閉(P3-2-2 を開いたことが漏れていないか)
  await t.run('bom_set_view', { mode: 'replace', filters: [], sort: null, search: null, hide: null, show: null })
  show('after clear: closed', (await t.run('bom_get_view', {})).view.treeRows, )
  show('state has P3-2-2 closed?', await t.grid((g) => g.getState().closedTreeRows.includes('P3-2-2')))
  await t.browser.close()
})()