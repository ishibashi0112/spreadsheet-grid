// ページの中の照合
window.P = (() => {
  const T = window.t
  const PEOPLE = { 1: '田中', 2: '佐藤', 3: '青木', 4: '佐藤', 5: '森' }
  const ST = { ok: '正常', watch: '要観察', down: '停止中' }
  const fmt = {
    code: (r) => r.code, name: (r) => r.name, site: (r) => r.site, owner: (r) => (r.owner ? r.owner.name : ''), vendor: (r) => r.vendor?.name ?? '',
    tags: (r) => (Array.isArray(r.tags) ? r.tags.join('') : '!' + JSON.stringify(r.tags)), nextDate: (r) => r.nextDate, visitAt: (r) => String(r.visitAt ?? '').replace('T', ' '), startAt: (r) => r.startAt,
    hours: (r) => (r.hours == null ? '' : String(r.hours)), cost: (r) => (r.cost == null || r.cost === '' ? '' : `¥${Number(r.cost).toLocaleString('ja-JP')}`),
    status: (r) => ST[r.status] ?? String(r.status), memo: (r) => r.memo ?? '',
  }
  const cell = (rk, ck) => [...document.querySelectorAll(`[data-row-key="${rk}"] [data-ssg-col-key="${ck}"]`)][0]
  const cellRect = (rk, ck) => { const e = cell(rk, ck); if (!e) return null; const b = e.getBoundingClientRect(); return { x: b.x, y: b.y, w: b.width, h: b.height } }
  const domCheck = () => {
    const byId = new Map(T.rows().map((r) => [r.id, r])), out = []
    for (const row of document.querySelectorAll('.ssg-body-row[data-row-key]')) {
      const rk = row.getAttribute('data-row-key'), r = byId.get(rk)
      if (row.className.includes('--new') || row.hasAttribute('data-ssg-new-row')) continue
      if (!r) { out.push(`画面にだけある行 ${rk}`); continue }
      for (const c of row.querySelectorAll('[data-ssg-col-key]')) {
        const ck = c.getAttribute('data-ssg-col-key'); if (!fmt[ck] || c.querySelector('input,textarea,select')) continue
        const got = c.textContent.trim(), exp = String(fmt[ck](r) ?? '').trim()
        if (got !== exp) out.push(`${rk}.${ck}: 画面「${got}」 データ「${exp}」`)
      }
    }
    return out
  }
  const norm = (v) => (v === undefined || v === null ? '' : v)
  const eq = (a, b) => JSON.stringify(norm(a)) === JSON.stringify(norm(b))
  let base = null
  const setBase = () => { base = structuredClone(T.rows()) }
  const cols = Object.keys(fmt)
  const changesCheck = () => {
    const g = T.grid.getChanges(); const out = [], b = new Map(base.map((r) => [r.id, r])), now = T.rows(), n = new Map(now.map((r) => [r.id, r]))
    const exp = new Map(); const added = [], removed = []
    for (const r of now) { const o = b.get(r.id); if (!o) { added.push(r.id); continue } const k = cols.filter((c) => !eq(c === 'owner' ? r.owner?.id : r[c], c === 'owner' ? o.owner?.id : o[c])); if (k.length) exp.set(r.id, k) }
    for (const r of base) if (!n.has(r.id)) removed.push(r.id)
    // 業者(オブジェクト)は Object.is で比べる(ドキュメントどおり)ので、中身が同じ別オブジェクトは数えてよい
    const got = new Map(); for (const x of g.rows) { const o = b.get(x.rowKey), r = n.get(x.rowKey); const ks = x.columnKeys.filter((k) => !(k === 'vendor' && o && r && eq(o.vendor, r.vendor))); if (ks.length) got.set(x.rowKey, ks) }
    for (const [k, v] of exp) { const gv = got.get(k); if (!gv || JSON.stringify([...gv].sort()) !== JSON.stringify([...v].sort())) out.push(`変更 ${k}: 期待 ${v} 実際 ${gv}`) }
    for (const k of got.keys()) if (!exp.has(k)) out.push(`余分な変更 ${k}: ${got.get(k)}`)
    const s = (a) => JSON.stringify([...a].sort())
    if (s((g.added ?? []).map((x) => x.rowKey)) !== s(added)) out.push(`added 期待 ${s(added)} 実際 ${s((g.added ?? []).map((x) => x.rowKey))}`)
    if (s((g.removed ?? []).map((x) => x.rowKey)) !== s(removed)) out.push(`removed 期待 ${s(removed)} 実際 ${s((g.removed ?? []).map((x) => x.rowKey))}`)
    return out
  }
  const dataCheck = () => {
    const out = [], ids = new Set()
    for (const r of T.rows()) {
      if (ids.has(r.id)) out.push(`重複 ${r.id}`); ids.add(r.id)
      if (r.owner !== null && !(typeof r.owner === 'object' && PEOPLE[r.owner.id] === r.owner.name)) out.push(`${r.id}.owner=${JSON.stringify(r.owner)}`)
      if (r.vendor && typeof r.vendor === 'object' && !r.vendor.id) out.push(`${r.id}.vendor=${JSON.stringify(r.vendor)}`)
      if (!Array.isArray(r.tags)) out.push(`${r.id}.tags=${JSON.stringify(r.tags)}`)
    }
    return out
  }
  return { cell, cellRect, domCheck, setBase, changesCheck, dataCheck, all: () => { T.flush(); return { dom: domCheck().slice(0, 6), changes: changesCheck().slice(0, 6), data: dataCheck().slice(0, 6) } },
    row: (id) => T.rows().find((r) => r.id === id), active: () => T.grid.getState && document.querySelector('[data-ssg-active]')?.outerHTML?.slice(0, 200) }
})()
