import { open, w, done, cell } from './lib.mjs'
for (const q of process.argv.slice(2)) {
  const p = await open(`act&strict=0&${q}`); p.setDefaultTimeout(15000); await w(p, 1500)
  const k = await p.evaluate(() => window.__r.a[0].id); await cell(p, k, 'name').click()
  const t = Date.now(); for (let i = 0; i < 4; i++) { await p.keyboard.type('山田' + i, { delay: 80 }); await p.keyboard.press('Enter'); await w(p, 120) } const el = Date.now() - t
  await w(p, 3500); console.log(q, '4 つ打つのに', el, 'ms', await p.evaluate(() => window.__r.a.slice(0, 5).map((r) => r.name).join()), p.errs.slice(0, 1)); await p.context().close()
}
await done()