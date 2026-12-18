const [a, b] = process.argv.slice(2).map((f) => require(require('path').resolve(f)))
let n = 0
for (let i = 0; i < Math.max(a.length, b.length); i++) {
  const x = a[i], y = b[i]
  if (!x || !y) { console.log('#' + i, 'missing'); n++; continue }
  const pick = (s) => JSON.stringify({ name: s.name, lb: s.lb, active: s.active, texts: s.texts, errors: s.errors })
  if (pick(x) !== pick(y)) { n++; console.log('#' + i, x.name, '\n  A', pick(x), '\n  B', pick(y)) }
}
console.log(`手 ${a.length} 個のうち差のある手 ${n} 個`)