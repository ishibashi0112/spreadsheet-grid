// open_rows の treeRows(キー / null、絞り込みなし / あり)と get_view / read_rows / 画面を比べる
const { open, show } = require('./lib.cjs')
const closedOnScreen = (rows) => rows.filter((r) => r.expanded === 'false').map((r) => r.key)
;(async () => {
  const t = await open()
  const gv = async () => (await t.run('bom_get_view', {})).view.treeRows
  const openOf = async (keys) => {
    const out = {}
    for (const k of keys) {
      const idx = await t.grid((g, k) => g.getViewRowIndex(k), k)
      out[k] = { viewIndex: idx }
    }
    return out
  }
  await t.clearLog()
  let r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: ['P1-2'], column: null })
  show('open P1-2', r)
  show('get_view treeRows', await gv())
  show('screen', (await t.screenRows()).slice(0, 12).map((s) => `${s.key}:${s.expanded}`))
  show('log treeOpen', (await t.appLog()).filter((l) => l.type === 'treeOpen'))
  // 深い行のキーで開く = 親も開く
  await t.clearLog()
  r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: ['P2-3-4'], column: null })
  show('open P2-3-4 (closed parent P2-3)', r)
  show('log treeOpen', (await t.appLog()).filter((l) => l.type === 'treeOpen'))
  show('get_view treeRows', await gv())
  // もう開いている・無い・葉・数のキー
  r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: ['P1-2', 'NOPE', 'P1-1-1-1', 5], column: null })
  show('open already/nope/leaf/number', r)
  // 閉じる(子を持つ行)
  r = await t.run('bom_open_rows', { target: 'treeRows', open: false, keys: ['P1'], column: null })
  show('close P1', r)
  show('screen after close P1', (await t.screenRows()).slice(0, 4).map((s) => `${s.key}:${s.expanded}`))
  // すべて開く / すべて閉じる
  r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: null, column: null })
  show('open all', r)
  show('get_view treeRows', await gv())
  r = await t.run('bom_open_rows', { target: 'treeRows', open: false, keys: null, column: null })
  show('close all', r)
  show('get_view treeRows', await gv())
  show('screen', (await t.screenRows()).map((s) => `${s.key}:${s.expanded}`))
  // 戻す: 根だけ開く
  r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: ['P1', 'P2', 'P3', 'P4', 'P5'], column: null })
  show('open roots', r)
  // 200 を超えるキー
  r = await t.run('bom_open_rows', { target: 'treeRows', open: true, keys: Array.from({ length: 201 }, (_, i) => 'K' + i), column: null })
  show('201 keys', r)
  // 誤った target・誤った型
  show('bad target', await t.run('bom_open_rows', { target: 'rows', open: true, keys: null, column: null }))
  show('groups target', await t.run('bom_open_rows', { target: 'groups', open: true, keys: null, column: null }))
  show('detailRows target', await t.run('bom_open_rows', { target: 'detailRows', open: false, keys: null, column: null }))
  show('open as string', await t.run('bom_open_rows', { target: 'treeRows', open: 'yes', keys: ['P1-1'], column: null }))
  show('missing fields', await t.run('bom_open_rows', { target: 'treeRows' }))
  await t.browser.close()
})()