const { chromium } = require('playwright')
;(async () => { const b = await chromium.launch(); for (const v of process.argv[2].split(',')) for (const src of ['signal', 'store']) { const p = await b.newPage({ deviceScaleFactor: 1 }); const e = []; p.on('pageerror', (x) => e.push(x.message)); await p.goto(`http://localhost:5633/dist-m2-${v}/?src=${src}`); await p.waitForSelector('.ssg-body-row'); await p.waitForTimeout(300)
 const st = (l) => p.evaluate((l) => { flush(); const c = grid.getChanges(); return `  ${l}: 行 ${rows().length} r1=${JSON.stringify(rows().find((r) => r.id === 'r1')?.name ?? null)} r2=${JSON.stringify(rows().find((r) => r.id === 'r2')?.name)} 未保存 ${JSON.stringify(c.rows.map((x) => x.rowKey))} 削除 ${c.removedCount ?? 0} canUndo ${grid.canUndo()} canRedo ${grid.canRedo()}` }, l)
 const cell = (k) => p.locator(`[data-row-key=${k}] [data-ssg-col-key=name]`)
 console.log(v, src); for (const [k, s] of [['r2', 'B2'], ['r1', 'A1']]) { await cell(k).dblclick(); await p.keyboard.press('Control+a'); await p.keyboard.type(s); await p.keyboard.press('Enter'); await p.waitForTimeout(80) } console.log(await st('r2 と r1 を直す'))
 await cell('r1').click({ button: 'right' }); await p.getByRole('menuitem', { name: /行を削除/ }).click(); await p.waitForTimeout(100); console.log(await st('r1 を消す'))
 for (let i = 1; i < 4; i++) { await p.keyboard.press('Control+z'); await p.waitForTimeout(100); console.log(await st('Ctrl+Z ' + i)) }
 for (let i = 1; i < 4; i++) { await p.keyboard.press('Control+y'); await p.waitForTimeout(100); console.log(await st('Ctrl+Y ' + i)) }
 if (e.length) console.log(e); await p.close() } await b.close() })()
