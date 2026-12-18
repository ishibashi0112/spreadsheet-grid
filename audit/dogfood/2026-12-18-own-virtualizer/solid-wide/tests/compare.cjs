// 使い方: node compare.cjs a.json b.json  — 2 つの記録を手ごとに比べる
'use strict'
const fs = require('fs')
const [aPath, bPath] = process.argv.slice(2)
const A = JSON.parse(fs.readFileSync(aPath, 'utf8'))
const B = JSON.parse(fs.readFileSync(bPath, 'utf8'))

const FIELDS = ['mounted', 'frameDisplay', 'frameWidth', 'scroll', 'panes', 'headerX.left', 'headerX.center', 'headerX.right', 'headerDom.left', 'headerDom.center', 'headerDom.right', 'visibleCenter', 'headerGaps', 'groups', 'rowRange', 'body.rowsChecked', 'body.rowsWithGaps', 'body.rowsKeyMismatch', 'probeMissCount', 'activeCell', 'columnWidths', 'focus', 'selectedCellKey', 'topBar', 'filterList.scrollTop', 'filterList.scrollHeight', 'filterList.clientHeight', 'filterList.virtHeight', 'filterList.renderedDom', 'filterList.renderedY', 'filterList.visible', 'filterList.checked', 'filterList.gaps', 'filterMeta', 'toolPanel']

const get = (o, path) => path.split('.').reduce((x, k) => (x == null ? undefined : x[k]), o)
const str = (v) => (v === undefined ? 'undefined' : typeof v === 'string' ? v : JSON.stringify(v))
const tokDiff = (a, b, sep) => {
  const ta = new Set(String(a || '').split(sep))
  const tb = new Set(String(b || '').split(sep))
  return { onlyA: [...ta].filter((t) => !tb.has(t)).slice(0, 12), onlyB: [...tb].filter((t) => !ta.has(t)).slice(0, 12) }
}
const logKey = (l) => `${l.type}: ${l.text.replace(/\?t=\d+/g, '').replace(/:\d+:\d+/g, ':L:C')}`
const keepLog = (l) => ['warning', 'error', 'pageerror', 'warn', 'assert'].includes(l.type)

let diffSteps = 0
const bByName = new Map(B.results.map((r) => [r.name, r]))
for (const ra of A.results) {
  const rb = bByName.get(ra.name)
  if (!rb) { console.log(`## ${ra.name}: B に無い`); diffSteps++; continue }
  const lines = []
  if (ra.error !== rb.error) lines.push(`  error: A=${ra.error} / B=${rb.error}`)
  for (const f of FIELDS) {
    const va = get(ra.snap, f)
    const vb = get(rb.snap, f)
    if (str(va) === str(vb)) continue
    if (typeof va === 'string' && typeof vb === 'string' && (va.includes(' ') || va.includes('|'))) {
      const sep = va.includes('|') || vb.includes('|') ? '|' : ' '
      const d = tokDiff(va, vb, sep)
      lines.push(`  ${f}: onlyA=[${d.onlyA.join(sep)}] onlyB=[${d.onlyB.join(sep)}]`)
    } else {
      lines.push(`  ${f}: A=${str(va).slice(0, 300)} / B=${str(vb).slice(0, 300)}`)
    }
  }
  const la = ra.logs.filter(keepLog).map(logKey)
  const lb = rb.logs.filter(keepLog).map(logKey)
  if (str(la) !== str(lb)) lines.push(`  logs: A=${str(la).slice(0, 600)}\n        B=${str(lb).slice(0, 600)}`)
  if (lines.length) {
    diffSteps++
    console.log(`## ${ra.name}`)
    console.log(lines.join('\n'))
  }
}
console.log(`\n${A.label} vs ${B.label}: 手 ${A.results.length} / 差のあった手 ${diffSteps}`)
// 各記録のそれ自体の問題(白い欠け・キーの食い違い・例外・警告)
for (const R of [A, B]) {
  const issues = []
  for (const r of R.results) {
    const n = r.snap
    const f = []
    if (r.error) f.push(`error=${r.error.slice(0, 120)}`)
    if (n.headerGaps && n.headerGaps.length) f.push(`headerGaps=${str(n.headerGaps)}`)
    if (n.body && n.body.rowsWithGaps) f.push(`bodyGaps=${n.body.rowsWithGaps}/${n.body.rowsChecked} ${str(n.body.gapSamples[0])}`)
    if (n.body && n.body.rowsKeyMismatch) f.push(`keyMismatch=${n.body.rowsKeyMismatch}`)
    if (n.probeMissCount) f.push(`probeMiss=${n.probeMissCount} ${n.probeMiss.slice(0, 3).join(',')}`)
    if (n.filterList && n.filterList.gaps.length) f.push(`filterGaps=${str(n.filterList.gaps)}`)
    if (!r.settle[0].ok || !r.settle[1].ok) f.push(`settleTimeout=${str(r.settle)}`)
    const lg = r.logs.filter(keepLog)
    if (lg.length) f.push(`logs=${lg.length} ${str(lg.map(logKey)).slice(0, 300)}`)
    if (f.length) issues.push(`  ${r.name}: ${f.join(' ; ')}`)
  }
  const boot = (R.bootLogs || []).filter(keepLog)
  console.log(`\n[${R.label}] 問題のあった手 ${issues.length}${boot.length ? ` / 起動時の警告 ${boot.length}: ${str(boot.map(logKey)).slice(0, 400)}` : ''}`)
  if (issues.length) console.log(issues.join('\n'))
}