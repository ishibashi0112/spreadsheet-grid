const fs = require('fs')
const r = JSON.parse(fs.readFileSync(process.argv[2]))
for (const [view, steps] of Object.entries(r.results)) {
  console.log(`=== ${view}`)
  for (const s of steps) {
    if (!('rootText' in s)) { console.log(' *', s.name, JSON.stringify(s).slice(0, 300)); continue }
    const top = (s.rootText || '').split('\n').slice(0, 6).join(' | ')
    const csvRows = s.csv ? s.csv.split('\n').length - 1 : null
    const logs = s.logs.map((l) => l.type.split(':').pop()).join(',')
    console.log(` - ${s.name}: csvRows=${csvRows} logs=[${logs}] keys=${JSON.stringify(s.keys)} clip=${s.clip.length} active=${s.active} iframes=${s.iframes} print=${s.printCalls}`)
    console.log(`     top: ${top.slice(0, 200)}`)
    console.log(`     filters: ${JSON.stringify(s.state?.filters).slice(0, 300)} sort=${JSON.stringify(s.state?.sort)}`)
  }
}
console.log('console:', JSON.stringify(r.consoleMsgs).slice(0, 2000))
