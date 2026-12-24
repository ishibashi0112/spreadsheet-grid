import { SpreadsheetGrid as Real } from '@ishibashi0112/spreadsheet-grid-solid'
import { u1, wrapFn, isCb } from './log'
export * from '@ishibashi0112/spreadsheet-grid-solid'
export function SpreadsheetGrid(props: any): any {
  const setRef = (h: any) => {
    if (typeof props.ref === 'function') props.ref(h)
    if (h) { u1.handles.push(h); u1.grid = h }
  }
  const p = new Proxy(props, {
    get(t, k, r) {
      if (k === 'ref') return setRef
      const v = Reflect.get(t, k)
      return typeof k === 'string' && isCb(k) && typeof v === 'function' ? wrapFn(k, v) : v
    },
  })
  return (Real as any)(p)
}
