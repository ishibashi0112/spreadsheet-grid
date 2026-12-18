// 実ブラウザで同じ操作を流し、各手の後の表の状態を集める道具
'use strict'

// ページに入れる: 描き終わるのを待つ(位置が 3 フレーム変わらず、スクロール中のクラスが外れ、DOM の変化も 3 フレーム無い)
const INIT_SCRIPT = `
window.__settle = (timeoutMs = 20000) => new Promise((resolve) => {
  const start = performance.now()
  let last = null
  let same = 0
  let mutated = false
  let frames = 0
  const mo = new MutationObserver(() => { mutated = true })
  mo.observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true })
  const pos = () => {
    const sc = document.querySelector('.ssg-scroll-container')
    const fl = document.querySelector('.ssg-filter-list')
    const parts = []
    if (sc) parts.push(sc.scrollLeft, sc.scrollTop, sc.scrollWidth, sc.clientWidth)
    if (fl) parts.push('f', fl.scrollTop, fl.scrollHeight)
    return parts.join(',')
  }
  const tick = () => {
    frames++
    const sc = document.querySelector('.ssg-scroll-container')
    const scrolling = !!(sc && sc.classList.contains('ssg-scroll-container--scrolling'))
    const cur = pos()
    const anims = document.getAnimations().filter((a) => a.playState === 'running' && a.effect && Number.isFinite(a.effect.getComputedTiming().endTime))
    if (cur === last && !scrolling && !mutated && anims.length === 0) same++
    else same = 0
    mutated = false
    last = cur
    const ms = performance.now() - start
    if (same >= 3) { mo.disconnect(); resolve({ ok: true, ms: Math.round(ms), frames }) }
    else if (ms > timeoutMs) { mo.disconnect(); resolve({ ok: false, ms: Math.round(ms), frames, scrolling, cur }) }
    else requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})
`

// ページの中で呼ぶ: 今の表の状態
function snapshotInPage() {
  const r1 = (n) => Math.round(n * 10) / 10
  const out = {}
  const frame = document.querySelector('[data-testid=grid-frame]')
  out.frameDisplay = frame ? getComputedStyle(frame).display : null
  out.frameWidth = frame ? r1(frame.getBoundingClientRect().width) : null
  const root = document.querySelector('.ssg-root')
  out.mounted = !!root
  if (root && out.frameDisplay !== 'none') {
    const sc = root.querySelector('.ssg-scroll-container')
    out.scroll = { left: r1(sc.scrollLeft), top: r1(sc.scrollTop), sw: sc.scrollWidth, cw: sc.clientWidth, sh: sc.scrollHeight, ch: sc.clientHeight }
    const scr = sc.getBoundingClientRect()
    const paneRow = (pane) => {
      const rows = [...root.querySelectorAll(`.ssg-header-row[data-pane="${pane}"]`)]
      return rows.length ? rows[rows.length - 1] : null
    }
    const lrEl = paneRow('left')
    const crEl = paneRow('center')
    const rrEl = paneRow('right')
    const lr = lrEl && lrEl.getBoundingClientRect()
    const cr = crEl && crEl.getBoundingClientRect()
    const rr = rrEl && rrEl.getBoundingClientRect()
    const viewL = scr.left + sc.clientLeft
    const viewR = viewL + sc.clientWidth
    const visL = Math.max(viewL, lr && lr.width > 0 ? lr.right : -Infinity)
    const visR = Math.min(viewR, rr && rr.width > 0 ? rr.left : Infinity, cr ? cr.right : Infinity)
    out.panes = { left: lr ? [r1(lr.left), r1(lr.right)] : null, center: cr ? [r1(cr.left - viewL), r1(cr.width)] : null, right: rr ? [r1(rr.left - viewL), r1(rr.right - viewL)] : null, vis: [r1(visL - viewL), r1(visR - viewL)] }
    const paneOf = (el) => {
      const p = el.closest('[data-pane]')
      return p ? p.getAttribute('data-pane') : '?'
    }
    const gapsOf = (intervals, lo, hi) => {
      const iv = intervals.map(([a, b]) => [Math.max(a, lo), Math.min(b, hi)]).filter(([a, b]) => b - a > 0.01).sort((x, y) => x[0] - y[0])
      const gaps = []
      let cur = lo
      for (const [a, b] of iv) {
        if (a - cur > 0.75) gaps.push([r1(cur - viewL), r1(a - viewL)])
        cur = Math.max(cur, b)
      }
      if (hi - cur > 0.75) gaps.push([r1(cur - viewL), r1(hi - viewL)])
      return gaps
    }
    // 列見出し(ペインごと)
    const headers = { left: [], center: [], right: [] }
    for (const c of root.querySelectorAll('[role="columnheader"][data-ssg-col-key]')) {
      const pane = paneOf(c)
      if (!headers[pane]) continue
      const rc = c.getBoundingClientRect()
      const base = pane === 'center' ? cr.left : pane === 'left' ? lr.left : rr.left
      headers[pane].push({ key: c.getAttribute('data-ssg-col-key'), x: r1(rc.left - base), w: r1(rc.width), L: rc.left, R: rc.right })
    }
    out.headerDom = {}
    out.headerX = {}
    for (const pane of ['left', 'center', 'right']) {
      out.headerDom[pane] = headers[pane].map((h) => h.key).join(' ')
      out.headerX[pane] = [...headers[pane]].sort((a, b) => a.x - b.x).map((h) => `${h.key}@${h.x}+${h.w}`).join(' ')
    }
    out.visibleCenter = headers.center.filter((h) => h.R - visL > 0.5 && visR - h.L > 0.5).sort((a, b) => a.L - b.L).map((h) => h.key).join(' ')
    out.headerGaps = visR > visL ? gapsOf(headers.center.map((h) => [h.L, h.R]), visL, visR) : []
    // 列のグループの見出し
    const groups = []
    for (const g of root.querySelectorAll('.ssg-col-group-cell[data-ssg-col-group]')) {
      const pane = paneOf(g)
      const rc = g.getBoundingClientRect()
      const base = pane === 'center' ? cr.left : pane === 'left' ? lr.left : rr.left
      const label = g.firstElementChild
      const lrc = label ? label.getBoundingClientRect() : null
      groups.push(`${pane}:${g.getAttribute('data-ssg-col-group')}@${r1(rc.left - base)}+${r1(rc.width)}${lrc ? `~${r1(lrc.left - rc.left)}` : ''}`)
    }
    out.groups = groups.sort().join(' ')
    // 本体の行(中央のペイン)
    const headerBottom = cr ? cr.bottom : scr.top
    const bodyBottom = scr.top + sc.clientTop + sc.clientHeight
    const centerRows = [...root.querySelectorAll('.ssg-body-row[data-pane="center"]')]
    const headerKeySet = new Set(headers.center.map((h) => h.key))
    let rowsChecked = 0
    let rowsWithGaps = 0
    let rowsKeyMismatch = 0
    const gapSamples = []
    const mismatchSamples = []
    const rowIdx = []
    for (const row of centerRows) {
      const rc = row.getBoundingClientRect()
      rowIdx.push(Number(row.getAttribute('data-row-index')))
      if (rc.bottom <= headerBottom + 1 || rc.top >= bodyBottom - 1 || rc.height === 0) continue
      rowsChecked++
      const cells = [...row.querySelectorAll('.ssg-body-cell[data-ssg-col-key]')]
      const g = visR > visL ? gapsOf(cells.map((c) => { const b = c.getBoundingClientRect(); return [b.left, b.right] }), visL, visR) : []
      if (g.length) {
        rowsWithGaps++
        if (gapSamples.length < 3) gapSamples.push({ row: row.getAttribute('data-row-index'), gaps: g })
      }
      const keys = new Set(cells.map((c) => c.getAttribute('data-ssg-col-key')))
      let mismatch = keys.size !== headerKeySet.size
      if (!mismatch) for (const k of keys) if (!headerKeySet.has(k)) { mismatch = true; break }
      if (mismatch) {
        rowsKeyMismatch++
        if (mismatchSamples.length < 2) mismatchSamples.push({ row: row.getAttribute('data-row-index'), body: [...keys].sort().join(' '), header: [...headerKeySet].sort().join(' ') })
      }
    }
    rowIdx.sort((a, b) => a - b)
    out.rowRange = rowIdx.length ? [rowIdx[0], rowIdx[rowIdx.length - 1], rowIdx.length] : null
    out.body = { rowsChecked, rowsWithGaps, rowsKeyMismatch, gapSamples, mismatchSamples }
    // 画面の点を拾って、中央の見えている所がセルで埋まっているか(見出しの行と本体の 3 行)
    const probeYs = []
    if (cr) probeYs.push(['h', cr.top + cr.height / 2])
    const visRows = centerRows.map((row) => row.getBoundingClientRect()).filter((rc) => rc.top >= headerBottom && rc.bottom <= bodyBottom && rc.height > 0).sort((a, b) => a.top - b.top)
    if (visRows.length) {
      probeYs.push(['b0', visRows[0].top + visRows[0].height / 2])
      const mid = visRows[Math.floor(visRows.length / 2)]
      probeYs.push(['bm', mid.top + mid.height / 2])
      const last = visRows[visRows.length - 1]
      probeYs.push(['bl', last.top + last.height / 2])
    }
    const probeMiss = []
    if (visR - visL > 4) {
      for (const [tag, y] of probeYs) {
        for (let x = visL + 2; x < visR - 1; x += 16) {
          const el = document.elementFromPoint(x, y)
          const ok = el && (el.closest('.ssg-body-cell') || el.closest('[role="columnheader"]') || el.closest('.ssg-popover, .ssg-filter-popover, .ssg-menu-panel, .ssg-tooltip'))
          if (!ok) probeMiss.push(`${tag}@${r1(x - viewL)}:${el ? `${el.tagName}.${typeof el.className === 'string' ? el.className.split(' ')[0] : ''}` : 'null'}`)
        }
      }
    }
    out.probeMiss = probeMiss.slice(0, 12)
    out.probeMissCount = probeMiss.length
    // アクティブセルとフォーカス
    try {
      const g = window.__grid
      out.activeCell = g ? g.getActiveCell() : null
      const st = g ? g.getState() : null
      out.columnWidths = st && st.columnWidths ? Object.entries(st.columnWidths).map(([k, v]) => `${k}=${r1(v)}`).sort().join(' ') : null
    } catch (e) {
      out.handleError = String(e)
    }
    const ae = document.activeElement
    out.focus = ae ? `${ae.tagName}.${typeof ae.className === 'string' ? ae.className.split(' ')[0] : ''}${ae.getAttribute('data-ssg-col-key') ? '[' + ae.getAttribute('data-ssg-col-key') + ']' : ''}` : null
    const ac = root.querySelector('.ssg-body-cell[aria-selected="true"]')
    out.selectedCellKey = ac ? `${ac.closest('[data-row-index]') && ac.closest('[data-row-index]').getAttribute('data-row-index')}:${ac.getAttribute('data-ssg-col-key')}` : null
    const bar = root.querySelector('.ssg-bar--top')
    out.topBar = bar ? bar.textContent.replace(/\s+/g, ' ').trim().slice(0, 120) : null
  }
  // 列フィルターの値の一覧
  const list = document.querySelector('.ssg-filter-list')
  if (list) {
    const lrc = list.getBoundingClientRect()
    const virt = list.querySelector('.ssg-filter-virt')
    const opts = [...list.querySelectorAll('.ssg-filter-option')].map((o) => ({ label: o.textContent, rc: o.getBoundingClientRect(), checked: !!(o.querySelector('input') && o.querySelector('input').checked) }))
    const top = lrc.top + list.clientTop
    const bottom = Math.min(top + list.clientHeight, virt ? virt.getBoundingClientRect().bottom : Infinity)
    const iv = opts.map((o) => [Math.max(o.rc.top, top), Math.min(o.rc.bottom, bottom)]).filter(([a, b]) => b - a > 0.01).sort((a, b) => a[0] - b[0])
    const gaps = []
    let cur = top
    for (const [a, b] of iv) {
      if (a - cur > 0.75) gaps.push([r1(cur - top), r1(a - top)])
      cur = Math.max(cur, b)
    }
    if (bottom - cur > 0.75) gaps.push([r1(cur - top), r1(bottom - top)])
    const sorted = [...opts].sort((a, b) => a.rc.top - b.rc.top)
    out.filterList = {
      scrollTop: r1(list.scrollTop),
      scrollHeight: list.scrollHeight,
      clientHeight: list.clientHeight,
      virtHeight: virt ? virt.style.height : null,
      renderedDom: opts.map((o) => o.label).join('|'),
      renderedY: sorted.map((o) => `${o.label}@${r1(o.rc.top - lrc.top + list.scrollTop)}`).join('|'),
      visible: sorted.filter((o) => o.rc.bottom > top + 0.5 && o.rc.top < bottom - 0.5).map((o) => o.label).join('|'),
      checked: opts.filter((o) => o.checked).length,
      gaps,
    }
    const meta = document.querySelector('.ssg-filter-meta')
    out.filterMeta = meta ? meta.textContent : null
  }
  // ツールパネル
  const tp = document.querySelector('.ssg-toolpanel')
  if (tp) {
    const toggles = [...tp.querySelectorAll('.ssg-chooser-toggle')]
    out.toolPanel = { toggles: toggles.length, off: toggles.filter((t) => t.getAttribute('aria-pressed') === 'false').map((t) => t.textContent.trim()).join('|') }
  }
  return out
}

module.exports = { INIT_SCRIPT, snapshotInPage }