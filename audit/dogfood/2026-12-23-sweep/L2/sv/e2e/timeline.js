// addInitScript で入れる: 骨組み・表・ref の時刻を記録する
window.__timeline = []
const mark = (kind) => window.__timeline.push({ t: Math.round(performance.now()), kind })
let seenRoot = false, seenRows = false, seenBusy = false
new MutationObserver(() => {
  const root = document.querySelector('.ssg-root')
  if (root && !seenRoot) { seenRoot = true; mark('root') }
  const busy = document.querySelector('.ssg-root[aria-busy="true"], .ssg-root [aria-busy="true"]')
  if (!!busy !== seenBusy) { seenBusy = !!busy; mark(seenBusy ? 'busy:on' : 'busy:off') }
  const rows = document.querySelector('.ssg-root [role="row"][aria-rowindex] [role="gridcell"]')
  if (rows && !seenRows) { seenRows = true; mark('rows') }
}).observe(document, { subtree: true, childList: true, attributes: true, attributeFilter: ['aria-busy'] })