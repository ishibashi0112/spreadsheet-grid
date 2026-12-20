// 起動と道具の一覧・getCapabilities を各モードで見る
const { open, show } = require('./lib.cjs')
;(async () => {
  for (const q of ['', '?store=reconcile', '?store=set', '?group=1', '?tree=1', '?nocreate=1', '?nonotes=1', '?readonly=1']) {
    const t = await open(q)
    const caps = await t.grid((g) => g.getCapabilities())
    const names = await t.page.evaluate(() => window.agentTools.definitions.map((d) => d.name))
    show(`caps ${q}`, { insertRows: caps.insertRows, deleteRows: caps.deleteRows, cellNotes: caps.cellNotes, editNotes: caps.editNotes, readOnly: caps.readOnly, treeData: caps.treeData, rowGroups: caps.rowGroups, changeTracking: caps.changeTracking })
    if (q === '') show('names', names)
    const view = await t.run('parts_get_view', {})
    show(`get_view.features ${q}`, view.features)
    show(`warnings ${q}`, t.warnings())
    await t.browser.close()
  }
})()