'use client'
import * as React from 'react'
import { createSpreadsheetGrid as realCreate } from '@ishibashi0112/spreadsheet-grid/lite'
export * from '@ishibashi0112/spreadsheet-grid/lite'
const isCb = (k: string) => /^on[A-Z]/.test(k)
export function createSpreadsheetGrid(o: any): any {
  const RealAny = realCreate(o) as any
  return function Wrapped(props: any) {
    const p: any = {}
    const lib = typeof window === 'undefined' ? null : require('./log')
    for (const k in props) p[k] = lib && isCb(k) && typeof props[k] === 'function' ? lib.wrapFn(k, props[k]) : props[k]
    const outer = props.ref
    p.ref = React.useCallback((h: any) => {
      if (typeof outer === 'function') outer(h); else if (outer) outer.current = h
      if (lib) { if (h) lib.u1.handles.push(h); else lib.u1.handles.pop(); lib.u1.grid = lib.u1.handles.at(-1) }
    }, [outer])
    return <RealAny {...p} />
  }
}
