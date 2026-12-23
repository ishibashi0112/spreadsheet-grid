// @ts-nocheck
import { createElement, forwardRef } from 'react'
import { SpreadsheetGrid as Real } from '__ssg_real__'
export * from '__ssg_real__'
const cache = new WeakMap()
const w = window as any
w.__cb = []
const brief = (a) => { try { return JSON.stringify(a, (k, v) => (v instanceof Element ? v.tagName : Array.isArray(v) && v.length > 5 ? `Array(${v.length})` : v === w || v instanceof Event ? 'ev' : v))?.slice(0, 300) } catch { return '?' } }
function wrap(name, fn) {
  let c = cache.get(fn); if (!c) cache.set(fn, (c = {}))
  return (c[name] ??= (...args) => { w.__cb.push(name + ' ' + brief(args)); return fn(...args) })
}
export const SpreadsheetGrid = forwardRef((props, ref) => {
  const next = { ...props, ref }
  for (const k of Object.keys(props)) if (/^on[A-Z]/.test(k) && typeof props[k] === 'function') next[k] = wrap(k, props[k])
  return createElement(Real, next)
})
