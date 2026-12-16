// @vitest-environment jsdom
// 1.21.1 で書いた利用者のテスト(ガイド「テスト(jsdom)」の書き方)
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { createRef, useState } from 'react'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import {
  SpreadsheetGrid,
  preloadGridPopups,
  type GridContextMenuParams,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { columns as baseColumns } from '../src/af6/App'
import type { GridColumn } from '@ishibashi0112/spreadsheet-grid'
// 1.x と同じ動きに戻す書き方(手引き)
const columns: GridColumn<Order>[] = baseColumns.map((c) =>
  c.editor?.type === 'date' ? { ...c, editor: { type: 'date', picker: 'native' } } : c,
)
import { createOrders, type Order } from '../src/af6/data'
import { buildMenuItems } from '../src/af6/gridHelpers'

beforeAll(async () => {
  installJsdomLayoutStubs({ width: 1600, height: 800 })
  await preloadGridPopups()
})

type Props = {
  onRows?: (rows: Order[]) => void
  onMenu?: (p: GridContextMenuParams<Order>) => void
  onClick?: (ctrl: boolean) => void
  handle?: React.RefObject<SpreadsheetGridHandle<Order> | null>
}

function Orders({ onRows, onMenu, onClick, handle }: Props) {
  const [rows, setRows] = useState(() => createOrders(20))
  return (
    <SpreadsheetGrid
      ref={handle}
      rows={rows}
      columns={columns}
      rowKeyGetter={(r) => r.id}
      onRowsChange={(next) => {
        onRows?.(next)
        setRows(next)
      }}
      enableContextMenu
      getContextMenuItems={(params) => {
        onMenu?.(params)
        return [{ id: 'x', label: '何かする', onSelect: () => {} }]
      }}
      onCellClick={(p) => onClick?.(p.event.ctrlKey)}
      excelShortcuts={{ fillDown: false, fillRight: false, fillSelection: false, today: false, selectRow: false, selectColumn: false }}
      multiRangeSelection={false}
    />
  )
}

const rows0 = createOrders(20)
const centerCell = (rowIdx: number, colKey: string) => {
  const id = rows0[rowIdx]!.id
  const c = document.querySelector<HTMLElement>(`[data-row-key="${id}"] [data-ssg-col-key="${colKey}"]`)
  if (!c) throw new Error(`cell not found ${rowIdx} ${colKey}`)
  return c
}

describe('1.x に戻す書き方', () => {
  it('顧客名を直せる', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    render(<Orders onRows={onRows} />)
    const cell = screen.getAllByText(rows0[0]!.customer)[0]!.closest<HTMLElement>('[role="gridcell"]')!
    await user.dblClick(cell)
    const input = screen.getByRole('textbox', { name: '顧客名 を編集' })
    await user.clear(input)
    await user.type(input, '新しい会社{Enter}')
    expect(onRows).toHaveBeenCalledTimes(1)
    expect(onRows.mock.calls[0]![0][0].customer).toBe('新しい会社')
  })

  it('受注日を input[type=date] で入れられる', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    const { container } = render(<Orders onRows={onRows} />)
    await user.dblClick(centerCell(1, 'orderedAt'))
    const input = container.querySelector<HTMLInputElement>('input[type="date"]')
    expect(input).not.toBeNull()
    fireEvent.change(input!, { target: { value: '2026-05-01' } })
    await user.keyboard('{Enter}')
    expect(onRows).toHaveBeenCalledTimes(1)
    expect(onRows.mock.calls[0]![0][1].orderedAt).toBe('2026-05-01')
  })

  it('受注日のセルへ 2026-07-07 を打ち込める(打ち始め)', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    render(<Orders onRows={onRows} />)
    await user.click(centerCell(2, 'orderedAt'))
    await user.keyboard('{Enter}')
    const input = document.activeElement as HTMLInputElement
    expect(input.tagName).toBe('INPUT')
    fireEvent.change(input, { target: { value: '2026-07-07' } })
    await user.keyboard('{Enter}')
    expect(onRows).toHaveBeenCalledTimes(1)
    expect(onRows.mock.calls[0]![0][2].orderedAt).toBe('2026-07-07')
  })

  it('範囲の外の右クリックでは選択を動かさない(params で対象を受ける)', async () => {
    const user = userEvent.setup()
    const onMenu = vi.fn()
    const handle = createRef<SpreadsheetGridHandle<Order>>()
    render(<Orders onMenu={onMenu} handle={handle} />)
    await user.click(centerCell(0, 'customer'))
    await user.keyboard('{Shift>}')
    await user.click(centerCell(2, 'owner'))
    await user.keyboard('{/Shift}')
    const before = handle.current!.getSelection()
    fireEvent.contextMenu(centerCell(6, 'qty'))
    expect(onMenu).toHaveBeenCalledTimes(1)
    const params = onMenu.mock.calls[0]![0] as GridContextMenuParams<Order>
    expect(params.isTargetSelected).toBe(false)
    expect(handle.current!.getSelection()).toEqual(before)
    expect(screen.getByRole('menuitem', { name: '何かする' })).toBeInTheDocument()
  })

  it('範囲の中の右クリックは isTargetSelected が true', async () => {
    const user = userEvent.setup()
    const onMenu = vi.fn()
    render(<Orders onMenu={onMenu} />)
    await user.click(centerCell(0, 'customer'))
    await user.keyboard('{Shift>}')
    await user.click(centerCell(2, 'owner'))
    await user.keyboard('{/Shift}')
    fireEvent.contextMenu(centerCell(1, 'owner'))
    expect((onMenu.mock.calls[0]![0] as GridContextMenuParams<Order>).isTargetSelected).toBe(true)
  })

  it('Ctrl+クリックは普通のクリックと同じ(範囲は 1 つ)で onCellClick に ctrlKey が来る', async () => {
    const user = userEvent.setup()
    const onClick = vi.fn()
    const handle = createRef<SpreadsheetGridHandle<Order>>()
    render(<Orders onClick={onClick} handle={handle} />)
    await user.click(centerCell(0, 'customer'))
    await user.keyboard('{Control>}')
    await user.click(centerCell(3, 'qty'))
    await user.keyboard('{/Control}')
    expect(onClick).toHaveBeenLastCalledWith(true)
    expect(handle.current!.getSelectionRanges()).toHaveLength(1)
    expect(handle.current!.getActiveCell()).toEqual({ row: 3, col: columns.findIndex((c) => c.key === 'qty') })
  })

  it('元に戻す / やり直すの後もアクティブセルは押した所のまま', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    const handle = createRef<SpreadsheetGridHandle<Order>>()
    render(<Orders onRows={onRows} handle={handle} />)
    await user.click(centerCell(0, 'note'))
    await user.keyboard('急ぎ{Enter}')
    await user.click(centerCell(8, 'customer'))
    await user.keyboard('{Control>}z{/Control}')
    expect(onRows).toHaveBeenCalledTimes(2)
    await user.keyboard('{Control>}y{/Control}')
    expect(onRows).toHaveBeenCalledTimes(3)
    expect(onRows.mock.calls[2]![0][0].note).toBe('急ぎ')
    expect(handle.current!.getActiveCell()).toEqual({ row: 8, col: columns.findIndex((c) => c.key === 'customer') })
  })

  it('Ctrl+D は何もしない(1.x の既定)', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    render(<Orders onRows={onRows} />)
    await user.click(centerCell(0, 'owner'))
    await user.keyboard('{Shift>}')
    await user.click(centerCell(3, 'owner'))
    await user.keyboard('{/Shift}')
    await user.keyboard('{Control>}d{/Control}')
    expect(onRows).not.toHaveBeenCalled()
  })

  it('範囲を Ctrl+C でコピーできる', async () => {
    const user = userEvent.setup()
    render(<Orders />)
    await user.click(centerCell(0, 'owner'))
    await user.keyboard('{Shift>}')
    await user.click(centerCell(1, 'area'))
    await user.keyboard('{/Shift}')
    await user.keyboard('{Control>}c{/Control}')
    const text = await navigator.clipboard.readText()
    expect(text).toBe(`${rows0[0]!.owner}\t${rows0[0]!.area}\n${rows0[1]!.owner}\t${rows0[1]!.area}`)
  })
})

describe('右クリックの項目を作る関数(params を自作)', () => {
  it('範囲の外ならこのセルだけ', () => {
    const params: GridContextMenuParams<Order> = {
      target: { type: 'cell', rowIndex: 3, colIndex: 2, rowKey: 'J-0004', row: rows0[3]!, column: columns[1]!, value: 'x' },
      clientX: 0,
      clientY: 0,
      selection: { type: 'cell', range: { start: { row: 0, col: 0 }, end: { row: 1, col: 1 } } },
      activeCell: { row: 0, col: 0 },
      isTargetSelected: false,
      revertItems: [],
      defaultItems: [],
      selectionRanges: [],
    }
    const items = buildMenuItems(params, { exportSelection: () => {}, copyValue: () => {} })
    expect(items.map((i) => (typeof i === 'string' ? i : i.id))).toEqual(['copy-one'])
  })
})

describe('メニューの中身', () => {
  it('右クリックで項目を押せる', async () => {
    const user = userEvent.setup()
    render(<Orders />)
    fireEvent.contextMenu(centerCell(2, 'customer'))
    const menu = screen.getByRole('menu')
    await user.click(within(menu).getByRole('menuitem', { name: '何かする' }))
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull())
  })
})
