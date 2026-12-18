// 2 つの結果(JSON)を手ごとに比べる。使い方: node compare.cjs a.json b.json [--quiet]
const fs = require('fs')
const [a, b] = process.argv.slice(2).filter((x) => !x.startsWith('--')).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')))
const quiet = process.argv.includes('--quiet')
const FIELDS = ['transient', 'displayed', 'scroll', 'headers', 'layout', 'groups', 'centerViewport', 'headerGaps', 'rowGapCount', 'rowGaps', 'visibleRows', 'firstRow', 'active', 'focus', 'filterList', 'errors']
let diffSteps = 0
const problems = []
const n = Math.max(a.length, b.length)
for (let i = 0; i < n; i++) {
  const x = a[i]
  const y = b[i]
  if (!x || !y || x.name !== y.name) {
    console.log(`#${i} 手の並びが違う: ${x?.name} / ${y?.name}`)
    diffSteps++
    continue
  }
  const diffs = []
  for (const f of FIELDS) {
    const sx = JSON.stringify(x[f] ?? null)
    const sy = JSON.stringify(y[f] ?? null)
    if (sx !== sy) diffs.push(f)
  }
  for (const s of [x, y]) {
    if ((s.headerGaps?.length ?? 0) || s.rowGapCount || s.filterList?.gaps?.length) problems.push(`#${i} ${s === x ? 'A' : 'B'} ${s.name}: 隙間 header=${JSON.stringify(s.headerGaps)} rows=${s.rowGapCount} ${JSON.stringify(s.rowGaps?.[0] ?? null)} list=${JSON.stringify(s.filterList?.gaps ?? null)}`)
    if (s.errors?.length) problems.push(`#${i} ${s === x ? 'A' : 'B'} ${s.name}: エラー ${s.errors.join(' / ').slice(0, 400)}`)
    if (s.settle?.timedOut) problems.push(`#${i} ${s === x ? 'A' : 'B'} ${s.name}: 落ち着かない(${s.settle.frames} フレーム)`)
  }
  if (diffs.length) {
    diffSteps++
    console.log(`#${i} ${x.name}: 差 ${diffs.join(', ')}`)
    if (!quiet)
      for (const f of diffs) {
        const sx = JSON.stringify(x[f] ?? null)
        const sy = JSON.stringify(y[f] ?? null)
        if (f === 'headers' || f === 'layout') {
          for (const pane of ['left', 'center', 'right']) {
            const px = x[f]?.[pane] ?? []
            const py = y[f]?.[pane] ?? []
            if (JSON.stringify(px) !== JSON.stringify(py)) {
              const onlyA = px.filter((k) => !py.includes(k))
              const onlyB = py.filter((k) => !px.includes(k))
              console.log(`    ${f}.${pane}: A だけ ${JSON.stringify(onlyA)} / B だけ ${JSON.stringify(onlyB)}${!onlyA.length && !onlyB.length ? ' (並びだけ違う)' : ''}`)
              if (!onlyA.length && !onlyB.length) console.log(`      A=${JSON.stringify(px)}\n      B=${JSON.stringify(py)}`)
            }
          }
        } else if (f === 'filterList') {
          const fx = x[f]
          const fy = y[f]
          for (const k of Object.keys({ ...fx, ...fy })) {
            if (JSON.stringify(fx?.[k]) !== JSON.stringify(fy?.[k])) {
              if (k === 'labels') {
                const onlyA = (fx.labels ?? []).filter((l) => !(fy.labels ?? []).includes(l))
                const onlyB = (fy.labels ?? []).filter((l) => !(fx.labels ?? []).includes(l))
                console.log(`    filterList.labels: A=${fx.labels?.length} B=${fy.labels?.length} A だけ ${JSON.stringify(onlyA)} B だけ ${JSON.stringify(onlyB)}`)
              } else console.log(`    filterList.${k}: A=${JSON.stringify(fx?.[k])} B=${JSON.stringify(fy?.[k])}`)
            }
          }
        } else console.log(`    ${f}: A=${sx.slice(0, 600)}\n    ${' '.repeat(f.length)}  B=${sy.slice(0, 600)}`)
      }
  }
}
console.log(`\n手 ${n} 個のうち差のある手 ${diffSteps} 個`)
if (problems.length) {
  console.log('\n隙間・エラー・落ち着かない手:')
  for (const p of problems) console.log('  ' + p)
}