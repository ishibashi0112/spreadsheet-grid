// @vitest-environment jsdom
import { beforeAll, expect, it, vi } from 'vitest'
import { useState } from 'react'
import { render, screen, within, act } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import { SpreadsheetGrid, type GridColumn } from '@ishibashi0112/spreadsheet-grid'

beforeAll(() => { installJsdomLayoutStubs() })
type R = { id: number; name: string; qty: number }
const columns: GridColumn<R>[] = [{ key: 'name', title: '品名' }, { key: 'qty', title: '数量', editor: { type: 'number' } }]

it('validateRow が無い列のキーを返したとき', async () => {
  const warn = vi.spyOn(console, 'warn')
  const spy = vi.fn()
  function App() {
    const [rows, setRows] = useState<R[]>([{ id: 1, name: 'a', qty: 1 }, { id: 2, name: 'b', qty: 2 }])
    return <SpreadsheetGrid rows={rows} onRowsChange={(n) => { spy(n); setRows(n) }} columns={columns} rowKeyGetter={(r) => r.id} editMode="row" validateRow={(row) => (row.name ? undefined : { nmae: '品名は必須です' })} />
  }
  const user = userEvent.setup()
  const { container } = render(<App />)
  await user.dblClick(container.querySelector<HTMLElement>('.ssg-body-row[data-row-index="0"] [data-ssg-col-key="name"]')!)
  await user.clear(screen.getByRole('textbox', { name: '品名 を編集' }))
  await user.keyboard('{Enter}')
  await act(async () => { await new Promise((r) => setTimeout(r, 30)) })
  const strip = screen.queryByRole('group', { name: '行の編集' })
  console.log('saved?', spy.mock.calls.length, 'strip', strip && within(strip).getByRole('status').textContent, 'warns', JSON.stringify(warn.mock.calls.map((c) => String(c[0]).slice(0, 200))))
  expect(true).toBe(true)
})
