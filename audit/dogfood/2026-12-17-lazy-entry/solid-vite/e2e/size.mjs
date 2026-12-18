// 本番のビルドの初期の JS(エントリから静的な import をたどったファイル)の gzip を測る
import { readFileSync } from 'node:fs'
import { gzipSync } from 'node:zlib'
const dir = process.argv[2] ?? 'dist'
const manifest = JSON.parse(readFileSync(`${dir}/.vite/manifest.json`, 'utf8'))
const gz = (file) => gzipSync(readFileSync(`${dir}/${file}`), { level: 9 }).length / 1024
function initial(key, seen = new Set()) {
  const e = manifest[key]
  if (!e || seen.has(e.file)) return seen
  seen.add(e.file)
  for (const k of e.imports ?? []) initial(k, seen)
  return seen
}
const report = {}
for (const [key, e] of Object.entries(manifest)) {
  if (!e.isEntry) continue
  const files = [...initial(key)].filter((f) => f.endsWith('.js'))
  const total = files.reduce((s, f) => s + gz(f), 0)
  report[e.name ?? key] = { total: +total.toFixed(2), files: Object.fromEntries(files.map((f) => [f.replace('assets/', ''), +gz(f).toFixed(2)])) }
}
console.log(JSON.stringify(report, null, 1))