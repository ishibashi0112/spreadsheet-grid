import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  SpreadsheetGrid,
  numberFormatter,
  type GridColumn,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import { makeRows, mulberry32, tick, OPERATORS, type Reading } from './data'
import { useExtraGridProps, liveApply, VERSION_LABEL } from './extra'

// 行のキーはコンポーネントの外で定義する(ドキュメントの「大きなデータでの注意点」)
const rowKey = (row: Reading) => row.id

const fmt1 = numberFormatter({ maximumFractionDigits: 1 })
const fmt0 = numberFormatter({ maximumFractionDigits: 0 })
const fmt2 = numberFormatter({ maximumFractionDigits: 2 })

const params = new URLSearchParams(location.search)
const ROW_COUNT = Number(params.get('rows') ?? 1_000_000)

// 切り分け用: ?cf=0 で条件付き書式を外す、?total=0 で合計行を外す、?hl=0 で highlightChanges を外す
function stripCf(cols: GridColumn<Reading>[]): GridColumn<Reading>[] {
  return params.get('cf') === '0' ? cols.map(({ conditionalFormat: _cf, ...c }) => c) : cols
}

function baseColumns(group: boolean): GridColumn<Reading>[] {
  return [
    { key: 'id', title: 'No', width: 90, pinned: 'left', align: 'right', filterType: 'number', aggFunc: 'count' },
    { key: 'site', title: '拠点', width: 100, filterType: 'set', rowGroup: group },
    { key: 'line', title: 'ライン', width: 70, filterType: 'set' },
    { key: 'sensor', title: 'センサー', width: 90, filterType: 'text' },
    { key: 'kind', title: '種類', width: 70, filterType: 'set', rowGroup: group },
    { key: 'ts', title: '計測時刻', width: 160, filterType: 'text' },
    { key: 'temp', title: '温度 ℃', width: 90, align: 'right', filterType: 'number', aggFunc: 'avg', valueFormatter: fmt1,
      editor: { type: 'number', min: -50, max: 150, step: 0.1 } },
    { key: 'humidity', title: '湿度 %', width: 85, align: 'right', filterType: 'number', valueFormatter: fmt1, editor: { type: 'number' } },
    { key: 'pressure', title: '気圧 hPa', width: 90, align: 'right', filterType: 'number', editor: { type: 'number' } },
    { key: 'vibration', title: '振動 mm/s', width: 100, align: 'right', filterType: 'number', aggFunc: 'max', valueFormatter: fmt2,
      editor: { type: 'number' }, conditionalFormat: { colorScale: {} } },
    { key: 'current', title: '電流 A', width: 85, align: 'right', filterType: 'number', valueFormatter: fmt1, editor: { type: 'number' } },
    { key: 'voltage', title: '電圧 V', width: 80, align: 'right', filterType: 'number', editor: { type: 'number' } },
    { key: 'power', title: '電力 W', width: 100, align: 'right', filterType: 'number', aggFunc: 'sum', valueFormatter: fmt0,
      editor: { type: 'number' } },
    { key: 'rpm', title: '回転数', width: 85, align: 'right', filterType: 'number', valueFormatter: fmt0, editor: { type: 'number' } },
    { key: 'flow', title: '流量 L/min', width: 100, align: 'right', filterType: 'number', valueFormatter: fmt1, editor: { type: 'number' } },
    { key: 'level', title: '液位 %', width: 110, align: 'right', filterType: 'number', editor: { type: 'number', min: 0, max: 100 },
      conditionalFormat: { dataBar: { min: 0, max: 100 } } },
    { key: 'co2', title: 'CO2 ppm', width: 90, align: 'right', filterType: 'number', valueFormatter: fmt0, editor: { type: 'number' } },
    { key: 'noise', title: '騒音 dB', width: 80, align: 'right', filterType: 'number', editor: { type: 'number' } },
    { key: 'lux', title: '照度 lx', width: 85, align: 'right', filterType: 'number', valueFormatter: fmt0, editor: { type: 'number' } },
    { key: 'ph', title: 'pH', width: 70, align: 'right', filterType: 'number', valueFormatter: fmt2, editor: { type: 'number' } },
    { key: 'battery', title: '電池 %', width: 110, align: 'right', filterType: 'number', aggFunc: 'min',
      editor: { type: 'number', min: 0, max: 100 }, conditionalFormat: { dataBar: {} } },
    { key: 'delta', title: '前回比 %', width: 95, align: 'right', filterType: 'number', valueFormatter: fmt1,
      editor: { type: 'number' }, conditionalFormat: { colorScale: { type: 'diverging', min: -30, mid: 0, max: 30 } } },
    { key: 'operator', title: '担当', width: 90, filterType: 'set',
      editor: { type: 'select', options: OPERATORS.map((o) => ({ value: o, label: o })) } },
    { key: 'note', title: 'メモ', width: 160, filterType: 'text' },
    { key: 'status', title: '状態', width: 100, pinned: 'right', filterType: 'set',
      editor: { type: 'select', options: ['正常', '注意', '異常', '停止'].map((s) => ({ value: s, label: s })) },
      conditionalFormat: { chips: { 正常: 'good', 注意: 'warning', 異常: 'critical', 停止: 'neutral' } } },
  ]
}

type History = { at: string; temp: number; current: number; power: number }

const historyColumns: GridColumn<History>[] = [
  { key: 'at', title: '時刻', width: 150 },
  { key: 'temp', title: '温度', width: 80, align: 'right' },
  { key: 'current', title: '電流', width: 80, align: 'right' },
  { key: 'power', title: '電力', width: 90, align: 'right', valueFormatter: fmt0 },
]

function SensorDetail({ row, onClose }: { row: Reading; onClose: () => void }) {
  // その行のセンサーの直近の記録(擬似)
  const history = useMemo(() => {
    const rand = mulberry32(row.id)
    return Array.from({ length: 12 }, (_, i) => ({
      at: `${row.ts.slice(0, 11)}${String(Math.max(0, 23 - i)).padStart(2, '0')}:00`,
      temp: Math.round((row.temp + (rand() - 0.5) * 6) * 10) / 10,
      current: Math.round((row.current + (rand() - 0.5) * 4) * 10) / 10,
      power: Math.round(row.power + (rand() - 0.5) * 900),
    }))
  }, [row.id, row.ts, row.temp, row.current, row.power])
  return (
    <div className="detail-card">
      <div className="detail-head">
        <strong>{row.sensor}</strong> {row.site} / {row.line} / {row.kind} — 担当 {row.operator}
        <button type="button" onClick={onClose}>閉じる</button>
      </div>
      <SpreadsheetGrid rows={history} columns={historyColumns} readOnly maxHeight={150} showTopBar={false} showBottomBar={false} />
    </div>
  )
}

export default function App() {
  const t0 = performance.now()
  const [rows, setRows] = useState<Reading[]>(() => {
    const r = makeRows(ROW_COUNT)
    performance.mark('data-ready')
    ;(window as unknown as Record<string, unknown>).__dataMs = performance.now() - t0
    return r
  })
  const [group, setGroup] = useState(params.get('group') === '1')
  const [columns, setColumns] = useState<GridColumn<Reading>[]>(() => stripCf(baseColumns(params.get('group') === '1')))
  const [live, setLive] = useState(params.get('live') === '1')
  const [mounted, setMounted] = useState(true)
  const [undoState, setUndoState] = useState({ canUndo: false, canRedo: false })
  const [message, setMessage] = useState('')
  const gridRef = useRef<SpreadsheetGridHandle<Reading>>(null)
  const savedState = useRef<ReturnType<SpreadsheetGridHandle<Reading>['getState']> | null>(null)

  const toggleGroup = (next: boolean) => {
    setGroup(next)
    setColumns((cols) => cols.map((c) => (c.key === 'site' || c.key === 'kind' ? { ...c, rowGroup: next } : c)))
  }

  // ライブ更新(1 秒ごとに 50 行)
  useEffect(() => {
    if (!live) return
    const rand = mulberry32(7)
    const timer = window.setInterval(() => {
      liveApply(gridRef.current, setRows, (prev) => tick(prev, rand, 40))
    }, 1000)
    return () => window.clearInterval(timer)
  }, [live])

  const detailRow = useMemo(
    () => ({
      height: 230,
      render: ({ row, collapse }: { row: Reading; collapse: () => void }): ReactNode => <SensorDetail row={row} onClose={collapse} />,
    }),
    [],
  )

  const extra = useExtraGridProps(rows)

  const onUndo = useCallback((s: { canUndo: boolean; canRedo: boolean }) => setUndoState(s), [])

  // テスト台本から状態を読むための入口
  ;(window as unknown as Record<string, unknown>).__p3 = {
    grid: gridRef,
    rows: () => rows,
    setGroup: toggleGroup,
    setLive,
    setMounted,
  }

  return (
    <div className="app">
      <header className="toolbar">
        <strong>センサー記録モニター</strong>
        <span className="ver">{VERSION_LABEL}</span>
        <label><input type="checkbox" checked={group} onChange={(e) => toggleGroup(e.target.checked)} /> 拠点 › 種類でグループ化</label>
        <label><input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> ライブ更新</label>
        <button type="button" onClick={() => gridRef.current?.expandAllGroups()}>すべて展開</button>
        <button type="button" onClick={() => gridRef.current?.collapseAllGroups()}>すべて折りたたむ</button>
        <button type="button" onClick={() => gridRef.current?.scrollToRow(0)}>先頭へ</button>
        <button type="button" onClick={() => gridRef.current?.scrollToBottom()}>末尾へ</button>
        <button type="button" onClick={() => { savedState.current = gridRef.current?.getState() ?? null; setMessage('状態を保存しました') }}>状態を保存</button>
        <button type="button" onClick={() => { if (savedState.current) gridRef.current?.applyState(savedState.current); setMessage('状態を戻しました') }}>状態を戻す</button>
        <button type="button" onClick={() => gridRef.current?.undo()} disabled={!undoState.canUndo}>元に戻す</button>
        <button type="button" onClick={() => gridRef.current?.redo()} disabled={!undoState.canRedo}>やり直す</button>
        <button type="button" onClick={() => setMounted((m) => !m)}>{mounted ? '表を外す' : '表を付ける'}</button>
        <span className="msg">{message}</span>
      </header>
      <div className="grid-wrap">
      {mounted && (
        <SpreadsheetGrid
          ref={gridRef}
          rows={rows}
          onRowsChange={setRows}
          columns={columns}
          onColumnsChange={setColumns}
          rowKeyGetter={rowKey}
          height="100%"
          totalRow={params.get('total') !== '0'}
          fillHandle
          highlightChanges={params.get('hl') !== '0'}
          animateRows
          columnDragMotion="live"
          detailRow={detailRow}
          find
          showSelectionAggregates
          onUndoRedoStateChange={onUndo}
          {...extra}
        />
      )}
      </div>
    </div>
  )
}
