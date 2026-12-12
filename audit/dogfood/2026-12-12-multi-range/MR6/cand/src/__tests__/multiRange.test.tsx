// @vitest-environment jsdom
// 複数の範囲(multiRangeSelection)のテスト。ガイド「テスト」と「複数の範囲」の書き方だけで書く。
import { createRef, useState } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import { cleanup, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridSelection,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
  type SpreadsheetGridSlotContext,
} from '@ishibashi0112/spreadsheet-grid'

type Row = { id: number; name: string; apr: number | null; may: number | null; jun: number | null; code: string }

const initialRows = (): Row[] =>
  Array.from({ length: 6 }, (_, i) => ({
    id: i + 1,
    name: `店${i + 1}`,
    apr: (i + 1) * 10,
    may: (i + 1) * 100,
    jun: i,
    code: `C${i + 1}`,
  }))

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '店舗', width: 100 },
  { key: 'apr', title: '4 月', width: 80, editor: { type: 'number' } },
  { key: 'may', title: '5 月', width: 80, editor: { type: 'number' } },
  { key: 'jun', title: '6 月', width: 80, editor: { type: 'number' } },
  { key: 'code', title: 'コード', width: 80, editable: false },
]

type SalesProps = {
  gridRef?: React.Ref<SpreadsheetGridHandle<Row>>
  onRows?: (rows: Row[]) => void
} & Partial<SpreadsheetGridProps<Row>>

function Sales({ gridRef, onRows, ...rest }: SalesProps) {
  const [rows, setRows] = useState(initialRows)
  return (
    <SpreadsheetGrid
      ref={gridRef}
      rows={rows}
      onRowsChange={(next) => {
        setRows(next)
        onRows?.(next)
      }}
      columns={columns}
      rowKeyGetter={(r) => r.id}
      multiRangeSelection
      {...rest}
    />
  )
}

// 中央のペインの行の中で aria-colindex を使う(行番号の列が 1、最初のデータ列が 2)
const cell = (r: number, c: number) => {
  const el = document.querySelector<HTMLElement>(
    `[data-pane="center"].ssg-body-row[data-row-index="${r}"] [aria-colindex="${c + 2}"]`,
  )
  if (!el) throw new Error(`cell ${r},${c} が無い`)
  return el
}
const rowHeader = (r: number) => {
  const el = document.querySelector<HTMLElement>(`[data-pane="left"].ssg-body-row[data-row-index="${r}"] [role="rowheader"]`)
  if (!el) throw new Error(`rowheader ${r} が無い`)
  return el
}
const header = (name: string) => screen.getByRole('columnheader', { name: new RegExp(`^${name}`) })
const selectedTexts = () =>
  [...document.querySelectorAll('[data-pane="center"] [role="gridcell"][aria-selected="true"]')].map((e) => e.textContent)
// 下部バー(既定のバー)の文字
const bottomBar = () => document.querySelector('.ssg-bar--bottom')?.textContent ?? ''

beforeAll(() => {
  installJsdomLayoutStubs()
})
afterEach(() => {
  cleanup()
})

describe('範囲を足す', () => {
  it('Ctrl を押しながらセルを押すと範囲が足される', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(cell(2, 3))
    await user.keyboard('{/Control}')

    const ranges = ref.current!.getSelectionRanges()
    expect(ranges).toHaveLength(2)
    expect(ranges[0]).toEqual({ type: 'cell', range: { start: { row: 0, col: 1 }, end: { row: 0, col: 1 } } })
    expect(ref.current!.getSelection()).toEqual(ranges[1])
    expect(selectedTexts()).toEqual(['10', '2'])
    // 前に足した範囲の枠には --extra
    expect(document.querySelectorAll('.ssg-selection-overlay--extra')).toHaveLength(1)
    expect(bottomBar()).toContain('範囲 B1, D3')
    expect(bottomBar()).toContain('合計:12')
  })

  it('Ctrl を押しながら列見出しを押すと列の範囲が足される(ガイドのデモと同じ)', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(header('4 月'))
    await user.keyboard('{Control>}')
    await user.click(header('6 月'))
    await user.keyboard('{/Control}')
    expect(ref.current!.getSelectionRanges()).toEqual([
      { type: 'col', startCol: 1, endCol: 1 },
      { type: 'col', startCol: 3, endCol: 3 },
    ])
    expect(bottomBar()).toContain('範囲 B:B, D:D')
    // 列見出しには aria-selected が付かない(アクセシビリティの表のとおり)。セルで確かめる
    expect(header('4 月').getAttribute('aria-selected')).toBeNull()
    const selectedKeys = new Set(
      [...document.querySelectorAll('[data-pane="center"] [role="gridcell"][aria-selected="true"]')].map((e) => e.getAttribute('data-ssg-col-key')),
    )
    expect([...selectedKeys]).toEqual(['apr', 'jun'])
    expect(document.querySelectorAll('[data-pane="center"] [role="gridcell"][aria-selected="true"]')).toHaveLength(12)
  })

  it('Ctrl を押しながら行番号を押すと行の範囲が足される', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(rowHeader(0))
    await user.keyboard('{Control>}')
    await user.click(rowHeader(3))
    await user.keyboard('{/Control}')
    expect(ref.current!.getSelectionRanges()).toEqual([
      { type: 'row', startRow: 0, endRow: 0 },
      { type: 'row', startRow: 3, endRow: 3 },
    ])
    expect(ref.current!.getSelectedRows().map((r) => r.id)).toEqual([1, 4])
  })

  it('選んだ範囲の上で Ctrl+クリックすると、外すのではなくもう 1 つ足す', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Shift>}')
    await user.click(cell(2, 2))
    await user.keyboard('{/Shift}{Control>}')
    await user.click(cell(1, 1))
    await user.keyboard('{/Control}')
    expect(ref.current!.getSelectionRanges()).toHaveLength(2)
  })

  it('Shift+クリックは最後の範囲だけを広げる', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(cell(0, 0))
    await user.keyboard('{Control>}')
    await user.click(cell(2, 2))
    await user.keyboard('{/Control}{Shift>}')
    await user.click(cell(4, 3))
    await user.keyboard('{/Shift}')
    const ranges = ref.current!.getSelectionRanges()
    expect(ranges).toHaveLength(2)
    expect(ranges[1]).toEqual({ type: 'cell', range: { start: { row: 2, col: 2 }, end: { row: 4, col: 3 } } })
  })

  it('普通のクリック・Esc で足した範囲が外れる', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(cell(2, 3))
    await user.keyboard('{/Control}')
    await user.click(cell(5, 0))
    expect(ref.current!.getSelectionRanges()).toHaveLength(1)
    await user.keyboard('{Control>}')
    await user.click(cell(1, 1))
    await user.keyboard('{/Control}{Escape}')
    expect(ref.current!.getSelectionRanges()).toEqual([])
  })

  it('Ctrl を押しながら引く(ガイドの「範囲選択」のとおり jsdom では座標が無い)', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    await user.click(cell(0, 0))
    await user.keyboard('{Control>}')
    await user.pointer([{ keys: '[MouseLeft>]', target: cell(2, 1) }, { target: cell(4, 3) }, { keys: '[/MouseLeft]' }])
    await user.keyboard('{/Control}')
    // 引いた範囲がどうなるかを記録するだけ(座標が無いので正しくならない)
    console.log('Ctrl+drag in jsdom ->', JSON.stringify(ref.current!.getSelectionRanges()))
    expect(ref.current!.getSelectionRanges().length).toBeGreaterThanOrEqual(1)
  })
})

describe('すべての範囲に効く操作', () => {
  it('Delete はすべての範囲を空にし、元に戻す 1 回で値と範囲が戻る', async () => {
    const user = userEvent.setup()
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    const onRows = vi.fn()
    render(<Sales gridRef={ref} onRows={onRows} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(cell(2, 3))
    await user.keyboard('{/Control}{Delete}')
    expect(onRows).toHaveBeenCalledTimes(1)
    const next: Row[] = onRows.mock.calls[0][0]
    expect(next[0].apr).toBeNull()
    expect(next[2].jun).toBeNull()
    expect(next[1]).toEqual(initialRows()[1])
    await user.keyboard('{Control>}z{/Control}')
    expect(cell(0, 1).textContent).toBe('10')
    expect(cell(2, 3).textContent).toBe('2')
    expect(ref.current!.getSelectionRanges()).toHaveLength(2)
  })

  it('1 つのセルの貼り付けはすべての範囲を埋める(書けないセルは飛ばす)', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    render(<Sales onRows={onRows} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(header('6 月'))
    await user.click(cell(5, 4)) // 書けない列(code)
    await user.keyboard('{/Control}')
    await user.paste('7')
    expect(onRows).toHaveBeenCalledTimes(1)
    const next: Row[] = onRows.mock.calls[0][0]
    expect(next[0].apr).toBe(7)
    expect(next.map((r) => r.jun)).toEqual([7, 7, 7, 7, 7, 7])
    expect(next[5].code).toBe('C6')
  })

  it('2 つ以上のセルの貼り付けは案内だけで何もしない', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    render(<Sales onRows={onRows} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(cell(2, 3))
    await user.keyboard('{/Control}')
    await user.paste('1\t2')
    expect(onRows).not.toHaveBeenCalled()
    expect(await screen.findByText('複数の範囲には 1 つのセルだけ貼り付けられます')).toBeTruthy()
  })

  it('行のそろう 2 つの列はコピーで 1 つの表になる', async () => {
    const user = userEvent.setup()
    render(<Sales />)
    await user.click(header('4 月'))
    await user.keyboard('{Control>}')
    await user.click(header('6 月'))
    await user.keyboard('c{/Control}')
    await waitFor(async () => expect(await navigator.clipboard.readText()).not.toBe(''))
    expect(await navigator.clipboard.readText()).toBe('10\t0\n20\t1\n30\t2\n40\t3\n50\t4\n60\t5')
  })

  it('行も列もそろわない範囲のコピーは案内を出して何もコピーしない', async () => {
    const user = userEvent.setup()
    render(<Sales />)
    await navigator.clipboard.writeText('前の中身')
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(cell(2, 3))
    await user.keyboard('c{/Control}')
    const notice = await screen.findByText('複数の範囲ではコピーできません')
    expect(notice.getAttribute('role')).toBe('status')
    expect(await navigator.clipboard.readText()).toBe('前の中身')
  })

  it('切り取りは案内だけ', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    render(<Sales onRows={onRows} />)
    await user.click(header('4 月'))
    await user.keyboard('{Control>}')
    await user.click(header('6 月'))
    await user.keyboard('x{/Control}')
    expect(await screen.findByText('複数の範囲では切り取りできません')).toBeTruthy()
    await user.click(cell(0, 0))
    await user.paste('Z')
    // 切り取りが起きていないので、元の列は残る
    const next: Row[] = onRows.mock.calls.at(-1)![0]
    expect(next[0].apr).toBe(10)
  })
})

describe('右クリックの標準の項目', () => {
  it('範囲の中で開くと params.selectionRanges にすべての範囲・「内容を消す」はすべての範囲', async () => {
    const user = userEvent.setup()
    const onRows = vi.fn()
    let seen: number | undefined
    render(
      <Sales
        onRows={onRows}
        enableContextMenu="standard"
        // params.selectionRanges も省略可の型
        onContextMenuOpen={(params) => {
          seen = params.selectionRanges?.length
        }}
      />,
    )
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(cell(3, 2))
    await user.keyboard('{/Control}')
    await user.pointer({ keys: '[MouseRight]', target: cell(0, 1) })
    expect(seen).toBe(2)
    await user.click(screen.getByRole('menuitem', { name: '内容を消す' }))
    const next: Row[] = onRows.mock.calls.at(-1)![0]
    expect(next[0].apr).toBeNull()
    expect(next[3].may).toBeNull()
  })
})

describe('コードから読む・選ぶ(型の書き心地)', () => {
  it('getSelectionRanges の戻りを selectRanges へそのまま渡せる', async () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>()
    render(<Sales gridRef={ref} />)
    const g = ref.current!
    const wanted: NonNullable<GridSelection>[] = [
      { type: 'col', startCol: 1, endCol: 1 },
      { type: 'cell', range: { start: { row: 4, col: 2 }, end: { row: 5, col: 3 } } },
    ]
    await vi.waitFor(() => g.selectRanges(wanted))
    const saved = g.getSelectionRanges()
    expect(saved).toEqual(wanted)
    g.clearSelection()
    expect(g.getSelectionRanges()).toEqual([])
    g.selectRanges(saved)
    expect(g.getSelectionRanges()).toEqual(wanted)
    expect(g.getActiveCell()).toEqual({ row: 4, col: 2 })
    // 範囲ごとの中身
    expect(g.getExportData({ scope: 'selection', rangeIndex: 0 }).rows).toHaveLength(6)
    expect(g.getExportData({ scope: 'selection', rangeIndex: 1 }).rows).toHaveLength(2)
    // API_REFERENCE は「onStateChange の selection」「今までどおり selection だけ」と書くが、GridState に selection は無い
    expect('selection' in g.getState()).toBe(false)
  })

  it('自前の下部バーの ctx.selectionRanges', async () => {
    const user = userEvent.setup()
    const describe = (r: NonNullable<GridSelection>) =>
      r.type === 'cell' ? `${r.range.start.row}:${r.range.start.col}` : r.type === 'row' ? `行${r.startRow}` : `列${r.startCol}`
    const renderBottomBar = (ctx: SpreadsheetGridSlotContext<Row>) => (
      // ctx.selectionRanges は省略可の型なので ?? [] が要る
      <div data-testid="bar">{(ctx.selectionRanges ?? []).map(describe).join(' / ')}</div>
    )
    render(<Sales renderBottomBar={renderBottomBar} />)
    await user.click(cell(0, 1))
    await user.keyboard('{Control>}')
    await user.click(rowHeader(3))
    await user.keyboard('{/Control}')
    expect(within(screen.getByTestId('bar')).getByText('0:1 / 行3')).toBeTruthy()
  })
})
