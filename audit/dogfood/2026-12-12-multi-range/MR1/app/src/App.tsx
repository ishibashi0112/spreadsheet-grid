import { useCallback, useRef, useState } from 'react'
import {
  Badge,
  Button,
  Group,
  Modal,
  Text,
  useComputedColorScheme,
  useMantineColorScheme,
} from '@mantine/core'
import {
  SpreadsheetGrid,
  type GridColumn,
  type SpreadsheetGridHandle,
  type SpreadsheetGridProps,
} from '@ishibashi0112/spreadsheet-grid'
import { createExpenses, type Expense } from './data'
import { expenseColumns } from './columns'
import { saveExpenses } from './fakeServer'

type LogEntry = { kind: 'rows'; at: number; diffs: { id: string; key: string; from: unknown; to: unknown }[]; lengthBefore: number; lengthAfter: number }

declare global {
  interface Window {
    __app?: {
      grid: () => SpreadsheetGridHandle<Expense> | null
      modalGrid: () => SpreadsheetGridHandle<DetailRow> | null
      rows: () => Expense[]
      detailRows: () => DetailRow[]
      log: LogEntry[]
      detailLog: LogEntry[]
      saveLog: string[]
    }
  }
}

const KEYS: (keyof Expense)[] = ['id', 'applicant', 'dept', 'date', 'account', 'amount', 'taxType', 'approved', 'note']

function diffRows<T extends Record<string, unknown>>(prev: T[], next: T[], keys: string[], idKey: string) {
  const prevById = new Map(prev.map((r) => [r[idKey] as string, r]))
  const diffs: { id: string; key: string; from: unknown; to: unknown }[] = []
  for (const row of next) {
    const before = prevById.get(row[idKey] as string)
    if (!before || before === row) continue
    for (const key of keys) {
      if (!Object.is(before[key], row[key])) diffs.push({ id: row[idKey] as string, key, from: before[key], to: row[key] })
    }
  }
  return diffs
}

// MantineProvider の内側で、実効のライト / ダークをグリッドへ渡す(ガイドのとおり)
function Grid<T extends object>(props: SpreadsheetGridProps<T>) {
  const scheme = useComputedColorScheme('light')
  return <SpreadsheetGrid {...props} theme={scheme} />
}

type DetailRow = { id: string; item: string; qty: number | null; price: number | null }
const detailColumns: GridColumn<DetailRow>[] = [
  { key: 'item', title: '品目', width: 160 },
  { key: 'qty', title: '数量', width: 80, align: 'right', editor: { type: 'number', min: 0 } },
  { key: 'price', title: '単価', width: 100, align: 'right', editor: { type: 'number', min: 0 } },
]
const ITEMS = ['ボールペン', 'ノート', 'USB メモリ', '付箋', 'ホッチキス', 'クリアファイル', '電池', 'マウス']

const log: LogEntry[] = []
const MULTI = new URLSearchParams(location.search).get('mr') !== '0'
const detailLog: LogEntry[] = []
const saveLog: string[] = []
const stateLog: unknown[] = []
;(window as unknown as { __stateLog: unknown[] }).__stateLog = stateLog

export function App() {
  const [rows, setRows] = useState<Expense[]>(() => createExpenses(5000))
  const [detailRows, setDetailRows] = useState<DetailRow[]>(() =>
    Array.from({ length: 12 }, (_, i) => ({ id: `D${i + 1}`, item: ITEMS[i % ITEMS.length]!, qty: (i % 5) + 1, price: 100 * ((i % 7) + 1) })),
  )
  const [unsaved, setUnsaved] = useState({ rowCount: 0, cellCount: 0 })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState('')
  const [modalOpen, setModalOpen] = useState(false)
  const gridRef = useRef<SpreadsheetGridHandle<Expense>>(null)
  const modalGridRef = useRef<SpreadsheetGridHandle<DetailRow>>(null)
  const rowsRef = useRef(rows)
  rowsRef.current = rows
  const detailRowsRef = useRef(detailRows)
  detailRowsRef.current = detailRows
  const { toggleColorScheme } = useMantineColorScheme()

  window.__app = {
    grid: () => gridRef.current,
    modalGrid: () => modalGridRef.current,
    rows: () => rowsRef.current,
    detailRows: () => detailRowsRef.current,
    log,
    detailLog,
    saveLog,
  }

  const handleRowsChange = useCallback((next: Expense[]) => {
    log.push({ kind: 'rows', at: performance.now(), diffs: diffRows(rowsRef.current as unknown as Record<string, unknown>[], next as unknown as Record<string, unknown>[], KEYS as string[], 'id'), lengthBefore: rowsRef.current.length, lengthAfter: next.length })
    setRows(next)
  }, [])

  const handleDetailRowsChange = useCallback((next: DetailRow[]) => {
    detailLog.push({ kind: 'rows', at: performance.now(), diffs: diffRows(detailRowsRef.current as unknown as Record<string, unknown>[], next as unknown as Record<string, unknown>[], ['item', 'qty', 'price'], 'id'), lengthBefore: detailRowsRef.current.length, lengthAfter: next.length })
    setDetailRows(next)
  }, [])

  const save = async () => {
    const grid = gridRef.current
    if (!grid) return
    if (grid.getInvalidCells().length > 0) {
      setMessage('入力エラーがあります')
      return
    }
    const changes = grid.getChanges()
    if (changes.rowCount === 0) {
      setMessage('保存する変更はありません')
      return
    }
    setSaving(true)
    setMessage('保存中…')
    try {
      await saveExpenses(changes.rows.map(({ rowKey, row, columnKeys }) => ({ id: String(rowKey), columnKeys, row })))
      grid.markChangesSaved(changes)
      setMessage(`${changes.rowCount} 件を保存しました`)
      saveLog.push(`ok:${changes.rowCount}`)
    } catch (error) {
      setMessage(`保存に失敗しました: ${(error as Error).message}`)
      saveLog.push(`fail`)
    } finally {
      setSaving(false)
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100vh', padding: 12, boxSizing: 'border-box', gap: 8 }}>
      <Group justify="space-between">
        <Group>
          <Text fw={700} size="lg">経費の精算</Text>
          <Badge color={unsaved.rowCount > 0 ? 'orange' : 'gray'} data-testid="unsaved">
            未保存 {unsaved.rowCount} 行・{unsaved.cellCount} セル
          </Badge>
          <Text size="sm" c="dimmed" data-testid="message">{message}</Text>
        </Group>
        <Group>
          <Button variant="default" onClick={() => setRows((prev) => prev.map((r, i) => (i === Number(new URLSearchParams(location.search).get('ext') ?? 2) ? { ...r, approved: true } : r)))} data-testid="external">最新を取得</Button>
          <Button variant="default" onClick={() => setRows((prev) => [{ ...prev[0]!, id: `EX-S${prev.length}`, applicant: '外部 追加' }, ...prev])} data-testid="prepend">先頭に追加(外)</Button>
          <Button variant="default" onClick={() => setRows((prev) => prev.filter((_, i) => i !== Number(new URLSearchParams(location.search).get('rm') ?? 3)))} data-testid="remove">1 行を削除(外)</Button>
          <Button variant="default" onClick={() => setModalOpen(true)} data-testid="open-modal">内訳を開く</Button>
          <Button variant="default" onClick={() => toggleColorScheme()} data-testid="toggle-scheme">ライト / ダーク</Button>
          <Button onClick={save} loading={saving} data-testid="save">保存</Button>
        </Group>
      </Group>
      <div style={{ flex: 1, minHeight: 0 }}>
        <Grid<Expense>
          ref={gridRef}
          rows={rows}
          onRowsChange={handleRowsChange}
          rowKeyGetter={(row) => row.id}
          columns={expenseColumns}
          height="100%"
          multiRangeSelection={MULTI}
          onStateChange={(state) => { stateLog.push(state) }}
          trackChanges
          onChangesChange={({ rowCount, cellCount }) => setUnsaved({ rowCount, cellCount })}
          enableContextMenu="standard"
          createRow={() => ({ id: `EX-N${Date.now() % 100000}`, applicant: '', dept: '営業部', date: '', account: '旅費交通費', amount: null, taxType: 'T10', approved: false, note: '' })}
          fillHandle
          excelShortcuts
          enableColumnFilter
          enableSorting
          canEditCell={(_rowIndex, _colIndex, row, column) => !(row.approved && column.key === 'amount')}
        />
      </div>
      <Modal opened={modalOpen} onClose={() => setModalOpen(false)} title="内訳(EX-00001)" size="lg">
        <div style={{ height: 420 }} data-testid="modal-grid">
          <Grid<DetailRow>
            ref={modalGridRef}
            rows={detailRows}
            onRowsChange={handleDetailRowsChange}
            rowKeyGetter={(row) => row.id}
            columns={detailColumns}
            height="100%"
            multiRangeSelection
            excelShortcuts
            enableContextMenu="standard"
          />
        </div>
      </Modal>
    </div>
  )
}
