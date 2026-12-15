// 印刷の枠(iframe)を捕まえて、contentWindow.print を包む初期化スクリプト
module.exports = () => {
  window.__prints = []
  const patch = (n) => {
    if (!n || n.tagName !== 'IFRAME' || n.__patched) return
    n.__patched = true
    const rec = { t: performance.now(), style: n.getAttribute('style') }
    window.__prints.push(rec)
    const hook = () => {
      try {
        const w = n.contentWindow
        if (!w || w.__hooked) return
        w.__hooked = true
        const orig = w.print
        w.print = function () {
          rec.printCalled = (rec.printCalled || 0) + 1; rec.tPrint = performance.now()
          rec.html = w.document.documentElement.outerHTML
          rec.activeBefore = document.activeElement ? (document.activeElement.className || document.activeElement.tagName) : null
          if (window.__printHold) return // 印刷の画面が開いたままの状態をまねる
          return orig.call(this)
        }
      } catch (e) { rec.err = String(e) }
    }
    hook()
    n.addEventListener('load', hook)
  }
  for (const [proto, name] of [[Node.prototype, 'appendChild'], [Node.prototype, 'insertBefore']]) {
    const orig = proto[name]
    proto[name] = function (node, ...rest) { const r = orig.call(this, node, ...rest); patch(node); return r }
  }
  for (const name of ['append', 'prepend', 'after', 'before']) {
    const orig = Element.prototype[name]
    Element.prototype[name] = function (...nodes) { const r = orig.apply(this, nodes); nodes.forEach(patch); return r }
  }
  new MutationObserver((muts) => {
    for (const m of muts) for (const n of m.removedNodes) if (n.tagName === 'IFRAME') {
      const rec = window.__prints.at(-1); if (rec) { rec.removedAt = performance.now(); rec.activeAfter = null; setTimeout(() => { rec.activeAfter = document.activeElement ? (document.activeElement.className || document.activeElement.tagName) + ':' + (document.activeElement.textContent || '').slice(0, 20) : null }, 50) }
    }
  }).observe(document, { childList: true, subtree: true })
}
