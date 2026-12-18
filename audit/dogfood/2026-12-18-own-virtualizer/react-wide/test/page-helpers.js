// ページの中で使う関数(addInitScript で入れる)。グリッドの状態を集め、描き終わるまで待つ。
;(() => {
  const r2 = (n) => Math.round(n * 100) / 100

  function paneBounds(root) {
    const sc = root.querySelector('.ssg-scroll-container')
    const inner = root.querySelector('.ssg-inner-row')
    const center = root.querySelector('.ssg-center-pane')
    const scRect = sc.getBoundingClientRect()
    let L = scRect.left
    let R = scRect.left + sc.clientWidth
    if (inner && center) {
      const kids = [...inner.children]
      const ci = kids.indexOf(center)
      if (ci > 0) L = Math.max(L, kids[ci - 1].getBoundingClientRect().right)
      if (ci >= 0 && ci < kids.length - 1) R = Math.min(R, kids[ci + 1].getBoundingClientRect().left)
      const cr = center.getBoundingClientRect()
      // 中央の中身が見える幅より狭いときは中身の端まで
      R = Math.min(R, cr.right)
      L = Math.max(L, cr.left)
    }
    return { L, R, scRect, sc }
  }

  // [L, R] のうち、渡した区間で覆われていない所(0.5px より広いもの)
  function findGaps(intervals, L, R) {
    const iv = intervals
      .map(([a, b]) => [Math.max(a, L), Math.min(b, R)])
      .filter(([a, b]) => b > a)
      .sort((x, y) => x[0] - y[0])
    const gaps = []
    let cur = L
    for (const [a, b] of iv) {
      if (a > cur + 0.5) gaps.push([r2(cur - L), r2(a - L)])
      cur = Math.max(cur, b)
    }
    if (R > cur + 0.5) gaps.push([r2(cur - L), r2(R - L)])
    return gaps
  }

  function collect(rootSel) {
    const root = document.querySelector(rootSel)
    if (!root) return { missingRoot: true }
    const sc = root.querySelector('.ssg-scroll-container')
    const out = {}
    out.displayed = !!(sc && sc.offsetParent !== null && sc.clientWidth > 0)
    out.scroll = sc
      ? { left: r2(sc.scrollLeft), top: r2(sc.scrollTop), sw: sc.scrollWidth, cw: sc.clientWidth, ch: sc.clientHeight }
      : null
    const headers = {}
    const layout = {}
    for (const pane of ['left', 'center', 'right']) {
      const hr = root.querySelector(`.ssg-header-row[data-pane=${pane}]`)
      if (!hr) {
        headers[pane] = null
        continue
      }
      const cells = [...hr.querySelectorAll('[role=columnheader][data-ssg-col-key]')]
      headers[pane] = cells.map((c) => c.getAttribute('data-ssg-col-key'))
      layout[pane] = cells.map((c) => `${c.getAttribute('data-ssg-col-key')}:${c.style.left}:${c.style.width}`)
    }
    out.headers = headers
    out.layout = layout
    const gb = root.querySelector('.ssg-col-group-block[data-pane=center]')
    out.groups = gb
      ? [...gb.querySelectorAll('[data-ssg-col-group]')].map(
          (e) => `${e.getAttribute('data-ssg-col-group')}@${e.style.left}/${e.style.width}`,
        )
      : null
    if (!out.displayed) return out

    const { L, R, scRect } = paneBounds(root)
    out.centerViewport = { L: r2(L - scRect.left), width: r2(R - L) }
    // 見出しの隙間
    const hc = root.querySelector('.ssg-header-row[data-pane=center]')
    if (hc) {
      const iv = [...hc.querySelectorAll('[role=columnheader][data-ssg-col-key]')].map((c) => {
        const b = c.getBoundingClientRect()
        return [b.left, b.right]
      })
      out.headerGaps = findGaps(iv, L, R)
    }
    // 本体の行ごとの隙間(見えている行)
    const headerBottom = hc ? hc.getBoundingClientRect().bottom : scRect.top
    const bottom = scRect.top + sc.clientHeight
    const rows = [...root.querySelectorAll('.ssg-body-row[data-pane=center]')]
    let visibleRows = 0
    const rowGaps = []
    let firstRowKeys = null
    let firstRowIdx = null
    for (const row of rows) {
      const rb = row.getBoundingClientRect()
      if (rb.bottom <= headerBottom + 1 || rb.top >= bottom - 1 || rb.height === 0) continue
      visibleRows++
      const cells = [...row.querySelectorAll(':scope > [data-ssg-col-key]')]
      const all = [...row.children]
      const iv = all.map((c) => {
        const b = c.getBoundingClientRect()
        return [b.left, b.right]
      })
      // 行の全幅の帯(グループ行・ラベル行)は子が 1 つでも全幅を覆う
      const gaps = findGaps(iv, L, R)
      if (gaps.length) rowGaps.push({ aria: row.getAttribute('aria-rowindex'), gaps })
      if (firstRowKeys === null && cells.length) {
        firstRowKeys = all.map((c) => c.getAttribute('data-ssg-col-key') || c.className.split(' ')[0])
        firstRowIdx = row.getAttribute('aria-rowindex')
      }
    }
    out.visibleRows = visibleRows
    out.rowGaps = rowGaps.slice(0, 5)
    out.rowGapCount = rowGaps.length
    out.firstRow = { aria: firstRowIdx, keys: firstRowKeys }
    const handle = rootSel.includes('dialog') ? window.__small : window.__grid
    try {
      out.active = handle ? JSON.stringify(handle.getActiveCell()) : null
    } catch (e) {
      out.active = 'ERR ' + e.message
    }
    const ae = document.activeElement
    out.focus = ae
      ? `${ae.tagName}${ae.getAttribute('role') ? '[' + ae.getAttribute('role') + ']' : ''}${ae.className && typeof ae.className === 'string' ? '.' + ae.className.split(' ')[0] : ''}${ae.getAttribute('data-ssg-col-key') ? '#' + ae.getAttribute('data-ssg-col-key') : ''}`
      : null
    return out
  }

  function collectFilterList() {
    const pop = document.querySelector('.ssg-filter-popover')
    if (!pop) return { open: false }
    const list = pop.querySelector('.ssg-filter-list')
    if (!list) return { open: true, list: false, meta: pop.querySelector('.ssg-filter-meta')?.textContent }
    const lr = list.getBoundingClientRect()
    const opts = [...list.querySelectorAll('.ssg-filter-option')]
    const iv = opts.map((o) => {
      const b = o.getBoundingClientRect()
      return [b.top, b.bottom]
    })
    // 縦の隙間を見る
    const top = lr.top + list.clientTop
    const bottomEdge = Math.min(lr.top + list.clientTop + list.clientHeight, top + (list.scrollHeight - list.scrollTop))
    const gaps = findGaps(iv, top, bottomEdge)
    return {
      open: true,
      scrollTop: r2(list.scrollTop),
      scrollHeight: list.scrollHeight,
      clientHeight: list.clientHeight,
      virtHeight: pop.querySelector('.ssg-filter-virt')?.style.height,
      labels: opts.map((o) => `${o.querySelector('.ssg-filter-option-label')?.textContent}@${o.style.transform}`),
      checked: opts.filter((o) => o.querySelector('input')?.checked).length,
      gaps,
      meta: pop.querySelector('.ssg-filter-meta')?.textContent,
      search: pop.querySelector('.ssg-filter-input')?.value,
    }
  }

  // 選択エディタの候補の一覧
  function collectListbox() {
    const lb = [...document.querySelectorAll('[role=listbox]')].find((e) => e.getClientRects().length > 0)
    const input = document.activeElement
    if (!lb) return { open: false, input: input?.value ?? null, expanded: input?.getAttribute('aria-expanded') ?? null }
    const lr = lb.getBoundingClientRect()
    const top = lr.top + lb.clientTop
    const bottom = top + lb.clientHeight
    const opts = [...lb.querySelectorAll('[role=option]')]
    const iv = []
    const vis = []
    for (const o of opts) {
      const b = o.getBoundingClientRect()
      if (b.bottom <= top + 0.5 || b.top >= bottom - 0.5 || b.height === 0) continue
      iv.push([b.top, b.bottom])
      vis.push((o.getAttribute('aria-posinset') ?? '') + ':' + o.textContent.trim().slice(0, 16))
    }
    iv.sort((a, b) => a[0] - b[0])
    const gaps = []
    let cur = top
    for (const [a, b] of iv) {
      if (a > cur + 1) gaps.push([Math.round(cur - top), Math.round(a - top)])
      cur = Math.max(cur, b)
    }
    if (cur < bottom - 1 && lb.scrollHeight > lb.clientHeight + 1) gaps.push([Math.round(cur - top), Math.round(bottom - top)])
    const ad = input?.getAttribute('aria-activedescendant')
    const act = ad ? document.getElementById(ad) : null
    return {
      open: true,
      scrollTop: Math.round(lb.scrollTop),
      scrollHeight: lb.scrollHeight,
      clientHeight: lb.clientHeight,
      rendered: opts.length,
      first: vis[0],
      last: vis[vis.length - 1],
      visibleCount: vis.length,
      gaps,
      active: act ? (act.getAttribute('aria-posinset') ?? '') + ':' + act.textContent.trim().slice(0, 16) : null,
      activeVisible: act ? (() => { const b = act.getBoundingClientRect(); return b.top >= top - 1 && b.bottom <= bottom + 1 })() : null,
      setsize: opts[0]?.getAttribute('aria-setsize') ?? null,
      input: input?.value ?? null,
    }
  }

  function runningAnimations(root) {
    let n = 0
    for (const a of document.getAnimations()) {
      const t = a.effect && a.effect.getComputedTiming ? a.effect.getComputedTiming() : null
      if (!t || t.iterations === Infinity) continue
      if (a.playState === 'running') n++
    }
    return n
  }

  function signature(rootSel, extra) {
    const root = document.querySelector(rootSel)
    if (!root) return 'none'
    const sc = root.querySelector('.ssg-scroll-container')
    const hc = root.querySelector('.ssg-header-row[data-pane=center]')
    const keys = hc ? [...hc.querySelectorAll('[data-ssg-col-key]')].map((c) => c.getAttribute('data-ssg-col-key') + c.style.left + c.style.width).join(',') : ''
    const cells = root.querySelectorAll('.ssg-body-row[data-pane=center] > *').length
    let s = `${sc?.scrollLeft}|${sc?.scrollTop}|${sc?.clientWidth}|${keys}|${cells}|${runningAnimations(root)}`
    if (extra === 'listbox') {
      const lb = [...document.querySelectorAll('[role=listbox]')].find((e) => e.getClientRects().length > 0)
      s += '|' + (lb ? lb.scrollTop + ':' + lb.querySelectorAll('[role=option]').length + ':' + (lb.querySelector('[role=option]')?.textContent ?? '') + ':' + (document.activeElement?.getAttribute('aria-activedescendant') ?? '') : 'nolb')
    }
    if (extra === 'filter') {
      const list = document.querySelector('.ssg-filter-list')
      s += '|' + (list ? list.scrollTop + ':' + list.querySelectorAll('.ssg-filter-option').length + ':' + (list.querySelector('.ssg-filter-option-label')?.textContent ?? '') : 'nolist')
    }
    return s
  }

  const raf = () => new Promise((r) => requestAnimationFrame(() => r()))

  // 位置と描いた列が 3 フレーム変わらなくなるまで待つ(最大 maxFrames)
  async function settle(rootSel, opts = {}) {
    const { prevLeft = null, waitChange = 0, extra = null, maxFrames = 600 } = opts
    let frames = 0
    if (waitChange > 0 && prevLeft !== null) {
      const root = document.querySelector(rootSel)
      const sc = root?.querySelector('.ssg-scroll-container')
      while (frames < waitChange && sc && sc.scrollLeft === prevLeft) {
        await raf()
        frames++
      }
    }
    let last = null
    let same = 0
    while (same < 3 && frames < maxFrames) {
      await raf()
      frames++
      const s = signature(rootSel, extra)
      if (s === last) same++
      else {
        same = 0
        last = s
      }
    }
    return { frames, timedOut: same < 3 }
  }

  // スクロールの直後のフレームの隙間(描き終わる前に白く見えるか)を控える
  function quickGaps(rootSel) {
    const root = document.querySelector(rootSel)
    const sc = root.querySelector('.ssg-scroll-container')
    const { L, R, scRect } = paneBounds(root)
    const hc = root.querySelector('.ssg-header-row[data-pane=center]')
    const hg = hc
      ? findGaps(
          [...hc.querySelectorAll('[role=columnheader][data-ssg-col-key]')].map((c) => {
            const b = c.getBoundingClientRect()
            return [b.left, b.right]
          }),
          L,
          R,
        )
      : []
    const headerBottom = hc ? hc.getBoundingClientRect().bottom : scRect.top
    const bottom = scRect.top + sc.clientHeight
    let rowsWithGap = 0
    let maxGap = 0
    for (const row of root.querySelectorAll('.ssg-body-row[data-pane=center]')) {
      const rb = row.getBoundingClientRect()
      if (rb.bottom <= headerBottom + 1 || rb.top >= bottom - 1 || rb.height === 0) continue
      const g = findGaps([...row.children].map((c) => { const b = c.getBoundingClientRect(); return [b.left, b.right] }), L, R)
      if (g.length) {
        rowsWithGap++
        for (const [a, b] of g) maxGap = Math.max(maxGap, b - a)
      }
    }
    let hMax = 0
    for (const [a, b] of hg) hMax = Math.max(hMax, b - a)
    return { left: sc.scrollLeft, headerGap: r2(hMax), rowsWithGap, rowMaxGap: r2(maxGap) }
  }
  function armTransient(rootSel) {
    const root = document.querySelector(rootSel)
    const sc = root.querySelector('.ssg-scroll-container')
    window.__transient = []
    if (window.__transientOff) window.__transientOff()
    const onScroll = () => {
      sc.removeEventListener('scroll', onScroll)
      window.__transientOff = null
      // scroll イベントの中(描く前)・1 つ目の rAF・2 つ目の rAF
      window.__transient.push({ at: 'scroll', ...quickGaps(rootSel) })
      requestAnimationFrame(() => {
        window.__transient.push({ at: 'raf1', ...quickGaps(rootSel) })
        requestAnimationFrame(() => {
          window.__transient.push({ at: 'raf2', ...quickGaps(rootSel) })
        })
      })
    }
    sc.addEventListener('scroll', onScroll)
    window.__transientOff = () => sc.removeEventListener('scroll', onScroll)
  }

  window.__h = { collect, collectFilterList, collectListbox, settle, signature, quickGaps, armTransient }
})()