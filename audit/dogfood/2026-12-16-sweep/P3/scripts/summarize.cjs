const fs = require('fs')
const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n').filter((l) => l.startsWith('{'))
const rows = lines.map((l) => JSON.parse(l))
const keys = [
  ['load', 'gridAfterData'], ['heapAfterLoadMB'], ['editCommit', 'wall'], ['editCommit', 'script'], ['undoEdit', 'wall'], ['paste1000', 'wall'], ['paste1000', 'script'], ['undoPaste', 'wall'],
  ['ctrlEnd', 'wall'], ['ctrlEnd', 'script'], ['ctrlHome', 'wall'], ['vJump', 'wall'], ['vJump', 'script'], ['hJump', 'wall'], ['hJump', 'script'],
  ['smoothV', 'scriptPerEvent'], ['smoothV', 'taskPerEvent'], ['smoothV', 'over33'], ['smoothH', 'scriptPerEvent'], ['smoothH', 'over33'],
  ['sortDesc', 'wall'], ['sortDesc', 'script'], ['sortAscText', 'wall'], ['columnFilter', 'wall'], ['columnFilter', 'script'], ['globalFilter', 'wall'], ['globalFilter', 'maxLongTask'], ['heapEndMB'],
]
const labels = rows.map((r) => r.label)
console.log(['metric', ...labels].join('\t'))
for (const k of keys) {
  console.log([k.join('.'), ...rows.map((r) => { let v = r; for (const p of k) v = v?.[p]; return v ?? '-' })].join('\t'))
}
