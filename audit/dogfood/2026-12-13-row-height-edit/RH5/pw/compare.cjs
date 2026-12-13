// 同じ操作を Solid 版と React 版で行い、帯・エディタ・エラーの枠・行の高さを比べる
const { open, cellBox, installHelpers, editingCol } = require('./lib.cjs')
const theme = process.argv[2] ?? 'light'
const width = +(process.argv[3] ?? 1400)
const geo = (page) => page.evaluate(() => {
  const R = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] }
  const s = document.querySelector('[data-ssg-row-edit-strip]')
  const ed = document.querySelector('.ssg-cell-editor')
  const editingRows = [...document.querySelectorAll('.ssg-body-row--row-editing')].map((e) => `${e.getAttribute('data-row-key')}@${e.getAttribute('data-pane')}:${R(e)}`)
  const errs = [...document.querySelectorAll('.ssg-body-cell--row-edit-error')].map((c) => { const cs = getComputedStyle(c); const a = getComputedStyle(c, '::after'); return `${c.getAttribute('data-ssg-col-key')} ${R(c)} bs=${cs.boxShadow} ol=${cs.outlineColor}/${cs.outlineWidth} after=${a.content}/${a.borderColor}/${a.boxShadow}` })
  const tips = [...document.querySelectorAll('[role="tooltip"], .ssg-tooltip, .ssg-cell-editor-error, [class*="invalid"]')].filter((e) => e.textContent.trim()).map((e) => `${e.className}:${e.textContent.trim()}:${R(e)}`)
  const rows = [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')].map((e) => ({ k: +e.getAttribute('data-row-key'), r: R(e) })).sort((a, b) => a.r[1] - b.r[1]).slice(0, 12).map((x) => `${x.k}:${x.r[1]}+${x.r[3]}`)
  const sc = document.querySelector('.ssg-scroll-container')
  return {
    strip: s ? { r: R(s), text: s.textContent, vis: getComputedStyle(s).visibility, bg: getComputedStyle(s).backgroundColor, color: getComputedStyle(s).color, btns: [...s.querySelectorAll('button')].map((b) => `${b.textContent}:${R(b)}`) } : null,
    editor: ed ? { r: R(ed), border: getComputedStyle(ed).borderColor + '/' + getComputedStyle(ed).boxShadow, tag: ed.querySelector('input,textarea,select')?.tagName } : null,
    editingCol: null, editingRows, errs, tips, rows, scrollTop: Math.round(sc.scrollTop), active: document.activeElement?.className?.toString().slice(0, 50),
  }
})
async function scenario(url) {
  const { browser, page, consoleMsgs } = await open(url, { viewport: { width, height: 900 } })
  await installHelpers(page)
  const out = {}
  const shot = async (name) => page.screenshot({ path: `/tmp/dogfood-rh/RH5/shots/cmp-${name}-${url.includes('5805') ? 'solid' : 'react'}-${theme}-${width}.png`, clip: { x: 0, y: 60, width, height: 800 } })
  const snap = async (name) => { const g = await geo(page); g.editingCol = await editingCol(page); out[name] = g; await shot(name) }
  // S1: 行 3 の設備名をダブルクリック
  let b = await cellBox(page, 3, 'name')
  await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(200)
  await snap('S1-start')
  // S2: 所見へ行き空にして Enter → エラー
  b = await cellBox(page, 3, 'note'); await page.mouse.click(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.press('Delete'); await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  await snap('S2-error')
  // S3: 行全体のエラー(日付を未来に)→ 所見に長い文を入れて日付を直さずに Enter
  b = await cellBox(page, 3, 'note'); await page.mouse.click(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.type('abcdefghij abcdefghij abcdefghij abcdefghij abcdefghij abcdefghij abcdefghij')
  b = await cellBox(page, 3, 'date'); await page.mouse.click(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.type('01052027'); await page.keyboard.press('Enter'); await page.waitForTimeout(300)
  await snap('S3-rowerror')
  // S4: 日付を戻して保存 → 高さが変わる
  b = await cellBox(page, 3, 'date'); await page.mouse.click(b.x, b.y); await page.waitForTimeout(150)
  await page.keyboard.press('Control+A'); await page.keyboard.type('12012026'); await page.keyboard.press('Enter'); await page.waitForTimeout(400)
  await snap('S4-saved')
  // S5: 表の下の方の行(見えている最後の行)の編集 → 帯の位置
  const lastKey = await page.evaluate(() => { const sc = document.querySelector('.ssg-scroll-container').getBoundingClientRect(); const rs = [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')].filter((e) => e.getBoundingClientRect().bottom <= sc.bottom - 2); rs.sort((a, b) => b.getBoundingClientRect().top - a.getBoundingClientRect().top); return +rs[0].getAttribute('data-row-key') })
  b = await cellBox(page, lastKey, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(300)
  await snap('S5-bottom')
  await page.keyboard.press('Escape'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  // S6: 表の最後の行
  await page.keyboard.press('Control+End'); await page.waitForTimeout(500)
  await page.keyboard.press('F2'); await page.waitForTimeout(300)
  await snap('S6-last')
  await page.keyboard.press('Escape'); await page.waitForTimeout(100); await page.keyboard.press('Escape'); await page.waitForTimeout(200)
  // S7: 編集中に並べ替え
  await page.keyboard.press('Control+Home'); await page.waitForTimeout(400)
  b = await cellBox(page, 9, 'inspector'); await page.mouse.dblclick(b.x, b.y); await page.waitForTimeout(200)
  await page.evaluate(() => window.__rh5.grid().applyState({ sort: [{ columnKey: 'value', direction: 'desc' }] })); await page.waitForTimeout(600)
  await snap('S7-sorted')
  out.console = consoleMsgs.filter((m) => !m.includes('[vite]') && !m.includes('DevTools')).map((m) => m.split('\n')[0])
  await browser.close()
  return out
}
;(async () => {
  const q = `?rows=signal&fail=0&theme=${theme}`
  const a = await scenario(`http://localhost:5805/${q}`)
  const b = await scenario(`http://localhost:5815/${q}`)
  for (const k of Object.keys(a)) {
    const sa = JSON.stringify(a[k]), sb = JSON.stringify(b[k])
    if (sa === sb) { console.log(`SAME ${k}`); continue }
    console.log(`DIFF ${k}`)
    if (k === 'console') { console.log('  solid:', a[k]); console.log('  react:', b[k]); continue }
    for (const f of Object.keys(a[k])) { const x = JSON.stringify(a[k][f]), y = JSON.stringify(b[k][f]); if (x !== y) console.log(`  ${f}\n    solid: ${x}\n    react: ${y}`) }
  }
})()
