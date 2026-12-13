// 2 つの記録を比べる: node compare.cjs <a.json> <b.json>
const fs = require('fs')
const [a, b] = process.argv.slice(2).map((f) => JSON.parse(fs.readFileSync(f, 'utf8')))
const verbose = process.env.V === '1'
const pretty = (html) => html.replace(/></g, '>\n<').split('\n')
function lineDiff(x, y, max = 30) {
  // 簡単な差分(先頭と末尾の同じ所を除き、間を出す)
  const A = pretty(x), B = pretty(y)
  let s = 0
  while (s < A.length && s < B.length && A[s] === B[s]) s++
  let ea = A.length - 1, eb = B.length - 1
  while (ea >= s && eb >= s && A[ea] === B[eb]) { ea--; eb-- }
  const out = []
  for (let i = s; i <= ea && out.length < max; i++) out.push('- ' + A[i].slice(0, 300))
  for (let i = s; i <= eb && out.length < max * 2; i++) out.push('+ ' + B[i].slice(0, 300))
  return { at: s, aCount: ea - s + 1, bCount: eb - s + 1, lines: out }
}
const fsx = require('fs')
let diffs = 0
const n = Math.max(a.steps.length, b.steps.length)
for (let i = 0; i < n; i++) {
  const sa = a.steps[i], sb = b.steps[i]
  if (!sa || !sb) { console.log(`#${i} missing in ${sa ? 'b' : 'a'}`); diffs++; continue }
  const issues = []
  for (const key of ['scroll', 'rowRects', 'active', 'log', 'rows', 'clipboard', 'portals', 'bodyText']) {
    const ja = JSON.stringify(sa[key]), jb = JSON.stringify(sb[key])
    if (ja !== jb) issues.push({ key, a: ja.slice(0, verbose ? 4000 : 600), b: jb.slice(0, verbose ? 4000 : 600) })
  }
  if (sa.html !== sb.html) issues.push({ key: 'html', d: lineDiff(sa.html, sb.html) })
  if (sa.shot && sb.shot) {
    const same = fsx.readFileSync(sa.shot).equals(fsx.readFileSync(sb.shot))
    if (!same) issues.push({ key: 'shot', a: sa.shot, b: sb.shot })
  }
  if (issues.length) {
    diffs++
    console.log(`\n### #${i} ${sa.label}`)
    for (const is of issues) {
      if (is.key === 'html') {
        console.log(`  html differs at line ${is.d.at} (-${is.d.aCount} +${is.d.bCount})`)
        console.log(is.d.lines.map((l) => '    ' + l).join('\n'))
      } else console.log(`  ${is.key}:\n    A: ${is.a}\n    B: ${is.b}`)
    }
  }
}
const ca = JSON.stringify(a.console.map((c) => [c.step, c.type, c.text]))
const cb = JSON.stringify(b.console.map((c) => [c.step, c.type, c.text]))
if (ca !== cb) {
  console.log('\n### console differs')
  console.log('A:', a.console.map((c) => `#${c.step} ${c.type} ${c.text.slice(0, 200)}`).join('\n   '))
  console.log('B:', b.console.map((c) => `#${c.step} ${c.type} ${c.text.slice(0, 200)}`).join('\n   '))
} else console.log('\nconsole same:', a.console.length, 'entries')
console.log(`\nsteps ${n}, differing ${diffs}`)
