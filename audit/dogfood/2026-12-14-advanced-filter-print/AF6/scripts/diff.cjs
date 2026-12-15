// 2 つの記録を比べる: node scripts/diff.cjs out/pub-dev out/rc-dev
const fs = require('fs')
const path = require('path')
const [a, b] = process.argv.slice(2)
const A = JSON.parse(fs.readFileSync(path.join(a, 'results.json')))
const B = JSON.parse(fs.readFileSync(path.join(b, 'results.json')))
const strip = (s) => (s ?? '').replace(/印刷 \d{4}-\d\d-\d\d \d\d:\d\d/g, '')
let diffs = 0
for (const view of Object.keys(A.results)) {
  const sa = A.results[view]
  const sb = B.results[view] || []
  if (sa.length !== sb.length) { console.log(`[${view}] step count ${sa.length} vs ${sb.length}`); diffs++ }
  for (let i = 0; i < sa.length; i++) {
    const x = sa[i], y = sb[i]
    if (!y) continue
    for (const key of Object.keys(x)) {
      if (key === 'shot') continue
      const vx = JSON.stringify(x[key]), vy = JSON.stringify(y[key])
      if (vx !== vy) {
        diffs++
        console.log(`[${view}#${i} ${x.name}] ${key} differs`)
        console.log('   A:', vx.slice(0, 600))
        console.log('   B:', vy.slice(0, 600))
      }
    }
    // HTML
    if (x.shot) {
      const norm = (h) => h.replace(/ ssg-body-row--enter/g, '').replace(/ --ssg-row-enter-index: \d+;/g, '')
      const ha = norm(fs.readFileSync(path.join(a, x.shot.replace('.png', '.html')), 'utf8'))
      const hb = norm(fs.readFileSync(path.join(b, y.shot.replace('.png', '.html')), 'utf8'))
      if (ha !== hb) {
        diffs++
        // 最初の違いの場所
        let k = 0
        while (k < ha.length && ha[k] === hb[k]) k++
        console.log(`[${view}#${i} ${x.name}] html differs at ${k} (len ${ha.length} vs ${hb.length})`)
        console.log('   A:', ha.slice(Math.max(0, k - 200), k + 300))
        console.log('   B:', hb.slice(Math.max(0, k - 200), k + 300))
      }
      const pa = fs.readFileSync(path.join(a, x.shot)), pb = fs.readFileSync(path.join(b, y.shot))
      if (!pa.equals(pb)) { console.log(`[${view}#${i} ${x.name}] screenshot bytes differ`); diffs++ }
    }
  }
}
console.log('console A:', JSON.stringify(A.consoleMsgs))
console.log('console B:', JSON.stringify(B.consoleMsgs))
console.log('total diffs', diffs)
