import { open, done, w } from './lib.mjs'
const p = await open('basic'); await w(p, 1500)
console.log(await p.evaluate(() => { const r = document.querySelector('.ssg-body-row'); return r?.outerHTML.slice(0, 1800) }), p.errs)
await p.screenshot({ path: '/tmp/audit28/v4-react/0.png' }); await done()