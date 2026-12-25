import { open, w, done, cell } from './lib.mjs'
let p
for (const m of ['act&sv=600', 'await&sv=600']) { p = await open('act&strict=0&m=' + m); await w(p, 1000); await cell(p, 'r0', 'name').click(); for (let i = 0; i < 4; i++) { await p.keyboard.type('Z' + i); await p.keyboard.press('Enter'); await w(p, 250) } await w(p, 3500); console.log('V4-03', m, await p.evaluate(() => window.__r.a.slice(0, 4).map((r) => r.name).join())); await p.context().close() }
await done()