const { open } = require('./lib.cjs')
;(async () => { for (const prod of [false, true]) { const h = await open('view=async', { prod }); await h.wait(4000); console.log(prod, await h.ev(() => document.body.innerText.slice(0, 300))); console.log(h.cons); await h.close() } })()
