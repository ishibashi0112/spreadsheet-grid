// 受注の入力表。行単位の編集 + 変更の追跡 + 保存ボタン(擬似サーバー)。
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  ActionIcon,
  AppShell,
  Badge,
  Button,
  Group,
  SegmentedControl,
  Text,
  TextInput,
  useComputedColorScheme,
  useMantineColorScheme,
  Notification,
  Code,
} from '@mantine/core'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type GridEditMode,
  type GridRowEditParams,
  type GridRowEditStopParams,
  type GridRowHeightContext,
  type GridRowValidationResult,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { REPS, STATUSES, createOrders, type Order } from './data'
import { saveOrders, seedServer } from './fakeServer'
import { DetailDialog } from './DetailDialog'

// ---- テスト用の記録(Playwright が window.__log を読む) ----
export type LogEntry = { t: number; type: string; data?: unknown }
declare global {
  interface Window {
    __log: LogEntry[]
    __rows: () => Order[]
    __grid: () => SpreadsheetGridHandle<Order> | null
    __heightCalls: number
  }
}
window.__log ??= []
window.__heightCalls ??= 0
const log = (type: string, data?: unknown) => {
  window.__log.push({ t: Math.round(performance.now()), type, data })
}

const yen = numberFormatter({ maximumFractionDigits: 0 })
const repOptions = REPS.map((name) => ({ value: name, label: name }))
const statusOptions = STATUSES.map((s) => ({ value: s, label: s }))

const MAX_AMOUNT = 10_000_000

// 行の検査(ドキュメントの書き方どおり)
const validateRow = (row: Order): GridRowValidationResult => {
  if (!row.customer || !row.customer.trim()) return { customer: '顧客は必須です' }
  if (row.orderDate && row.dueDate && row.dueDate <= row.orderDate) return { dueDate: '納期は受注日より後にします' }
  if ((row.qty ?? 0) * (row.unitPrice ?? 0) > MAX_AMOUNT) return { qty: '金額が上限(1,000 万円)を超えます' }
  if (row.confirmed && row.qty === 0) return '確定済みの行は数量を 0 にできません'
  return undefined
}

// 行ごとの高さ(コンポーネントの外で作る)
const getRowHeight = (row: Order, _ctx: GridRowHeightContext) => {
  window.__heightCalls++
  if (row.note.length > 30) return 72
  if (row.confirmed) return 44
  return undefined
}

const rowKeyGetter = (row: Order) => row.id

const columns: GridColumn<Order>[] = [
  { key: 'orderNo', title: '受注番号', width: 110, pinned: 'left', editable: false, filterType: 'text' },
  { key: 'customer', title: '顧客', width: 200, filterType: 'text' },
  {
    key: 'rep',
    title: '担当',
    width: 130,
    editor: { type: 'select', options: repOptions, search: true },
    filterType: 'set',
  },
  { key: 'orderDate', title: '受注日', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'dueDate', title: '納期', width: 120, editor: { type: 'date' }, filterType: 'dateSet' },
  {
    key: 'qty',
    title: '数量',
    width: 90,
    align: 'right',
    editor: { type: 'number', step: 1 },
    validate: ({ value }) => value === null || Number(value) >= 0 || '数量は 0 以上にします',
    validationMode: 'reject',
    filterType: 'number',
  },
  {
    key: 'unitPrice',
    title: '単価',
    width: 100,
    align: 'right',
    editor: { type: 'number', min: 0 },
    valueFormatter: yen,
    filterType: 'number',
  },
  {
    key: 'amount',
    title: '金額',
    width: 120,
    align: 'right',
    editable: false,
    getValue: (row) => (row.qty ?? 0) * (row.unitPrice ?? 0),
    valueFormatter: yen,
    filterType: 'number',
  },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editor: { type: 'select', options: statusOptions },
    filterType: 'set',
  },
  { key: 'confirmed', title: '確定', width: 64, align: 'center', editor: { type: 'checkbox' } },
  {
    key: 'note',
    title: '備考',
    width: 240,
    pinned: 'right',
    editor: { type: 'text', multiline: true },
    wrapText: true,
    filterType: 'text',
  },
]

// 確定の行は数量と単価を書けない
const canEditCell = (_rowIndex: number, _colIndex: number, row: Order, column: GridColumn<Order>) =>
  !(row.confirmed && (column.key === 'qty' || column.key === 'unitPrice'))

export function App() {
  const [rows, setRows] = useState(() => {
    const initial = createOrders(3000)
    seedServer(initial)
    return initial
  })
  const [editMode, setEditMode] = useState<GridEditMode>(() =>
    new URLSearchParams(location.search).get('mode') === 'cell' ? 'cell' : 'row',
  )
  const [unsaved, setUnsaved] = useState({ rowCount: 0, cellCount: 0 })
  const [saving, setSaving] = useState(false)
  const [message, setMessage] = useState<{ color: string; text: string } | null>(null)
  const [memo, setMemo] = useState('')
  const [dialogOpen, setDialogOpen] = useState(false)
  const [editingRow, setEditingRow] = useState<string | null>(null)

  const gridRef = useRef<SpreadsheetGridHandle<Order>>(null)
  const editing = useRef(false)
  const latestRows = useRef(rows)

  const { setColorScheme } = useMantineColorScheme()
  const scheme = useComputedColorScheme('light')

  useEffect(() => {
    window.__rows = () => latestRows.current
    window.__grid = () => gridRef.current
  }, [])

  const handleRowsChange = useCallback((next: Order[]) => {
    log('onRowsChange', { changed: diffRows(latestRows.current, next) })
    latestRows.current = next
    setRows(next)
  }, [])

  const handleRowEditStart = useCallback((params: GridRowEditParams<Order>) => {
    log('onRowEditStart', { rowKey: params.rowKey, rowIndex: params.rowIndex, orderNo: params.row.orderNo })
    editing.current = true
    setEditingRow(params.row.orderNo)
  }, [])

  const handleRowEditStop = useCallback((params: GridRowEditStopParams<Order>) => {
    log('onRowEditStop', {
      rowKey: params.rowKey,
      rowIndex: params.rowIndex,
      reason: params.reason,
      changed: params.changed,
      row: params.row,
    })
    editing.current = false
    setEditingRow(null)
  }, [])

  const save = async () => {
    const grid = gridRef.current
    if (!grid) return
    // 編集中の行を先に保存(通らなければ送らない)
    if (editing.current) {
      const ok = grid.stopRowEdit()
      log('stopRowEdit', { ok })
      if (!ok) {
        setMessage({ color: 'red', text: '編集中の行に直すところがあります' })
        return
      }
    }
    const changes = grid.getChanges()
    log('getChanges', { rowCount: changes.rowCount, cellCount: changes.cellCount, keys: changes.rows.map((r) => r.rowKey) })
    if (changes.rowCount === 0) {
      setMessage({ color: 'gray', text: '保存する変更はありません' })
      return
    }
    setSaving(true)
    try {
      const payload = changes.rows.map(({ rowKey, columnKeys, row }) => ({ id: rowKey as number, columnKeys, row }))
      const result = await saveOrders(payload)
      const saved = new Set(result.savedIds)
      grid.markChangesSaved({ rows: changes.rows.filter((c) => saved.has(c.rowKey as number)) })
      log('saved', { ids: result.savedIds })
      setMessage({ color: 'teal', text: `${result.savedIds.length} 件を保存しました` })
    } catch (error) {
      log('saveFailed', { message: String(error) })
      setMessage({ color: 'red', text: `保存に失敗しました: ${(error as Error).message}` })
    } finally {
      setSaving(false)
    }
  }

  // ガイドのとおり Ctrl+S で保存(編集中の行は先に stopRowEdit())
  const saveRef = useRef(save)
  useEffect(() => {
    saveRef.current = save
  })
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') {
        event.preventDefault()
        log('ctrlS', { editing: editing.current })
        void saveRef.current()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const cancelEdit = () => {
    const ok = gridRef.current?.stopRowEdit({ cancel: true })
    log('stopRowEditCancel', { ok })
  }

  const summary = useMemo(() => {
    const total = rows.reduce((sum, r) => sum + (r.qty ?? 0) * (r.unitPrice ?? 0), 0)
    return total.toLocaleString('ja-JP')
  }, [rows])

  return (
    <AppShell header={{ height: 56 }} padding="sm">
      <AppShell.Header>
        <Group h="100%" px="md" justify="space-between" wrap="nowrap">
          <Group gap="sm" wrap="nowrap">
            <Text fw={700}>受注の入力</Text>
            <Badge variant="light" data-testid="unsaved-badge">
              未保存 {unsaved.rowCount} 行・{unsaved.cellCount} セル
            </Badge>
            {editingRow && (
              <Badge color="orange" variant="light" data-testid="editing-badge">
                {editingRow} を編集中
              </Badge>
            )}
          </Group>
          <Group gap="xs" wrap="nowrap">
            <SegmentedControl
              size="xs"
              value={editMode}
              onChange={(v) => setEditMode(v as GridEditMode)}
              data={[
                { value: 'row', label: '行で編集' },
                { value: 'cell', label: 'セルで編集' },
              ]}
              data-testid="mode-toggle"
            />
            <TextInput
              size="xs"
              placeholder="作業メモ"
              value={memo}
              onChange={(e) => setMemo(e.currentTarget.value)}
              data-testid="memo-input"
              w={140}
            />
            <Button size="xs" variant="default" onClick={cancelEdit} data-testid="cancel-edit">
              編集を取消
            </Button>
            <Button size="xs" variant="default" onClick={() => setDialogOpen(true)} data-testid="open-dialog">
              明細を開く
            </Button>
            <Button size="xs" loading={saving} onClick={() => void save()} data-testid="save-button">
              保存
            </Button>
            <ActionIcon
              variant="default"
              onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}
              aria-label="ダークを切り替え"
              data-testid="scheme-toggle"
            >
              {scheme === 'dark' ? '☀' : '☾'}
            </ActionIcon>
          </Group>
        </Group>
      </AppShell.Header>
      <AppShell.Main style={{ height: '100dvh', display: 'flex', flexDirection: 'column' }}>
        {message && (
          <Notification
            color={message.color}
            onClose={() => setMessage(null)}
            mb="xs"
            data-testid="message"
            withBorder
          >
            {message.text}
          </Notification>
        )}
        <Text size="xs" c="dimmed" mb={4}>
          受注 {rows.length.toLocaleString()} 件 / 金額の合計 {summary} 円
        </Text>
        <div style={{ flex: 1, minHeight: 0 }} data-testid="grid-area">
          <SpreadsheetGrid
            ref={gridRef}
            rows={rows}
            columns={columns}
            onRowsChange={handleRowsChange}
            rowKeyGetter={rowKeyGetter}
            height="100%"
            theme={scheme}
            editMode={editMode}
            validateRow={validateRow}
            onRowEditStart={handleRowEditStart}
            onRowEditStop={handleRowEditStop}
            getRowHeight={getRowHeight}
            canEditCell={canEditCell}
            trackChanges
            onChangesChange={(s) => {
              log('onChangesChange', s)
              setUnsaved({ rowCount: s.rowCount, cellCount: s.cellCount })
            }}
            enableContextMenu="standard"
            fillHandle
            excelShortcuts
            find
            ariaLabel="受注の一覧"
          />
        </div>
      </AppShell.Main>
      <DetailDialog opened={dialogOpen} onClose={() => setDialogOpen(false)} />
      <Code hidden>{memo}</Code>
    </AppShell>
  )
}

// 前と後の行を比べて、変わった行のキーと列を返す(記録用)
function diffRows(prev: Order[], next: Order[]) {
  const out: { id: number; keys: string[] }[] = []
  const byId = new Map(prev.map((r) => [r.id, r]))
  for (const row of next) {
    const before = byId.get(row.id)
    if (before === row) continue
    if (!before) {
      out.push({ id: row.id, keys: ['(new)'] })
      continue
    }
    const keys = (Object.keys(row) as (keyof Order)[]).filter((k) => !Object.is(row[k], before[k]))
    out.push({ id: row.id, keys })
  }
  if (prev.length !== next.length) out.push({ id: -1, keys: [`length ${prev.length}->${next.length}`] })
  return out
}
