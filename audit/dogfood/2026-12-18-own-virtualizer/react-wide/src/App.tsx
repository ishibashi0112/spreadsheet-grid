import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid'
import { buildColumns, buildRows, buildSmall, colKey, columnGroups, type Row, type SmallRow } from './data'

const rowKey = (row: Row) => row.id
const smallRowKey = (row: SmallRow) => row.id
const HIDE_RANGE = new Set(Array.from({ length: 21 }, (_, k) => colKey(20 + k)))

declare global {
  interface Window {
    __grid?: SpreadsheetGridHandle<Row> | null
    __small?: SpreadsheetGridHandle<SmallRow> | null
    __appInfo?: () => { columns: { key: string; visible: boolean; width: number; pinned?: string; rowGroup?: boolean }[] }
  }
}

export function App() {
  const [rows, setRows] = useState<Row[]>(buildRows)
  const [columns, setColumns] = useState<GridColumn<Row>[]>(buildColumns)
  const [sidebar, setSidebar] = useState(true)
  const [tab, setTab] = useState<'grid' | 'other'>('grid')
  const [rangeHidden, setRangeHidden] = useState(false)
  const gridRef = useRef<SpreadsheetGridHandle<Row>>(null)
  const smallRef = useRef<SpreadsheetGridHandle<SmallRow>>(null)
  const dialogRef = useRef<HTMLDialogElement>(null)
  const small = useMemo(buildSmall, [])
  const [smallRows, setSmallRows] = useState(small.rows)

  const grouped = columns.some((c) => c.key === 'dept' && c.rowGroup)

  useEffect(() => {
    window.__grid = gridRef.current
    window.__small = smallRef.current
    window.__appInfo = () => ({
      columns: columns.map((c) => ({
        key: c.key,
        visible: c.visible !== false,
        width: c.width,
        pinned: c.pinned,
        rowGroup: c.rowGroup,
      })),
    })
  })

  const toggleGroup = useCallback(() => {
    setColumns((prev) => prev.map((c) => (c.key === 'dept' ? { ...c, rowGroup: !c.rowGroup } : c)))
  }, [])

  const toggleRange = useCallback(() => {
    const next = !rangeHidden
    setRangeHidden(next)
    setColumns((prev) => prev.map((c) => (HIDE_RANGE.has(c.key) ? { ...c, visible: !next } : c)))
  }, [rangeHidden])

  // 中央の 5 列目(c005)を中央の末尾(右固定の前)へ動かす / 戻す
  const moveColumn = useCallback(() => {
    setColumns((prev) => {
      const idx = prev.findIndex((c) => c.key === 'c005')
      const col = prev[idx]
      const rest = prev.filter((c) => c.key !== 'c005')
      const statusIdx = rest.findIndex((c) => c.key === 'status')
      if (idx < statusIdx - 3) {
        rest.splice(statusIdx, 0, col)
      } else {
        const at = rest.findIndex((c) => c.key === 'c004') + 1
        rest.splice(at, 0, col)
      }
      return rest
    })
  }, [])

  const widenSome = useCallback(() => {
    setColumns((prev) => prev.map((c, i) => (i % 9 === 4 && !c.pinned ? { ...c, width: c.width + 90 } : c)))
  }, [])

  // 端の形: 1 列だけ画面より広い列 / 中央を 3 列だけに / 左に多くを固定 / すべてを細く
  const toggleWide = useCallback(() => {
    setColumns((prev) => {
      const on = prev.some((c) => c.key === 'c060' && c.width === 3000)
      return prev.map((c) => {
        if (c.key === 'c060') return { ...c, width: on ? 160 : 3000 }
        if (c.key === 'c061') return { ...c, width: on ? 64 : 24 }
        return c
      })
    })
  }, [])
  const toggleFew = useCallback(() => {
    setColumns((prev) => {
      const keep = new Set(['id', 'name', 'dept', 'c010', 'c050', 'status'])
      const on = prev.some((c) => c.key === 'c003' && c.visible === false)
      return prev.map((c) => (keep.has(c.key) ? c : { ...c, visible: on ? true : false }))
    })
  }, [])
  const togglePinMany = useCallback(() => {
    setColumns((prev) => {
      const keys = new Set(['c003', 'c004', 'c005', 'c006', 'c007', 'c008', 'c009', 'c010', 'c011'])
      const on = prev.some((c) => c.key === 'c003' && c.pinned === 'left')
      return prev.map((c) => (keys.has(c.key) ? { ...c, pinned: on ? undefined : 'left' } : c))
    })
  }, [])
  const savedWidths = useRef(new Map<string, number>())
  const toggleNarrow = useCallback(() => {
    setColumns((prev) => {
      const saved = savedWidths.current
      const on = saved.size > 0
      const next = prev.map((c) => {
        if (c.pinned || c.flex) return c
        if (on) return { ...c, width: saved.get(c.key) ?? c.width }
        saved.set(c.key, c.width)
        return { ...c, width: 40 }
      })
      if (on) saved.clear()
      return next
    })
  }, [])

  const openDialog = useCallback(() => {
    dialogRef.current?.showModal()
  }, [])
  const closeDialog = useCallback(() => {
    dialogRef.current?.close()
  }, [])

  return (
    <div className="layout">
      <div className="toolbar">
        <strong style={{ marginRight: 8 }}>在庫と売上(120 列 × 5,000 行)</strong>
        <button data-testid="toggle-sidebar" aria-pressed={sidebar} onClick={() => setSidebar((s) => !s)}>
          サイドバー
        </button>
        <button data-testid="toggle-group" aria-pressed={grouped} onClick={toggleGroup}>
          部署でグループ化
        </button>
        <button data-testid="toggle-range" aria-pressed={rangeHidden} onClick={toggleRange}>
          c020〜c040 を隠す
        </button>
        <button data-testid="move-col" onClick={moveColumn}>
          c005 を末尾へ / 戻す
        </button>
        <button data-testid="widen" onClick={widenSome}>
          いくつかの列を広げる
        </button>
        <button data-testid="wide-col" onClick={toggleWide}>
          c060 を 3000px
        </button>
        <button data-testid="few-cols" onClick={toggleFew}>
          中央を 3 列だけ
        </button>
        <button data-testid="pin-many" onClick={togglePinMany}>
          c003〜c011 を左に固定
        </button>
        <button data-testid="narrow-all" onClick={toggleNarrow}>
          すべて 40px
        </button>
        <button data-testid="open-dialog" onClick={openDialog}>
          明細のダイアログ
        </button>
        <span className="spacer" />
      </div>
      <div className="body">
        {sidebar && (
          <aside className="sidebar" data-testid="sidebar">
            <h2>絞り込みのメモ</h2>
            <p>品目は 3,000 種類あります。列メニューの「フィルター…」から値の一覧で選べます。</p>
            <p>列の表示は列メニューの「列の表示」から。</p>
          </aside>
        )}
        <div className="main">
          <div className="tabs" role="tablist">
            <button role="tab" data-testid="tab-grid" aria-selected={tab === 'grid'} onClick={() => setTab('grid')}>
              一覧
            </button>
            <button role="tab" data-testid="tab-other" aria-selected={tab === 'other'} onClick={() => setTab('other')}>
              集計メモ
            </button>
          </div>
          <div className={tab === 'grid' ? 'panel' : 'panel hidden'} data-testid="grid-panel">
            <SpreadsheetGrid<Row>
              ref={gridRef}
              rows={rows}
              onRowsChange={setRows}
              columns={columns}
              onColumnsChange={setColumns}
              columnGroups={columnGroups}
              rowKeyGetter={rowKey}
              height="100%"
              ariaLabel="在庫と売上"
              enableContextMenu="standard"
            />
          </div>
          {tab === 'other' && (
            <div className="panel other" data-testid="other-panel">
              集計メモのタブです(表は隠れたまま残っています)。
            </div>
          )}
        </div>
      </div>
      <dialog ref={dialogRef} data-testid="dialog">
        <header>
          <strong>明細(40 列 × 200 行)</strong>
          <button data-testid="close-dialog" onClick={closeDialog}>
            閉じる
          </button>
        </header>
        <div className="dlg-body">
          {/* ダイアログを閉じている間(display: none)も表は置いたまま */}
          <SpreadsheetGrid<SmallRow>
            ref={smallRef}
            rows={smallRows}
            onRowsChange={setSmallRows}
            columns={small.columns}
            rowKeyGetter={smallRowKey}
            height={300}
            ariaLabel="明細"
          />
        </div>
      </dialog>
    </div>
  )
}