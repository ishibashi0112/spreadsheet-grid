// @vitest-environment jsdom
import { act, render } from '@testing-library/react'
import { beforeAll, expect, it } from 'vitest'
import type { SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import { createOrders, type Order } from './data'
import { OrdersAdvanced } from './OrdersAdvanced'

beforeAll(() => { installJsdomLayoutStubs() })

it('jsdom: print() の後の iframe はアンマウントで外れるか', async () => {
  const gridRef: { current: SpreadsheetGridHandle<Order> | null } = { current: null }
  const view = render(<OrdersAdvanced initialRows={createOrders(20)} gridRef={gridRef} />)
  await act(async () => { await gridRef.current!.print() })
  const afterPrint = document.querySelectorAll('iframe').length
  await new Promise((r) => setTimeout(r, 1500))
  const later = document.querySelectorAll('iframe').length
  view.unmount()
  const afterUnmount = document.querySelectorAll('iframe').length
  console.log({ afterPrint, later, afterUnmount })
  expect(afterPrint).toBe(1)
})
