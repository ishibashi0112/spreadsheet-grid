import { open, w, done, cell } from './lib.mjs'
// 本番ビルドで遷移/遅延: 速い操作
for (const s of ['act&m=tr&n=5000', 'act&m=tr&n=100000', 'defer', 'act&m=await&sv=300']) for (let k = 0; k < 2; k++) {
  const p = await open(`${s}&strict=0`); p.setDefaultTimeout(15000); await w(p, 1500)
  await cell(p, await p.evaluate(() => window.__r.a[0].id), 'name').click(); let t = Date.now()
  for (let i = 0; i < 6; i++) { await p.keyboard.type('Z' + i); await p.keyboard.press('Enter') } const a = Date.now() - t; await w(p, 2000)
  const v = await p.evaluate(() => window.__r.a.slice(0, 6).map((r) => r.name).join())
  // 貼り付けを続けて(列を変えて)
  await p.evaluate(() => window.__h.a.selectCell(0, 1)); await p.evaluate(() => navigator.clipboard.writeText('P'));  t = Date.now()
  for (let i = 0; i < 5; i++) { await p.keyboard.press('Control+v'); await w(p, 60); await p.keyboard.press('ArrowDown') } const b = Date.now() - t; await w(p, 2000)
  console.log(s, k, a + 'ms', v, '| 貼り付け', b + 'ms', await p.evaluate(() => window.__r.a.slice(0, 6).map((r) => r.name).join())); await p.context().close()
}
await done()