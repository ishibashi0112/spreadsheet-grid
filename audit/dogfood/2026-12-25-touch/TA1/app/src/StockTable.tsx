import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType, type Ref } from 'react'
import { ActionIcon, Button, Group, Modal, Text, TextInput, useComputedColorScheme } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import type {
  GridCellNote,
  GridColumn,
  GridContextMenuEntry,
  GridContextMenuParams,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid'
import { SHELVES, createStock, makeRows, type Stock } from './data'

export type GridComponent = ComponentType<SpreadsheetGridProps<Stock> & { ref?: Ref<SpreadsheetGridHandle<Stock>> }>

const params = new URLSearchParams(location.search)
const ROWS = Number(params.get('rows') ?? 300)
const ONE_COL = params.get('cols') === '1'
const BARS = params.get('bars') === '1'
const READ_ONLY = params.get('ro') === '1'

export type Hooks = {
  rows: () => Stock[]
  grid: () => SpreadsheetGridHandle<Stock> | null
  setRows: (update: (rows: Stock[]) => Stock[]) => void
  setTouch: (on: boolean) => void
  setHidden: (on: boolean) => void
  setMounted: (on: boolean) => void
  setReadOnly: (on: boolean) => void
  log: string[]
  notes: () => GridCellNote[]
}
declare global {
  interface Window {
    app: Record<string, Hooks>
  }
}
window.app = {}

export function StockTable({ name, Grid, prefix }: { name: string; Grid: GridComponent; prefix: string }) {
  const scheme = useComputedColorScheme('light')
  const narrow = useMediaQuery('(max-width: 640px)', true, { getInitialValueInEffect: false })
  const gridRef = useRef<SpreadsheetGridHandle<Stock>>(null)
  const [rows, setRows] = useState<Stock[]>(() => makeRows(ROWS, prefix))
  const [notes, setNotes] = useState<GridCellNote[]>([])
  const [unsaved, setUnsaved] = useState(0)
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [touch, setTouch] = useState(params.get('touch') !== '0')
  const [hidden, setHidden] = useState(false)
  const [mounted, setMounted] = useState(true)
  const [readOnly, setReadOnly] = useState(READ_ONLY)
  const [detail, setDetail] = useState<Stock | null>(null)

  // 確かめの台本から触る口(アプリの機能ではない)
  const latest = useRef({ rows, notes })
  const log = useRef<string[]>([])
  useEffect(() => {
    latest.current = { rows, notes }
  })
  useEffect(() => {
    window.app[name] = {
      rows: () => latest.current.rows,
      grid: () => gridRef.current,
      setRows: (update) => setRows(update),
      setTouch,
      setHidden,
      setMounted,
      setReadOnly,
      log: log.current,
      notes: () => latest.current.notes,
    }
  }, [name])

  const columns = useMemo<GridColumn<Stock>[]>(() => {
    const all: GridColumn<Stock>[] = [
      { key: 'code', title: '品番', width: narrow ? 84 : 120, pinned: 'left', editable: false, filterType: 'text' },
      { key: 'name', title: '品名', width: 150, filterType: 'text' },
      { key: 'shelf', title: '棚', width: 80, filterType: 'set', editor: { type: 'select', options: SHELVES.map((s) => ({ value: s, label: s })) } },
      { key: 'stock', title: '在庫数', width: 80, align: 'right', filterType: 'number', aggFunc: 'sum', editor: { type: 'number', min: 0, integer: true } },
      { key: 'counted', title: '数えた数', width: 90, align: 'right', filterType: 'number', aggFunc: 'sum', editor: { type: 'number', min: 0, integer: true } },
      {
        key: 'diff',
        title: '差',
        width: 64,
        align: 'right',
        editable: false,
        aggFunc: 'sum',
        getValue: (row) => (row.counted === null ? null : row.counted - row.stock),
        cellClassName: ({ value }) => (typeof value === 'number' && value !== 0 ? 'diff-bad' : undefined),
      },
      { key: 'checked', title: '確認', width: 64, align: 'center', editor: { type: 'checkbox' } },
      { key: 'date', title: '確認日', width: 120, filterType: 'dateSet', editor: { type: 'date' } },
      { key: 'memo', title: 'メモ', width: 180, autoHeight: true, wordBreak: 'break-word' },
    ]
    return ONE_COL ? all.slice(4, 5).map((c) => ({ ...c })) : all
  }, [narrow])

  const menu = useCallback((p: GridContextMenuParams<Stock>): readonly GridContextMenuEntry[] => {
    const target = p.target.type === 'cell' ? p.target.row : null
    return [
      ...p.defaultItems,
      { kind: 'separator' },
      {
        label: '数えた数に在庫数を入れる',
        onSelect: () => {
          const picked = p.isTargetSelected ? (gridRef.current?.getSelectedRows() ?? []) : []
          const keys = new Set(picked.map((row) => row.id))
          if (target) keys.add(target.id)
          gridRef.current?.applyRows((prev) => prev.map((row) => (keys.has(row.id) ? { ...row, counted: row.stock } : row)))
        },
      },
      { label: '品物の詳細を開く', disabled: target === null, onSelect: () => target && setDetail(target) },
    ]
  }, [])

  const save = async () => {
    const grid = gridRef.current
    if (!grid) return
    const changes = grid.getChanges()
    setSaving(true)
    await new Promise((resolve) => setTimeout(resolve, 300))
    grid.markChangesSaved(changes)
    setSaving(false)
    setMessage(`${changes.rows.length} 行を保存しました`)
  }

  return (
    <div className="screen" style={hidden ? { display: 'none' } : undefined}>
      <Group px="xs" py={4} gap="xs" wrap="nowrap">
        <TextInput size="xs" placeholder="作業者" aria-label="作業者" style={{ flex: 1 }} />
        <Button size="xs" variant="light" onClick={() => gridRef.current?.openFind()}>
          さがす
        </Button>
        <Button size="xs" variant="default" onClick={() => gridRef.current?.openFilterManager()}>
          絞り込み
        </Button>
      </Group>
      <div className="grid-area">
        {mounted && (
          <Grid
            ref={gridRef}
            rows={rows}
            onRowsChange={setRows}
            columns={columns}
            rowKeyGetter={(row) => row.id}
            createRow={createStock}
            height="100%"
            theme={scheme}
            readOnly={readOnly}
            touch={touch}
            fillHandle
            enableContextMenu="standard"
            getContextMenuItems={menu}
            cellNotes={notes}
            onCellNotesChange={(next) => setNotes(next)}
            trackChanges
            onChangesChange={({ cellCount }) => setUnsaved(cellCount)}
            totalRow
            autoHeight
            find
            showTopBar={BARS || !narrow}
            showBottomBar={BARS || !narrow}
            onCellClick={(e) => log.current.push(`click:${e.rowKey}/${e.columnKey}`)}
            onContextMenuOpen={(e) => log.current.push(`menu:${e.target.type}/${e.target.rowKey}`)}
          />
        )}
      </div>
      <div className="action-bar">
        <Text size="xs" style={{ flex: 1 }} data-testid="message">
          {unsaved > 0 ? `未保存 ${unsaved} セル` : message || '未保存なし'}
        </Text>
        <ActionIcon variant="default" size="lg" aria-label="元に戻す" onClick={() => gridRef.current?.undo()}>
          ↶
        </ActionIcon>
        <Button size="sm" loading={saving} disabled={unsaved === 0} onClick={save} data-testid="save">
          保存
        </Button>
      </div>
      <Modal opened={detail !== null} onClose={() => setDetail(null)} title={detail?.name ?? ''} centered>
        <Text>棚: {detail?.shelf}</Text>
        <Text>在庫数: {detail?.stock}</Text>
      </Modal>
    </div>
  )
}
