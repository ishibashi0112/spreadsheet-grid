import * as React from 'react'
import { SpreadsheetGrid as Real } from '@ishibashi0112/spreadsheet-grid'
import { u1, wrapFn, isCb } from './log'
export * from '@ishibashi0112/spreadsheet-grid'
const RealAny = Real as any
export function SpreadsheetGrid(props: any) {
  const p: any = {}
  for (const k in props) p[k] = isCb(k) && typeof props[k] === 'function' ? wrapFn(k, props[k]) : props[k]
  const own = React.useRef<any>(null)
  const outer = props.ref
  p.ref = React.useCallback((h: any) => {
    own.current = h
    if (typeof outer === 'function') outer(h); else if (outer) outer.current = h
    if (h) { u1.handles.push(h) } else u1.handles.pop()
    u1.grid = u1.handles[u1.handles.length - 1]
  }, [outer])
  return <RealAny {...p} />
}
