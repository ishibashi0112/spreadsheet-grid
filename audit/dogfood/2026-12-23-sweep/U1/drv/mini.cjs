const { chromium } = require('playwright'); const [port] = process.argv.slice(2)
;(async () => { const b = await chromium.launch(); const c = await b.newContext(); await c.grantPermissions(['clipboard-read','clipboard-write']); const p = await c.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); const base = `http://127.0.0.1:${port}/mini/`
 const cols = ['m1','m2','m3','m4','m5','m6','m8','m9','m10','m11']
 const ops = { set5: 5, 'set"5"': '5', setNull: null, setTrue: true, setFalse: false, setObj: 'OBJ', Delete: 0, paste5: 0, type5: 0, Space: 0 }
 for (const k of cols) { const out = []
  for (const o in ops) { await p.goto(base); await p.waitForSelector('.ssg-body-row')
   if (o.startsWith('set')) { const r = await p.evaluate(async ([k, v, o]) => { const x = await __g.current.setCellValues([{ rowKey: 3, columnKey: k, value: o === 'setObj' ? { id: 7, name: '七' } : v }]); return x.written ? 'ok' : x.skipped[0]?.reason }, [k, ops[o], o]); await p.waitForTimeout(80); out.push(`${o}:${r}=${await p.evaluate((k) => JSON.stringify(__rows[2][k]), k)}`) }
   else { await p.locator(`.ssg-body-row[data-row-key="3"] [data-ssg-col-key="${k}"]`).click({ position: { x: 90, y: 5 } })
    if (o === 'Delete') await p.keyboard.press('Delete'); if (o === 'Space') await p.keyboard.press('Space'); if (o === 'paste5') { await p.evaluate(() => navigator.clipboard.writeText('5')); await p.keyboard.press('Control+v') } if (o === 'type5') { await p.keyboard.type('5'); await p.keyboard.press('Enter') }
    await p.waitForTimeout(150); out.push(`${o}=${await p.evaluate((k) => JSON.stringify(__rows[2][k]) + ' ' + __log.join('|'), k)}`) } }
  console.log(k, '\n   ' + out.join('\n   ')) }
 console.log('errs', errs); await b.close() })()
