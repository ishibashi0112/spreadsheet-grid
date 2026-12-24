// 1 列 × 1 操作ごとに新しい表で、最後の行の値・通知・画面の文字を出す
const { open, sleep } = require('./fuzz.cjs'); const [port, qs = '', only] = process.argv.slice(2)
const COLS = (process.env.COLS || 'abcdefghijklmnopqrst').split(''); const V = (v) => JSON.stringify(v, (k, x) => (x === undefined ? '__u' : x))
;(async () => {
  const p = await open(`http://127.0.0.1:${port}/obj/?${qs}`, 'x'); const P = p.page, k = P.keyboard
  const cols = await P.evaluate(() => __g.getState().columns.map((c) => c.key)); const ci = (c) => cols.indexOf(c)
  const cell = (r, c) => P.locator(`[data-row-key="${r + 1}"] [data-ssg-col-key="${c}"]`).first()
  const sel = async (r, c, r2, c2) => { await P.evaluate(([a, b, d, e]) => { __g.selectRange({ start: { row: a, col: b }, end: { row: d ?? a, col: e ?? b } }); __g.scrollToCell(a, b); __g.focus() }, [r, ci(c), r2, c2 && ci(c2)]); await sleep(80) }
  const put = (s) => P.evaluate((s) => navigator.clipboard.writeText(s), s)
  const TXT = { u: '2026-05-06', v: '2026-05-06', w: '黄', x: '5', a: '佐藤', b: '2', c: '2', d: '佐藤', e: '佐藤', f: '55', g: 'true', h: '55', i: '佐藤', j: '黄,緑', k: 'x', l: 'x', m: '2026-05-06', n: '10:30', o: '55', p: '55', q: '佐藤', r: '佐藤', s: '佐藤', t: '新' }
  const OPS = {
    type: async (c) => { await sel(2, c); await k.type(TXT[c], { delay: 15 }); await sleep(80); await k.press('Enter') },
    f2: async (c) => { await sel(2, c); await k.press('F2'); await sleep(100); await k.press('Control+a'); await k.type(TXT[c], { delay: 15 }); await k.press('Enter') },
    f2noop: async (c) => { await sel(2, c); await k.press('F2'); await sleep(100); await k.press('Enter') },
    dblpick: async (c) => { await sel(2, c); await k.press('Enter'); await sleep(150); await k.press('ArrowDown'); await sleep(60); await k.press('Enter') },
    space: async (c) => { await sel(2, c); await k.press('Space') },
    blur: async (c) => { await sel(2, c); await k.type(TXT[c], { delay: 15 }); await cell(6, 'text').click() },
    paste: async (c) => { await put(TXT[c]); await sel(2, c); await k.press('Control+v') },
    paste3: async (c) => { await put([TXT[c], TXT[c], TXT[c]].join('\n')); await sel(2, c); await k.press('Control+v') },
    copypaste: async (c) => { await sel(0, c); await k.press('Control+c'); await sleep(120); await sel(2, c); await k.press('Control+v') },
    cutpaste: async (c) => { await sel(0, c); await k.press('Control+x'); await sleep(120); await sel(2, c); await k.press('Control+v') },
    del: async (c) => { await sel(2, c); await k.press('Delete') },
    deltype: async (c) => { await sel(2, c); await k.press('Delete'); await sleep(120); await sel(2, c); await k.type(TXT[c], { delay: 15 }); await k.press('Enter') },
    ctrld: async (c) => { await sel(0, c, 3); await k.press('Control+d') },
    ctrlr: async (c) => { await sel(0, cols[ci(c) - 1], 1, c); await k.press('Control+r') },
    multi: async (c) => { await sel(1, c, 3); await k.type(TXT[c], { delay: 15 }); await sleep(60); await k.press('Control+Enter') },
    today: async (c) => { await sel(2, c); await k.press('Control+;') },
    fill: async (c) => { await sel(0, c, 1); const h = await P.locator('[class*=fill-handle]').first().boundingBox(); const b = await cell(4, c).boundingBox(); if (!h || !b) return 'no'; await P.mouse.move(h.x + 3, h.y + 3); await P.mouse.down(); await P.mouse.move(b.x + 20, b.y + 10, { steps: 5 }); await P.mouse.up() },
    undo: async (c) => { await sel(2, c); await k.press('Delete'); await sleep(100); await sel(2, c); await k.press('Control+z') },
    api: async (c) => P.evaluate(async ([c, v]) => { const r = await __g.setCellValues([{ rowKey: 3, columnKey: c, value: v }]); return JSON.stringify(r, (k, x) => (k === 'row' || k === 'column' ? undefined : x)) }, [c, TXT[c]]),
  }
  const names = only ? only.split(',') : Object.keys(OPS)
  for (const c of COLS) for (const o of names) {
    if (o === 'space' && c !== 'g') continue
    p.con.length = 0; await P.goto(`http://127.0.0.1:${port}/obj/?${qs}`); await P.waitForSelector('.ssg-body-row'); await sleep(250)
    const before = await P.evaluate((c) => __rows.map((r) => r[c]), c); const bs = before.map(V)
    let ret; try { ret = await OPS[o](c) } catch (e) { ret = 'OPERR ' + e.message.split('\n')[0] }
    await sleep(500)
    const g = await P.evaluate((c) => ({ v: __rows.map((r) => r[c]), log: __olog, n: document.querySelector('[class*=notice]')?.textContent, ed: !!document.querySelector('.ssg-root input[class*=editor], .ssg-cell-editor'), txt: [...document.querySelectorAll(`.ssg-body-row [data-ssg-col-key="${c}"]`)].map((e) => e.textContent) }), c)
    const ch = g.v.map((v, i) => (V(v) !== bs[i] ? `${i}:${V(v)}` : '')).filter(Boolean).join(' ')
    console.log(`${c} ${o} | ${ch || '(変化なし)'} | txt ${g.txt.slice(0, 5).join('/')} | log ${V(g.log).slice(0, 300)}${g.n ? ' | 案内 ' + g.n : ''}${g.ed ? ' | 編集中' : ''}${ret ? ' | ret ' + ret : ''}${p.con.length ? ' | con ' + p.con.map((x) => x.slice(0, 260)).join(' ;; ') : ''}`)
  }
  await p.browser.close()
})()
