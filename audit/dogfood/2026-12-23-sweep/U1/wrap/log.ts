// 記録用の包み: 通知の順番と引数を window.__u1 に残す(両方の版で同じもの)
const w = window as any
if (!w.__u1) w.__u1 = { log: [], handles: [], active: true }
export const u1 = w.__u1
function h(s: string) { let a = 0x811c9dc5; for (let i = 0; i < s.length; i++) { a ^= s.charCodeAt(i); a = Math.imul(a, 0x01000193) } return (a >>> 0).toString(16) }
export function ser(v: any, depth = 0): any {
  if (v === undefined) return '__undef'
  if (v === null || typeof v === 'number' || typeof v === 'boolean' || typeof v === 'string') return v
  if (typeof v === 'function') return '[fn]'
  if (v instanceof Event) return `[Event ${v.type}]`
  if (v?.nativeEvent instanceof Event) return `[Synthetic ${v.type}]`
  if (typeof Node !== 'undefined' && v instanceof Node) return `[Node ${v.nodeName}]`
  if (v instanceof Date) return `[Date ${v.toISOString()}]`
  if (v instanceof Error) return `[Error ${v.message}]`
  if (v instanceof Map) return { __map: [...v].slice(0, 200).map((x) => ser(x, depth + 1)) }
  if (v instanceof Set) return { __set: [...v].slice(0, 200).map((x) => ser(x, depth + 1)) }
  if (depth > 9) return '[deep]'
  if (Array.isArray(v)) {
    if (v.length > 60) return { len: v.length, hash: h(JSON.stringify(v, (_k, x) => (typeof x === 'function' ? '[fn]' : x === undefined ? '__undef' : x))) }
    return v.map((x) => ser(x, depth + 1))
  }
  const o: any = {}
  for (const k of Object.keys(v).sort()) o[k] = ser(v[k], depth + 1)
  return o
}
const cache = new WeakMap<Function, Map<string, Function>>()
export function wrapFn(name: string, fn: any) {
  let m = cache.get(fn)
  if (!m) cache.set(fn, (m = new Map()))
  let f = m.get(name)
  if (!f) {
    f = function (this: any, ...args: any[]) {
      let a: any
      try { a = args.map((x) => ser(x)) } catch (e) { a = 'ERR ' + e }
      u1.log.push([name, a])
      return fn.apply(this, args)
    }
    m.set(name, f)
  }
  return f
}
export const isCb = (k: string) => /^on[A-Z]/.test(k)
