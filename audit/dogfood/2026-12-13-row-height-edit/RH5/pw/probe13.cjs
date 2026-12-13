// 見えている所より上の行の高さが変わったとき(外から所見を長くする / 高さの関数を替える)、見えている行が 1 フレームでも動くか
const { open } = require('./lib.cjs')
const url = process.argv[2]
const kind = process.argv[3] ?? 'external'
;(async () => {
  const { browser, page, consoleMsgs } = await open(url)
  await page.evaluate(() => window.__rh5.grid().scrollToRow(300, { align: 'start' }))
  await page.waitForTimeout(600)
  const res = await page.evaluate(async (kind) => {
    const sc = document.querySelector('.ssg-scroll-container')
    const scTop = sc.getBoundingClientRect().top
    // 見えている所の真ん中あたりの行を基準に
    const pick = () => { const rows = [...document.querySelectorAll('.ssg-body-row[data-pane="center"]')]; const mid = scTop + 300; return rows.find((r) => { const b = r.getBoundingClientRect(); return b.top <= mid && b.bottom > mid }) }
    const ref = pick(); const key = ref.getAttribute('data-row-key')
    const topOf = () => { const e = document.querySelector(`.ssg-body-row[data-pane="center"][data-row-key="${key}"]`); return e ? Math.round(e.getBoundingClientRect().top * 10) / 10 : null }
    const frames = [['before', topOf(), sc.scrollTop]]
    const t0 = performance.now()
    if (kind === 'external') {
      // 見えている所より上の 5 行の所見を長くする
      for (const id of [250, 260, 270, 280, 290]) window.__rh5.externalUpdate(id, { note: 'とても長い所見。'.repeat(12) })
    } else {
      window.__rh5.setCompact(true)
    }
    frames.push(['sync', topOf(), sc.scrollTop])
    await new Promise((resolve) => { const loop = () => { frames.push([Math.round(performance.now() - t0), topOf(), sc.scrollTop]); if (performance.now() - t0 < 300) requestAnimationFrame(loop); else resolve() }; requestAnimationFrame(loop) })
    return { key, frames }
  }, kind)
  let last = null
  for (const f of res.frames) { const k = JSON.stringify(f.slice(1)); if (k !== last) console.log(JSON.stringify(f)); last = k }
  console.log('key', res.key, consoleMsgs.filter((m) => m.includes('EFFECT')).map((m) => m.slice(0, 90)))
  await browser.close()
})()
