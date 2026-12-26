import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import { ActionIcon, Badge, Button, Group, Menu, Modal, SegmentedControl, Text, useComputedColorScheme, useMantineColorScheme } from '@mantine/core'
import { useMediaQuery } from '@mantine/hooks'
import type { GridCardContext, GridCardViewOptions, GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps, UndoRedoState } from '@ishibashi0112/spreadsheet-grid'
import { CATEGORIES, STAFF, TAGS, makeRows, type Item } from './data'

export type GridComponent = ComponentType<SpreadsheetGridProps<Item>>
const q = new URLSearchParams(location.search)
const staffName = (v: unknown) => STAFF.find((s) => s.value === v)?.label ?? ''
const yen = new Intl.NumberFormat('ja-JP')

function buildColumns(extra: number, only: string | null): GridColumn<Item>[] {
  const cols: GridColumn<Item>[] = [
    { key: 'code', title: '品番', width: 100, editable: false, pinned: 'left' },
    { key: 'name', title: '品名', width: 200, validationMode: 'reject', validate: ({ value }) => (String(value ?? '').trim() === '' ? '品名は必須です' : true) },
    { key: 'category', title: '区分', width: 110, filterType: 'select', editor: { type: 'select', options: CATEGORIES.map((c) => ({ value: c, label: c })) } },
    { key: 'shelf', title: '棚', width: 90, validationMode: 'reject', validate: ({ value }) => (/^[A-Z]-\d{2}$/.test(String(value)) ? true : '「A-01」の形で入れてください') },
    { key: 'bookQty', title: '帳簿の数', width: 100, editable: false, filterType: 'number', editor: { type: 'number' }, valueFormatter: ({ value: v }) => (v == null ? '' : yen.format(Number(v))) },
    { key: 'counted', title: '数えた数', width: 110, filterType: 'number', validationMode: 'reject', editor: { type: 'number', min: 0, max: 9999, integer: true } },
    { key: 'diff', title: '差異', width: 90, filterType: 'number', getValue: (r) => (r.counted == null ? null : r.counted - r.bookQty), valueFormatter: ({ value: v }) => (v == null ? '' : Number(v) > 0 ? `+${v}` : String(v)) },
    { key: 'checked', title: '確認済み', width: 90, editor: { type: 'checkbox' } },
    { key: 'checkedAt', title: '確認日', width: 130, filterType: 'dateSet', editor: { type: 'date' } },
    { key: 'staff', title: '担当', width: 140, valueFormatter: ({ value }) => staffName(value), editor: { type: 'select', search: true, options: STAFF } },
    { key: 'tags', title: 'タグ', width: 200, filterType: 'set', editor: { type: 'select', multiple: true, options: TAGS } },
    { key: 'note', title: 'メモ', width: 240, editor: { type: 'text', multiline: true } },
    { key: 'supplier', title: '仕入先', width: 140, valueFormatter: ({ value }) => (value as Item['supplier'] | null)?.name ?? '' },
  ]
  for (let i = 0; i < extra; i++) cols.push({ key: `x${i}`, title: `予備 ${i + 1}`, width: 100, getValue: (r) => (r as unknown as Record<string, unknown>)[`x${i}`] ?? '', setValue: (r, v) => ({ ...r, [`x${i}`]: v }) })
  return only ? cols.filter((c) => c.key === only) : cols
}

function CardBody({ ctx }: { ctx: GridCardContext<Item> }) {
  const { row, text } = ctx
  const diff = row.counted == null ? null : row.counted - row.bookQty
  return (
    <div className="my-card">
      <div className="my-card-main">
        <Group gap={6} wrap="nowrap"><Badge size="sm" variant="light">{row.shelf}</Badge><Text size="xs" c="dimmed">{row.code}</Text></Group>
        <Text fw={600} truncate>{row.name}</Text>
        <Text size="xs" c="dimmed" truncate>帳簿 {text('bookQty')} ・ {text('staff') || '担当なし'}</Text>
      </div>
      <div className="my-card-side">
        <Text fw={700} fz={20}>{text('counted') || '未'}</Text>
        {diff != null && diff !== 0 ? <Badge color={diff > 0 ? 'blue' : 'red'} size="sm">{text('diff')}</Badge> : null}
        {row.checked ? <Text size="xs" c="teal">確認済み</Text> : null}
      </div>
    </div>
  )
}

const FIELDS: GridCardViewOptions<Item>['fields'] = [
  { title: '数えた結果', columns: ['counted', 'checked', 'checkedAt', 'staff', 'tags', 'note'] },
  { title: '品物', columns: ['name', 'category', 'shelf', 'code', 'bookQty', 'diff', 'supplier'] },
]
const STANDARD: GridCardViewOptions<Item> = { title: 'name', subtitle: ['code', 'shelf', 'category'], value: 'counted', details: ['staff'], cardHeight: 92, fields: FIELDS }
const CUSTOM: GridCardViewOptions<Item> = { title: 'name', cardHeight: 96, fields: FIELDS, renderCard: (ctx) => <CardBody ctx={ctx} /> }

type SaveState = 'idle' | 'saving'
export type AppHooks = {
  grid: () => SpreadsheetGridHandle<Item> | null
  rows: () => Item[]
  setRows: (next: Item[] | ((prev: Item[]) => Item[])) => void
  log: { type: string; [k: string]: unknown }[]
  saves: unknown[]
}
declare global { interface Window { app: Record<string, AppHooks>; opts: Record<string, (v: never) => void> } }
window.app = {}
window.opts = {}

export function Panel({ Grid, id, title, initial, compact = false }: { Grid: GridComponent; id: string; title: string; initial: Item[]; compact?: boolean }) {
  const [rows, setRows] = useState<Item[]>(initial)
  const grid = useRef<SpreadsheetGridHandle<Item>>(null)
  const isPhone = useMediaQuery('(max-width: 639px)', window.innerWidth < 640, { getInitialValueInEffect: false })
  const [mode, setMode] = useState<string>(q.get('mode') ?? (compact ? 'cards' : 'auto'))
  const [custom, setCustom] = useState(q.get('card') === 'custom')
  const [unsaved, setUnsaved] = useState(0)
  const [undo, setUndo] = useState<UndoRedoState>({ canUndo: false, canRedo: false })
  const [saving, setSaving] = useState<SaveState>('idle')
  const [readOnly, setReadOnly] = useState(false)
  const [loading, setLoading] = useState(false)
  const [mounted, setMounted] = useState(true)
  const [frozen, setFrozen] = useState<string | null>(null)
  const [modal, setModal] = useState(false)
  const scheme = useComputedColorScheme('light')
  const { setColorScheme } = useMantineColorScheme()
  const columns = useMemo(() => buildColumns(Number(q.get('extra') ?? 0), q.get('only')), [])
  const view = mode === 'auto' ? (isPhone ? 'cards' : 'table') : (mode as 'cards' | 'table')

  const hooks = useRef<AppHooks>({ grid: () => grid.current, rows: () => rows, setRows, log: [], saves: [] })
  useEffect(() => { hooks.current.rows = () => rows; hooks.current.setRows = setRows; window.app[id] = hooks.current })
  useEffect(() => { Object.assign(window.opts, { [`${id}.readOnly`]: setReadOnly, [`${id}.loading`]: setLoading, [`${id}.mounted`]: setMounted, [`${id}.mode`]: setMode, [`${id}.frozen`]: setFrozen, [`${id}.custom`]: setCustom }) }, [id])
  useEffect(() => () => { delete window.app[id] }, [id])

  const onRowsChange = useCallback((next: Item[]) => { hooks.current.log.push({ type: 'rows', n: next.length }); setRows(next) }, [])
  const save = async () => {
    const g = grid.current
    if (!g || saving === 'saving') return
    if (g.getInvalidCells().length > 0) return
    const changes = g.getChanges()
    if (changes.rows.length === 0) return
    setSaving('saving')
    await new Promise((r) => setTimeout(r, Number(q.get('saveMs') ?? 1200)))
    hooks.current.saves.push(changes.rows.map((c) => ({ id: c.rowKey, columnKeys: c.columnKeys, values: Object.fromEntries(c.columnKeys.map((k) => [k, (c.row as unknown as Record<string, unknown>)[k]])) })))
    g.markChangesSaved(changes)
    setSaving('idle')
  }
  const validateRow = useCallback((row: Item) => (row.checked && row.counted == null ? { counted: '確認済みにするには数えた数が要ります' } : undefined), [])
  const canEditCell = useCallback((_r: number, _c: number, row: Item) => row.id !== frozen, [frozen])
  return (
    <div className="screen" data-panel={id}>
      <header className="bar">
        <Text component="h1" fw={700} fz={16} className="bar-title">{title}</Text>
        {unsaved > 0 ? <Badge color="orange" data-testid="unsaved">{unsaved}</Badge> : null}
        <ActionIcon variant="default" size={36} aria-label="元に戻す" disabled={!undo.canUndo} onClick={() => grid.current?.undo()}>↶</ActionIcon>
        <ActionIcon variant="default" size={36} aria-label="やり直す" disabled={!undo.canRedo} onClick={() => grid.current?.redo()}>↷</ActionIcon>
        <Button size="sm" onClick={save} loading={saving === 'saving'} disabled={unsaved === 0}>保存</Button>
        <Menu position="bottom-end">
          <Menu.Target><ActionIcon variant="default" size={36} aria-label="その他">⋮</ActionIcon></Menu.Target>
          <Menu.Dropdown>
            <Menu.Item onClick={() => setCustom((c) => !c)}>{custom ? '標準のカードにする' : '自分のカードにする'}</Menu.Item>
            <Menu.Item onClick={() => setColorScheme(scheme === 'dark' ? 'light' : 'dark')}>ライト / ダーク</Menu.Item>
            {compact ? null : <Menu.Item onClick={() => setModal(true)}>追加の棚(ダイアログ)</Menu.Item>}
          </Menu.Dropdown>
        </Menu>
      </header>
      <div className="switch"><SegmentedControl fullWidth size="xs" value={mode} onChange={setMode} data={[{ value: 'auto', label: '自動' }, { value: 'cards', label: 'カード' }, { value: 'table', label: '表' }]} /></div>
      <div className="grid-box">
        {mounted ? (
          <Grid
            ref={grid}
            rows={rows}
            columns={columns}
            rowKeyGetter={(row) => row.id}
            onRowsChange={onRowsChange}
            height="100%"
            theme={scheme}
            view={view}
            cardView={{ ...(custom ? CUSTOM : STANDARD), ...(q.has('nofields') ? { fields: undefined } : {}), ...(q.has('typo') ? { title: 'nmae', subtitle: ['cdoe'], fields: [{ columns: ['qtty', 'name'] }] } : {}), form: (q.get('form') as 'grid' | null) ?? 'screen' }}
            showFilterChipBar={q.has('chips')}
            enableRowSelection={q.get('select') === '1'}
            touch={q.get('touch') === '1'}
            readOnly={readOnly}
            loading={loading}
            validateRow={validateRow}
            canEditCell={canEditCell}
            trackChanges
            find
            onChangesChange={(s) => { hooks.current.log.push({ type: 'changes', ...s }); setUnsaved(s.rowCount) }}
            onUndoRedoStateChange={setUndo}
            localeText={{ globalFilterPlaceholder: '品名・品番で探す' }}
          />
        ) : null}
      </div>
      {compact ? null : (
        <Modal opened={modal} onClose={() => setModal(false)} title="追加の棚" size="lg" transitionProps={{ duration: 0 }}>
          <div style={{ height: 420 }}><Panel Grid={Grid} id="modal" title="臨時の棚" initial={EXTRA} compact /></div>
        </Modal>
      )}
    </div>
  )
}
const EXTRA = makeRows(12)

export function App({ Grid }: { Grid: GridComponent }) {
  const n = Number(q.get('rows') ?? 400)
  const [initial] = useState(() => {
    const r = makeRows(n)
    if (q.get('long') === '1' && r[0]) { r[0] = { ...r[0], name: 'とても長い品名'.repeat(40), note: 'https://example.com/' + 'a'.repeat(400) }; if (r[1]) r[1] = { ...r[1], name: 'X'.repeat(300) } }
    return r
  })
  if (q.get('below') === '1') return <div><p style={{ height: 1600, margin: 0 }}>上に長い説明のあるページ</p><Panel Grid={Grid} id="main" title="棚卸し" initial={initial} /></div>
  return q.get('two') === '1'
    ? <div className="two"><Panel Grid={Grid} id="main" title="棚卸し A" initial={initial} /><Panel Grid={Grid} id="second" title="棚卸し B" initial={EXTRA} compact /></div>
    : <Panel Grid={Grid} id="main" title="棚卸し" initial={initial} />
}