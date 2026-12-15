// 利用者の自作の部品と関数(行の型を受ける)。1.21.1 の書き方。
import type { ReactNode } from 'react'
import {
  SpreadsheetGrid,
  type GridColumn,
  type GridContextMenuEntry,
  type GridContextMenuParams,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid'

// 列の定義を作る関数(行の型 T を受ける)
export function textColumn<T extends object>(key: string, title: string, width = 120): GridColumn<T> {
  return { key, title, width, editable: true, filterType: 'text' }
}

export function dateColumn<T extends object>(key: string, title: string): GridColumn<T> {
  return { key, title, width: 120, editable: true, editor: { type: 'date' }, filterType: 'dateSet' }
}

// 列の一覧から key だけ取り出す汎用の関数
export function columnKeys<T extends object>(columns: readonly GridColumn<T>[]): string[] {
  return columns.map((c) => c.key)
}

// ハンドルを受ける汎用の関数
export function activeRowKey<T extends object>(handle: SpreadsheetGridHandle<T> | null): string | null {
  const cell = handle?.getActiveCell()
  if (!cell) return null
  const key = handle?.getRowKey(cell.row)
  return key == null ? null : String(key)
}

// グリッドを包む部品(1.x でもグリッドへ渡すために T extends object が要った)
export function Framed<T extends object>(props: SpreadsheetGridProps<T> & { caption: ReactNode }) {
  const { caption, ...rest } = props
  return (
    <section className="framed">
      <div className="caption">{caption}</div>
      <SpreadsheetGrid<T> {...rest} />
    </section>
  )
}

// 右クリックメニューの項目を作る関数(テストで params を自作して呼ぶ)
export function buildMenuItems<T extends object>(
  params: GridContextMenuParams<T>,
  actions: { exportSelection: () => void; copyValue: (v: unknown) => void },
): GridContextMenuEntry[] {
  const items: GridContextMenuEntry[] = [...(params.revertItems ?? [])]
  if (params.isTargetSelected) {
    items.push({ id: 'export-sel', label: '選択範囲を CSV 出力', onSelect: actions.exportSelection })
  } else {
    const t = params.target
    const value = t.type === 'cell' ? t.value : null
    items.push({ id: 'copy-one', label: 'このセルだけコピー', onSelect: () => actions.copyValue(value) })
  }
  const defaults = params.defaultItems ?? []
  if (defaults.length > 0) items.push({ kind: 'separator' }, ...defaults)
  return items
}
