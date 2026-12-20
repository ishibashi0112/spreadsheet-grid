// 足した行のキーを次の呼び出しで使えるのはいつか(同期 / マイクロタスク / 1 フレーム)
const { open, show } = require('./lib.cjs')
const q = process.argv[2] ?? ''
;(async () => {
  const t = await open(q)
  const r = await t.page.evaluate(async () => {
    const g = window.grid
    const out = {}
    const a = g.insertRows({ after: 'P-0005', values: [{ name: 'T1' }] })
    out.sync = g.insertRows({ after: a.rowKeys[0], values: [{ name: 'sync' }], dryRun: true }).reason ?? 'ok'
    await Promise.resolve()
    out.micro = g.insertRows({ after: a.rowKeys[0], values: [{ name: 'micro' }], dryRun: true }).reason ?? 'ok'
    await new Promise((r) => setTimeout(r, 0))
    out.task = g.insertRows({ after: a.rowKeys[0], values: [{ name: 'task' }], dryRun: true }).reason ?? 'ok'
    await new Promise((r) => requestAnimationFrame(r))
    out.frame = g.insertRows({ after: a.rowKeys[0], values: [{ name: 'frame' }], dryRun: true }).reason ?? 'ok'
    out.delAfterFrame = g.deleteRows([a.rowKeys[0]], { dryRun: true }).deleted
    return out
  })
  show(`timing ${q}`, r)
  show('warnings', t.warnings())
  await t.browser.close()
})()