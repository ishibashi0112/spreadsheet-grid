const fs = require('fs')
const [pa, pb] = process.argv.slice(2)
const a = JSON.parse(fs.readFileSync(pa, 'utf8')), b = JSON.parse(fs.readFileSync(pb, 'utf8'))
let n = 0
for (const k of Object.keys(a)) {
  const x = JSON.stringify(a[k]), y = JSON.stringify(b[k])
  if (x === y) continue
  n++
  console.log('DIFF', k)
  if (a[k] && typeof a[k] === 'object') { for (const f of Object.keys(a[k])) if (JSON.stringify(a[k][f]) !== JSON.stringify(b[k][f])) console.log('  ', f, '\n    A:', String(a[k][f]).slice(0, 500), '\n    B:', String(b[k][f]).slice(0, 500)) }
  else console.log('  A:', String(a[k]).slice(0, 400), '\n  B:', String(b[k]).slice(0, 400))
}
console.log(pa, 'vs', pb, 'keys', Object.keys(a).length, 'diffs', n)