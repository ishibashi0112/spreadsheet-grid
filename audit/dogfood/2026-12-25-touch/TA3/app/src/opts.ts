// 画面の設定は URL から(台本から場面を作りやすくするため)
const q = new URLSearchParams(location.search)
export const opts = {
  tab: q.get('tab') ?? 'shift',
  touch: q.get('touch') !== '0',
  rtl: q.get('rtl') === '1',
  span: q.get('span') ?? 'both', // both | cell | group | none
  store: q.get('store') ?? 'signal', // signal | store | async | asyncLatest
  n: Number(q.get('n') ?? 0),
  theme: (q.get('theme') ?? 'auto') as 'auto' | 'light' | 'dark',
  delay: Number(q.get('delay') ?? 1500),
  staff: Number(q.get('staff') ?? 40),
  menu: q.get('menu') ?? 'standard',
  ro: q.get('ro') === '1',
}
type Probe = Record<string, unknown> & { log: unknown[] }
export const probe: Probe = { log: [] }
;(window as unknown as { __t: Probe }).__t = probe
export const log = (...a: unknown[]) => probe.log.push(a)
