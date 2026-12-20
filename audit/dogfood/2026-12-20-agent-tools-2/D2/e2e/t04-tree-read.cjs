// read_rows の木の形と画面を比べる
const { open, show } = require('./lib.cjs')
;(async () => {
  const t = await open()
  const r = await t.run('bom_read_rows', { start: 0, count: 12, columns: null })
  show('read_rows 0..12', r)
  show('screen', (await t.screenRows()).slice(0, 8))
  // 閉じた親 P1-1 の下の行も数える = 位置 2 は P1-1-1 のはず
  const r2 = await t.run('bom_read_rows', { start: 1, count: 3, columns: ['partNo', 'name', 'secret'] })
  show('read_rows with secret column', r2)
  const r3 = await t.run('bom_read_rows', { start: 520, count: 50, columns: null })
  show('read_rows tail', { more: r3.more, n: r3.rows?.length, last: r3.rows?.at(-1), start: r3.start })
  const r4 = await t.run('bom_read_rows', { start: 9999, count: 5, columns: null })
  show('read_rows out of range', r4)
  const r5 = await t.run('bom_read_rows', { start: -1, count: 0, columns: [] })
  show('read_rows negative', r5)
  // すべての行を読み、木の形を rows の parent と比べる
  const all = []
  for (let s = 0; ; s += 50) {
    const x = await t.run('bom_read_rows', { start: s, count: 50, columns: ['partNo'] })
    all.push(...x.rows)
    if (!x.more) break
  }
  const appRows = await t.page.evaluate(() => window.__app.rows())
  const byKey = new Map(appRows.map((r) => [r.partNo, r]))
  const problems = []
  const childCount = new Map()
  for (const r of appRows) if (r.parent) childCount.set(r.parent, (childCount.get(r.parent) ?? 0) + 1)
  const levelOf = (k) => { let n = 0, p = byKey.get(k).parent; while (p) { n++; p = byKey.get(p).parent } return n }
  for (const row of all) {
    const src = byKey.get(row.key)
    if (!src) { problems.push(['nokey', row.key]); continue }
    if ((row.tree?.parent ?? null) !== src.parent) problems.push(['parent', row.key, row.tree?.parent, src.parent])
    if (row.tree?.level !== levelOf(row.key)) problems.push(['level', row.key, row.tree?.level])
    if ((row.tree?.children ?? 0) !== (childCount.get(row.key) ?? 0)) problems.push(['children', row.key, row.tree?.children])
  }
  show('all rows read', { n: all.length, problems: problems.slice(0, 10), nProblems: problems.length, sampleLeaf: all[3], sampleParent: all[0] })
  // 画面の開閉と read_rows の open を比べる
  const screen = await t.screenRows()
  const allByKey = new Map(all.map((r) => [r.key, r]))
  const mism = screen.filter((s) => {
    const a = allByKey.get(s.key)
    const scrOpen = s.expanded === null ? undefined : s.expanded === 'true'
    return a?.tree?.open !== scrOpen
  })
  show('open mismatches (screen vs read_rows)', mism)
  const text = JSON.stringify(all) + JSON.stringify(r) + JSON.stringify(r2)
  show('secret leak?', /7\d{6}|140,?0/.test(text))
  await t.browser.close()
})()