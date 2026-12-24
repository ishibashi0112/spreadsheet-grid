import { runOne } from './t03-add-feature.mjs'
const keys = process.argv.slice(2)
const out = []
for (const k of keys) {
  const r = await runOne(k, { quiet: true })
  const keep = (x) => JSON.stringify(x)
  console.log(`== ${k} settled=${r.settled} ${r.ms}ms busySeen=${r.busySeen}`)
  console.log(`  before: active=${keep(r.before.active)} sel=${keep(r.before.sel?.range)} scroll=${keep(r.before.scroll)} canUndo=${r.before.canUndo} row2=${r.before.row2}`)
  console.log(`  after : sameRoot=${r.after.sameRoot} sameHandle=${r.after.sameHandle} roots=${r.after.roots} active=${keep(r.after.active)} sel=${keep(r.after.sel?.range)} scroll=${keep(r.after.scroll)} canUndo=${r.after.canUndo}`)
  console.log(`  newLog: ${keep(r.after.newLog.filter((e) => e.kind !== 'activeCell'))} activeCellEvents=${r.after.newLog.filter((e) => e.kind === 'activeCell').length}`)
  console.log(`  check : ${keep(r.check)}`)
  console.log(`  undo  : ${keep(r.undo)}`)
  console.log(`  loaded: ${r.loaded.filter((u) => u.includes('lazy-chunks') || u.includes('assets/')).join(', ')} (+${r.loaded.filter((u) => !u.includes('lazy-chunks') && !u.includes('assets/')).length} core)`)
  if (r.notices.length) console.log(`  notices: ${keep(r.notices).slice(0, 1500)}`)
  if (r.errors.length) console.log(`  errors: ${keep(r.errors).slice(0, 1500)}`)
  out.push(r)
}
import { writeFileSync } from 'node:fs'
writeFileSync(`/tmp/dogfood-lazy/solid-vite-shots/t03-${process.env.TAG ?? 'lazy'}.json`, JSON.stringify(out, null, 1))