// @vitest-environment jsdom
// 詳細フィルターと印刷のテスト(ガイド「テスト(jsdom)」「詳細フィルター」「印刷」のとおりに書いたもの)
import { act, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { preloadGridPopups, type GridAdvancedFilter, type GridFilterState, type GridPrintResult, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing'
import { createOrders, type Order } from './data'
import { OrdersAdvanced } from './OrdersAdvanced'

const rows = createOrders(40)
const centerRows = (c: HTMLElement) => c.querySelectorAll('[data-pane="center"].ssg-body-row:not(.ssg-total-row)')

beforeAll(async () => {
  installJsdomLayoutStubs({ width: 3000, height: 4000 })
  await preloadGridPopups()
})

function setup() {
  const onFiltersChange = vi.fn<(f: GridFilterState) => void>()
  const onPrinted = vi.fn<(r: GridPrintResult) => void>()
  const gridRef: { current: SpreadsheetGridHandle<Order> | null } = { current: null }
  const user = userEvent.setup()
  const view = render(<OrdersAdvanced initialRows={rows} onFiltersChange={onFiltersChange} onPrinted={onPrinted} gridRef={gridRef} />)
  return { user, onFiltersChange, onPrinted, gridRef, ...view }
}

describe('詳細フィルター', () => {
  it('組み立てて「適用」で絞る(適用までは表は変わらない)', async () => {
    const { user, container, onFiltersChange } = setup()
    expect(centerRows(container)).toHaveLength(40)
    await user.click(screen.getByRole('button', { name: '詳細フィルター' }))
    const panel = await screen.findByRole('dialog', { name: 'ツールパネル' })
    await user.click(within(panel).getByRole('button', { name: '+ 条件' }))
    const row1 = within(panel).getByRole('group', { name: '条件 1' })
    await user.selectOptions(within(row1).getByRole('combobox', { name: '列' }), '地域')
    await user.click(within(row1).getByRole('button', { name: '関東' }))
    await user.click(within(panel).getByRole('button', { name: '+ 条件' }))
    const row2 = within(panel).getByRole('group', { name: '条件 2' })
    await user.selectOptions(within(row2).getByRole('combobox', { name: '列' }), '金額')
    await user.selectOptions(within(row2).getByRole('combobox', { name: '条件' }), '以上')
    await user.type(within(row2).getByRole('textbox', { name: '値' }), '300000')
    await user.selectOptions(within(panel).getByRole('combobox', { name: /の条件に合う行/ }), 'いずれか')
    // 適用まで表は変わらない
    expect(centerRows(container)).toHaveLength(40)
    expect(onFiltersChange).not.toHaveBeenCalled()
    expect(within(panel).getByText('適用していない変更があります')).toBeTruthy()
    await user.click(within(panel).getByRole('button', { name: '適用' }))
    const expected = rows.filter((r) => r.area === '関東' || (r.amount !== null && r.amount >= 300000))
    await waitFor(() => expect(centerRows(container)).toHaveLength(expected.length))
    expect(onFiltersChange).toHaveBeenCalledTimes(1)
    const adv = onFiltersChange.mock.calls[0]![0].advancedFilter
    expect(adv?.join).toBe('or')
    expect(adv?.items).toHaveLength(2)
    // チップ
    expect(screen.getByRole('button', { name: '詳細フィルターを外す' })).toBeTruthy()
    expect(container.querySelector('.ssg-filter-chip-bar')?.textContent).toContain('地域: "関東" または 金額: 300,000 以上')
  })

  it('applyState で入れた条件がチップと表に出る / columnFilters だけで外れる', async () => {
    const { container, gridRef, onFiltersChange } = setup()
    const filter: GridAdvancedFilter = {
      join: 'and',
      items: [
        { columnKey: 'status', filter: { kind: 'set', mode: 'include', values: ['取消'] }, not: true },
        { join: 'or', items: [{ columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['関東'] } }, { columnKey: 'qty', filter: { kind: 'number', raw: '100 以上', parsed: { mode: 'comparison', operator: '>=', value: 100 } } }] },
      ],
    }
    act(() => gridRef.current!.applyState({ filters: { advancedFilter: filter } }))
    const expected = rows.filter((r) => r.status !== '取消' && (r.area === '関東' || (r.qty !== null && r.qty >= 100)))
    await waitFor(() => expect(centerRows(container)).toHaveLength(expected.length))
    expect(onFiltersChange).toHaveBeenCalledTimes(1)
    expect(gridRef.current!.getState().filters.advancedFilter).toEqual(filter)
    expect(container.querySelector('.ssg-filter-chip-bar')?.textContent).toMatch(/詳細/)
    act(() => gridRef.current!.applyState({ filters: { columnFilters: {} } }))
    await waitFor(() => expect(centerRows(container)).toHaveLength(40))
    expect(gridRef.current!.getState().filters.advancedFilter).toBeUndefined()
  })
})

describe('印刷', () => {
  it('jsdom で print() は何を返すか', async () => {
    const { gridRef } = setup()
    const errors = vi.spyOn(console, 'error').mockImplementation(() => {})
    let result: GridPrintResult | undefined
    await act(async () => {
      result = await gridRef.current!.print()
    })
    console.log('jsdom print() =', JSON.stringify(result), 'console.error =', errors.mock.calls.map((c) => String(c[0]).slice(0, 120)))
    expect(result?.rowCount).toBe(40)
    errors.mockRestore()
  })

  it('印刷のページの HTML を読む(iframe の contentWindow の print を差し替える)', async () => {
    const { gridRef, container } = setup()
    const printed: string[] = []
    const desc = Object.getOwnPropertyDescriptor(HTMLIFrameElement.prototype, 'contentWindow')!
    const spy = vi.spyOn(HTMLIFrameElement.prototype, 'contentWindow', 'get').mockImplementation(function (this: HTMLIFrameElement) {
      const w = desc.get!.call(this) as Window | null
      if (w) w.print = () => { printed.push(w.document.documentElement.outerHTML); w.dispatchEvent(new Event('afterprint')) }
      return w
    })
    act(() => gridRef.current!.applyState({ filters: { advancedFilter: { join: 'and', items: [{ columnKey: 'area', filter: { kind: 'set', mode: 'include', values: ['関東'] } }] } } }))
    const kanto = rows.filter((r) => r.area === '関東').length
    await waitFor(() => expect(centerRows(container)).toHaveLength(kanto))
    let result: GridPrintResult | undefined
    await act(async () => {
      result = await gridRef.current!.print({ title: '受注台帳' })
    })
    spy.mockRestore()
    expect(result).toEqual({ status: 'opened', rowCount: kanto })
    expect(printed).toHaveLength(1)
    const doc = new DOMParser().parseFromString(printed[0]!, 'text/html')
    expect(doc.querySelector('.ssg-print-title')?.textContent).toBe('受注台帳')
    expect(doc.querySelector('.ssg-print-summary')?.textContent).toContain('詳細: 地域: "関東"')
    expect(doc.querySelectorAll('.ssg-print-table tbody tr').length).toBe(kanto + 1) // 合計行
  })

  it('表の中の Ctrl+P(printShortcut)で印刷する', async () => {
    const { user, container, onPrinted, gridRef } = setup()
    const print = vi.spyOn(gridRef.current!, 'print')
    const cell = centerRows(container)[0]!.querySelector<HTMLElement>('[role="gridcell"]')!
    await user.click(cell)
    await user.keyboard('{Control>}p{/Control}')
    await new Promise((r) => setTimeout(r, 300))
    console.log('Ctrl+P: handle.print spy calls =', print.mock.calls.length, ' onPrinted =', onPrinted.mock.calls.length, ' iframes =', document.querySelectorAll('iframe').length)
  })
})
