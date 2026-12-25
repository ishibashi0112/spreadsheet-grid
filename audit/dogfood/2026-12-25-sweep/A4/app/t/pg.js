window.P = (() => {
  const DROP = /^(id|aria-owns|aria-describedby|aria-controls|aria-activedescendant|aria-labelledby|tabindex|data-ssg-pointer|data-ssg-has-active-cell|data-ssg-keyboard|aria-selected|aria-live)$/
  const CLS = /active|select|hover|focus|editing|reused|enter|unsaved|row--added|cell--added/i
  const lines = (root, { sel = false } = {}) => {
    const out = []
    const walk = (e, d) => {
      if (e.nodeType === 3) { if (e.data) out.push(' '.repeat(d) + '"' + e.data + '"'); return }
      if (e.nodeType !== 1) return
      const c0 = e.getAttribute('class') ?? ''
      if (!sel && /overlay|fill-handle|ssg-ime|live-region|sr-only|tooltip|drop-indicator|scroll-hint/.test(c0)) return
      if (/ssg-sr|visually/.test(c0)) return
      if (!sel && e.matches('.ssg-bar-chip--unsaved,.ssg-unsaved-mark,.ssg-bar-aggregates')) return
      const at = []
      for (const a of e.attributes) { let v = a.value; if (a.name === 'data-row-key' && e.hasAttribute('data-ssg-new-row')) v = 'NEW'; if (!sel && (a.name === 'data-ssg-reused' || a.name === 'data-mantine-stop-propagation' )) continue; if (!sel && /description|tooltip/.test(a.name)) { v = v.split('\n').filter((x) => !/未保存/.test(x)).join('\n'); if (!v) continue }; if (DROP.test(a.name) && !(sel && a.name === 'aria-selected')) continue; if (a.name === 'class') { v = v.split(/\s+/).filter((x) => x && (sel ? !/reused|enter/.test(x) : !CLS.test(x))).sort().join(' '); if (!v) continue } if (a.name === 'style') { v = v.split(';').map((x) => x.trim()).filter((x) => x && (sel || !/^z-index/.test(x))).sort().join(';'); if (!v) continue } at.push(a.name + '=' + v) }
      at.sort(); out.push(' '.repeat(d) + '<' + e.tagName.toLowerCase() + ' ' + at.join(' ') + '>')
      let kids = [...e.childNodes]
      if (kids.some((k) => k.nodeType === 1 && k.matches('.ssg-body-row[data-row-key]'))) kids.sort((a, b) => (a.getBoundingClientRect?.().y ?? 0) - (b.getBoundingClientRect?.().y ?? 0))
      // 隣り合う文字をまとめる
      let buf = null; for (const k of kids) { if (k.nodeType === 3) { buf = (buf ?? '') + k.data; continue } if (k.nodeType === 8) continue; if (buf) { out.push(' '.repeat(d + 1) + '"' + buf + '"'); buf = null } walk(k, d + 1) } if (buf) out.push(' '.repeat(d + 1) + '"' + buf + '"')
    }
    walk(root, 0); return sel ? out : out.filter((x) => !/^ *"(セル |範囲 |[\d,]+ セル \/|[\d,]+ 列"|平均|合計:|データの個数)/.test(x))
  }
  const diff = (a, b) => { const o = []; let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; if (i === a.length && i === b.length) return null; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; const A = a.slice(i, a.length - j), B = b.slice(i, b.length - j); const sb = new Set(B), sa = new Set(A); return { ctx: a.slice(Math.max(0, i - 2), i), onlyA: A.filter((x) => !sb.has(x)).slice(0, 8), onlyB: B.filter((x) => !sa.has(x)).slice(0, 8), n: [A.length, B.length] } }
  const root = (id) => document.querySelector('#' + id + ' .ssg-root')
  const raf = () => new Promise((r) => requestAnimationFrame(() => r()))
  const settle = async (ms = 60) => { T.flush(); await raf(); await raf(); await new Promise((r) => setTimeout(r, ms)); T.flush(); await raf() }
  const vals = { code: (r) => r.code, name: (r) => r.name, dept: (r) => r.dept, owner: (r) => r.owner || (S().custom ? '無' : ''), hours: (r) => (r.hours == null ? '' : String(r.hours)), memo: (r) => r.memo, cost: (r) => (r.cost == null || r.cost === '' ? '' : '¥' + Math.round(Number(r.cost)).toLocaleString('ja-JP')), tags: (r) => (Array.isArray(r.tags) ? r.tags.join('') : JSON.stringify(r.tags)), start: (r) => r.start, at: (r) => String(r.at ?? '').replace('T', ' ') }
  const S = () => T.S()
  const dom = () => { const by = new Map(T.rows().map((r) => [String(r.id), r])); const out = []; const m = root('main'); if (!m) return ['表が無い']
    if (m.querySelector('.ssg-row-edit-strip')) return []; const seen = new Set()
    for (const row of m.querySelectorAll('.ssg-body-row[data-row-key]')) { if (row.closest('[data-ssg-detail]') || row.matches('[data-ssg-new-row],.ssg-body-row--removed,.ssg-group-row')) continue; const k = row.dataset.rowKey; const r = by.get(k); if (!r) { if (!/group|label/.test(row.className) && !/^(g|\[|dept|owner)/.test(k)) out.push('画面だけの行 ' + k); continue }
      for (const c of row.querySelectorAll('[data-ssg-col-key]')) { const ck = c.dataset.ssgColKey; if (!vals[ck] || c.closest('[data-ssg-detail]') || c.querySelector('input,textarea,select') || c.matches('.ssg-body-cell--tree-aggregate') ) continue; const id = k + '.' + ck; if (seen.has(id)) out.push('2 つ ' + id); seen.add(id); const e = c.cloneNode(true); e.querySelectorAll('.ssg-diff-original,.ssg-unsaved-mark,.ssg-tree-toggle').forEach((x) => x.remove()); const g = e.textContent.trim(), x = String(vals[ck](r) ?? '').trim(); if (g !== x) out.push(`${id} 画面「${g}」データ「${x}」`) } }
    return out }
  const scroller = (id) => { const r = root(id); return [...r.querySelectorAll('*')].find((e) => /auto|scroll/.test(getComputedStyle(e).overflowY) && e.querySelector('.ssg-body-row,[data-pane]')) }
  const remount = async () => { await settle(); T.mountClone(); await settle(80); const b = T.cloneBag; if (!b.grid) { return { err: 'clone の ref が無い' } } for (const k of T.grid.getExpandedDetailRowKeys()) b.grid.setDetailRowExpanded(k, true); T.flush(); const p = T.grid.getScrollPosition(); const ac = T.grid.getActiveCell(); const rs = T.grid.getSelectionRanges(); if (ac) b.grid.setActiveCell(ac, { scrollIntoView: false }); if (rs.length) b.grid.selectRanges(rs, { scrollIntoView: false }); else b.grid.clearSelection(); T.flush(); b.grid.setScrollPosition(p); await settle(220); const LA = lines(root('main')), LB = lines(root('clone')); window.LAST = [LA, LB]; const d = diff(LA, LB); T.unmountClone(); T.flush(); return d }
  const cells = () => { const m = root('main'); const sc = scroller('main').getBoundingClientRect(); return [...m.querySelectorAll('.ssg-body-row[data-row-key] [data-ssg-col-key]')].filter((c) => !c.closest('[data-ssg-detail]')).map((c) => { const b = c.getBoundingClientRect(); const x = b.x + Math.min(b.width / 2, 40), y = b.y + Math.min(b.height / 2, 14); if (y < sc.y || y > sc.bottom - 14 || x < sc.x || x > sc.right - 14) return null; const h = document.elementFromPoint(x, y); if (!h || !(c === h || c.contains(h))) return null; return { k: c.closest('[data-row-key]').dataset.rowKey, c: c.dataset.ssgColKey, x, y } }).filter(Boolean) }
  return { lines, diff, root, settle, dom, remount, cells, scroller }
})()