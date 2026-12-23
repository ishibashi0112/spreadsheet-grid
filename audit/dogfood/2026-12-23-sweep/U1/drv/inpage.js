// ページに差し込む: 乱数の種・印刷の止め・DOM の写し
(() => {
  if (window.top !== window) return
  let a = 12345; Math.random = () => { a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
  const w = window
  w.__u1 = { log: [], handles: [], prints: [], downloads: [] }
  // Blob の中身(CSV)
  const oc = URL.createObjectURL.bind(URL); URL.createObjectURL = (b) => { if (b instanceof Blob) b.text().then((t) => w.__u1.downloads.push(t)); return oc(b) }
  const hookPrint = (win) => { try { win.print = () => { const h = win.document.documentElement.outerHTML; w.__u1.prints.push(h); setTimeout(() => win.dispatchEvent(new win.Event('afterprint')), 30) } } catch {} }
  hookPrint(w)
  const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')
  Object.defineProperty(HTMLIFrameElement.prototype, 'contentWindow', { configurable: true, get() { const c = desc.get.call(this); if (c && !c.__h) { try { c.__h = 1 } catch {} } if (c) hookPrint(c); return c } })
  const DROP_ATTR = new Set(['data-ssg-reused', 'data-ssg-row-enter', 'data-ssg-pointer'])
  const ids = () => { const m = new Map(); return (s) => s.replace(/(?:_r_[0-9a-z]+_|:r[0-9a-z]+:|«r[0-9a-z]+»|mantine-[a-z0-9]{6,}|react-aria[-:«»_a-zA-Z0-9]*)/g, (x) => { if (!m.has(x)) m.set(x, 'ID' + m.size); return m.get(x) }) }
  w.__snap = (sel) => {
    const f = ids(); const out = []
    const walk = (n, d) => {
      if (n.nodeType === 3) { if (n.data.trim()) out.push(' '.repeat(d) + '"' + n.data + '"'); return }
      if (n.nodeType !== 1 || /^(SCRIPT|STYLE|LINK|IFRAME)$/.test(n.nodeName)) return
      if (n.hasAttribute('data-u1-skip')) return
      const at = [...n.attributes].filter((x) => !DROP_ATTR.has(x.name)).map((x) => { let v = x.value; if (x.name === 'class') v = v.split(/\s+/).filter((c) => !/enter|--entering|flash|ssg-cell-changed/.test(c)).sort().join(' '); if (x.name === 'style') v = v.split(';').map((s) => s.trim()).filter((s) => s && !/^(transition|animation|will-change)/.test(s)).sort().join('; '); return x.name + '=' + JSON.stringify(f(v)) }).filter((s) => s !== 'style=""').sort()
      let extra = ''
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(n.nodeName)) extra = ' VALUE=' + JSON.stringify(n.value) + (n.checked ? ' CHECKED' : '')
      if (n === document.activeElement) extra += ' FOCUS'
      if (n.scrollTop > 1 || n.scrollLeft > 1) extra += ` SCROLL=${Math.round(n.scrollTop)},${Math.round(n.scrollLeft)}`
      out.push(' '.repeat(d) + n.nodeName.toLowerCase() + ' ' + at.join(' ') + extra)
      // 行の要素の並びは位置で決まる(Solid 版はスクロールの間だけ順が違う)ので、行は data-row-index の順に
      let ch = [...n.childNodes]
      const rows = ch.filter((c) => c.nodeType === 1 && c.hasAttribute('data-row-index'))
      if (rows.length > 1) { ch = ch.filter((c) => !rows.includes(c)).concat(rows.sort((a, b) => a.getAttribute('data-row-index') - b.getAttribute('data-row-index'))) }
      for (const c of ch) walk(c, d + 1)
    }
    walk(document.body, 0)
    return out
  }
  w.__state = () => { const g = w.__u1.grid; if (!g) return null; const s = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'function' ? '[fn]' : typeof x === 'number' ? Number(x.toPrecision(9)) : typeof x === 'string' ? x.replace(/\d+\.\d{7,}/g, (m) => String(Number((+m).toPrecision(9)))) : x === undefined ? '__undef' : x)); const o = {}
    for (const [k, f] of [['state', () => g.getState()], ['active', () => g.getActiveCell?.()], ['sel', () => g.getSelectionRanges?.() ?? g.getSelection?.()], ['selRows', () => g.getSelectedRowKeys?.()], ['counts', () => g.getRowCounts?.()], ['page', () => g.getPageInfo?.()], ['changes', () => g.getChanges?.()], ['invalid', () => g.getInvalidCells?.()]]) { try { o[k] = s(f()) } catch (e) { o[k] = 'THROW ' + e.message } }
    return o }
  w.__hash = (s) => { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) { a ^= s.charCodeAt(i); a = Math.imul(a, 0x01000193) } return s.length + ':' + (a >>> 0).toString(16) }
  w.__export = () => { const g = w.__u1.grid; const o = {}; if (!g) return o
    for (const scope of ['view', 'selection', 'page', 'raw', 'rendered']) for (const inc of [0, 1]) { try { const d = g.getExportData(inc ? { scope, includeRowKeys: true, includeLabelRows: true, includeTotalRow: true, includePinnedRows: true, includeGroupRows: true, includeColumnGroups: true, includeCellSpans: true, includeNotes: true, valueMode: 'formatted' } : { scope }); o[scope + inc] = d } catch (e) { o[scope + inc] = 'THROW ' + e.message } }
    return JSON.stringify(o, (k, x) => (k === 'treeMatched' ? undefined : typeof x === 'function' ? '[fn]' : typeof x === 'number' ? Number(x.toPrecision(9)) : typeof x === 'string' ? x.replace(/\d+\.\d{7,}/g, (m) => String(Number((+m).toPrecision(9)))) : x === undefined ? '__undef' : x)) }

  // 今の画面で押せる所の一覧
  const vis = (e) => { const r = e.getBoundingClientRect(); if (r.width < 3 || r.height < 3) return null; const x = Math.round(r.left + Math.min(r.width / 2, 60)), y = Math.round(r.top + r.height / 2); if (x < 0 || y < 0 || x >= innerWidth || y >= innerHeight) return null; const h = document.elementFromPoint(x, y); if (!h || !(e.contains(h) || h.contains(e))) return null; return [x, y] }
  const name = (e) => (e.getAttribute('aria-label') || e.getAttribute('data-testid') || e.getAttribute('title') || e.textContent || e.className || e.nodeName).toString().trim().slice(0, 40)
  const list = (sel, root = document) => [...root.querySelectorAll(sel)].map((e) => { const p = vis(e); return p && { p, n: e.nodeName.toLowerCase() + ':' + name(e), k: (e.closest('[data-ssg-col-key]')?.getAttribute('data-ssg-col-key') || '') + '@' + (e.closest('[data-row-key]')?.getAttribute('data-row-key') || ''), full: (() => { const c = e.closest('[data-ssg-col-key]'); if (!c) return false; const r = c.getBoundingClientRect(); return [[r.left + 2, r.top + 2], [r.right - 3, r.top + 2], [r.left + 2, r.bottom - 3], [r.right - 3, r.bottom - 3]].every(([x, y]) => { const h = document.elementFromPoint(x, y); return h && (c.contains(h) || h.contains(c) && h.classList.contains('ssg-body-row')) }) })(), t: e.type || '', dis: !!e.disabled } }).filter((x) => x && !x.dis)
  const POP = '[role=menu],[role=dialog],[role=listbox],.ssg-popover,.ssg-tool-panel,.ssg-find-bar,.ssg-note-editor,.ssg-menu-panel,[class*=filter-popover],[class*=tool-panel]'
  w.__targets = () => {
    const pops = [...document.querySelectorAll(POP)].filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('.mantine-Modal-content') || false)
    const o = { cells: list('.ssg-body-row [data-ssg-col-key]'), heads: list('.ssg-header-cell'), headBtns: list('.ssg-header-cell button, .ssg-col-group-cell button'), hf: list('.ssg-header-filter-row input'), hfb: list('.ssg-header-filter-row button'), rowHead: list('.ssg-row-header-cell'), toggles: list('.ssg-tree-toggle, .ssg-group-cell button, .ssg-body-row button'), chk: list('.ssg-body-row input[type=checkbox]'), pager: list('[class*=pager] button, [class*=pager] select'), fill: list('.ssg-fill-handle, [class*=fill-handle]'), bars: list('.ssg-top-bar button, .ssg-bottom-bar button, .ssg-bar-input, .ssg-filter-chip-bar button, [class*=chip] button'), app: list('button, input, select').filter((x) => 0), resize: list('[class*=resize]'), grip: list('[class*=grip], [class*=drag-handle]'),
      pop: pops.flatMap((e) => list('button,input,select,textarea,[role=option],[role=menuitem],[role=menuitemradio],[role=gridcell]', e)), popN: pops.length, editor: !!document.querySelector('.ssg-root input.ssg-cell-editor, .ssg-root [class*=editor] input, .ssg-root textarea'),
      grid: (() => { const e = [...document.querySelectorAll('.ssg-root')].at(-1); if (!e) return null; const r = e.getBoundingClientRect(); return [Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)] })() }
    o.app = [...document.querySelectorAll('button, input, select')].filter((e) => !e.closest('.ssg-root') && !e.closest(POP)).map((e) => { const p = vis(e); return p && !e.disabled && { p, n: e.nodeName.toLowerCase() + ':' + name(e), t: e.type } }).filter(Boolean)
    return o
  }
})()
