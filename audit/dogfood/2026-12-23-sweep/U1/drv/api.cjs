const { open, sleep } = require('./fuzz.cjs'); const [port] = process.argv.slice(2)
;(async () => { const p = await open(`http://127.0.0.1:${port}/obj/`, 'x'); const V = (v) => JSON.stringify(v, (k, x) => (k === 'row' || k === 'column' || k === 'message' ? undefined : x === undefined ? '__u' : x))
  for (const [c, vals] of Object.entries({ u: ["2026-05-06", null, 5], v: ["2026-05-06"], w: [["黄"], "黄"], x: [5, "5"], b: ["2"], s: ["佐藤", 5, { id: 2, name: "佐藤" }] })) for (const v of vals) {
    await p.page.reload(); await p.page.waitForSelector('.ssg-body-row'); await sleep(200)
    const r = await p.page.evaluate(async ([c, v]) => { const x = await __g.setCellValues([{ rowKey: 3, columnKey: c, value: v }]); await new Promise((r) => setTimeout(r, 150)); return [x, __rows[2][c]] }, [c, v]); console.log(c, V(v), '→', V(r[0]), '値', V(r[1])) }
  await p.browser.close() })()
