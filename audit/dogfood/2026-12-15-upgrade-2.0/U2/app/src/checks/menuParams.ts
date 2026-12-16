// テストで右クリックメニューの params を自分で作る(1.x の書き方)
import type { GridContextMenuParams, GridColumn } from '@ishibashi0112/spreadsheet-grid-solid'
import type { Inspection } from '../data'
import { columns } from '../columns'

const column: GridColumn<Inspection> = columns[1]
export const params: GridContextMenuParams<Inspection> = {
  target: { type: 'cell', rowIndex: 0, colIndex: 1, rowKey: 1, row: { id: 1 } as Inspection, column, value: 'x' },
  clientX: 10,
  clientY: 20,
  selection: null,
  activeCell: null,
  isTargetSelected: false,
  // 2.0: 必須になった 3 つ(手引きの「型」)
  revertItems: [],
  defaultItems: [],
  selectionRanges: [],
}
// 読むコードの ?? [](1.x)
export const count = (p: GridContextMenuParams<Inspection>) => (p.revertItems ?? []).length + (p.defaultItems ?? []).length + (p.selectionRanges ?? []).length

// 行の型を受ける自作の汎用の関数(1.x の書き方)
export function makeTextColumn<T extends object>(key: string, title: string): GridColumn<T> {
  return { key, title, width: 120, editable: true, filterType: 'text' }
}
