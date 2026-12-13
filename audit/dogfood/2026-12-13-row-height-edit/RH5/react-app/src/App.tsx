// 設備の点検記録(React 版で同じ表。比べる用)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  SpreadsheetGrid,
  type GridEditMode,
  type GridRowEditStopParams,
  type SpreadsheetGridHandle,
} from '@ishibashi0112/spreadsheet-grid'
import '@ishibashi0112/spreadsheet-grid/style.css'
import { columns, getRowHeightCompact, getRowHeightNormal, validateRow } from './columns'
import type { Inspection } from './data'
import { fetchInspections, saveInspections, saveLog } from './server'

const params = new URLSearchParams(location.search)
type EventLog =
  | { type: 'rowsChange'; at: number; next: Inspection[] }
  | { type: 'start'; at: number; rowKey: unknown; rowIndex: number; row: Inspection }
  | { type: 'stop'; at: number; params: GridRowEditStopParams<Inspection> }
declare global { interface Window { __rh5: Record<string, unknown> } }
const events: EventLog[] = []
const rowKeyGetter = (row: Inspection) => row.id

export function App() {
  const [rows, setRows] = useState<Inspection[]>([])
  const [loaded, setLoaded] = useState(false)
  const [visible, setVisible] = useState(true)
  const [editMode, setEditMode] = useState<GridEditMode>(params.get('edit') === 'cell' ? 'cell' : 'row')
  const [compact, setCompact] = useState(params.get('height') === 'compact')
  const [toast, setToast] = useState<{ text: string; error?: boolean }>({ text: '' })
  const [saving, setSaving] = useState(false)
  const getRowHeight = useMemo(() => (compact ? getRowHeightCompact : getRowHeightNormal), [compact])
  const gridRef = useRef<SpreadsheetGridHandle<Inspection>>(null)
  const editing = useRef(false)
  const latestRows = useRef<Inspection[]>(rows)

  const handleRowsChange = useCallback((next: Inspection[]) => {
    latestRows.current = next
    events.push({ type: 'rowsChange', at: performance.now(), next })
    setRows(next)
  }, [])

  useEffect(() => {
    let alive = true
    void fetchInspections().then((data) => { if (alive) { setRows(data); latestRows.current = data; setLoaded(true) } })
    return () => { alive = false }
  }, [])

  const sendToServer = useCallback(async () => {
    const grid = gridRef.current
    if (!grid) return
    if (editing.current && !grid.stopRowEdit()) { setToast({ text: '直すところのある行があります', error: true }); return }
    const changes = grid.getChanges()
    if (changes.rowCount === 0) { setToast({ text: '送る変更はありません' }); return }
    setSaving(true)
    try {
      await saveInspections(changes.rows.map((c) => c.row))
      grid.markChangesSaved(changes)
      setToast({ text: `${changes.rowCount} 行をサーバーへ保存しました` })
    } catch (error) {
      setToast({ text: `保存できませんでした: ${(error as Error).message}`, error: true })
    } finally { setSaving(false) }
  }, [])

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key === 's') { event.preventDefault(); void sendToServer() }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [sendToServer])

  const getHRef = useRef(getRowHeight)
  useEffect(() => { getHRef.current = getRowHeight }, [getRowHeight])
  const rowsRef = useRef(rows)
  useEffect(() => { rowsRef.current = rows }, [rows])
  useEffect(() => {
    window.__rh5 = {
      mode: 'react', events, saveLog,
      rows: () => rowsRef.current,
      grid: () => gridRef.current,
      externalRemove: (id: number) => setRows((cur) => cur.filter((r) => r.id !== id)),
      externalUpdate: (id: number, patch: Partial<Inspection>) => setRows((cur) => cur.map((r) => (r.id === id ? { ...r, ...patch } : r))),
      setVisible, setCompact, setEditMode,
      isEditing: () => editing.current,
      expectH: (id: number) => { const row = rowsRef.current.find((r) => r.id === id); return row ? (getHRef.current(row) ?? 36) : null },
    }
  }, [])

  return (
    <div className="app">
      <header className="toolbar">
        <h1>設備の点検記録</h1>
        <span className="mode">React 版</span>
        <button type="button" data-testid="send" disabled={saving} onClick={() => void sendToServer()}>{saving ? '送信中…' : 'サーバーへ送る (Ctrl+S)'}</button>
        <button type="button" data-testid="toggle-visible" onClick={() => setVisible((v) => !v)}>{visible ? '表を隠す' : '表を出す'}</button>
        <button type="button" data-testid="toggle-compact" onClick={() => setCompact((v) => !v)}>{compact ? '高さ: 詰める' : '高さ: 標準'}</button>
        <button type="button" data-testid="toggle-edit" onClick={() => setEditMode((m) => (m === 'row' ? 'cell' : 'row'))}>編集: {editMode === 'row' ? '行ごと' : 'セルごと'}</button>
        <button type="button" data-testid="cancel-edit" onClick={() => gridRef.current?.stopRowEdit({ cancel: true })}>編集をやめる</button>
        <input data-testid="outside-input" placeholder="メモ(表の外の入力欄)" />
      </header>
      <div className={toast.error ? 'toast error' : 'toast'} role="status">{toast.text}</div>
      <div className="grid-area">
        {!loaded ? <p>読み込み中…</p> : !visible ? <p>表は隠しています</p> : (
          <SpreadsheetGrid
            ref={gridRef}
            rows={rows}
            columns={columns}
            onRowsChange={handleRowsChange}
            rowKeyGetter={rowKeyGetter}
            height="100%"
            theme={params.get('theme') === 'dark' ? 'dark' : 'light'}
            editMode={editMode}
            validateRow={validateRow}
            getRowHeight={getRowHeight}
            trackChanges
            onRowEditStart={(p) => { editing.current = true; events.push({ type: 'start', at: performance.now(), rowKey: p.rowKey, rowIndex: p.rowIndex, row: p.row }) }}
            onRowEditStop={(p) => {
              editing.current = false
              events.push({ type: 'stop', at: performance.now(), params: p })
              if (p.reason === 'save' && p.changed) setToast({ text: `${p.row.code} を保存しました(未送信)` })
              if (p.reason === 'cancel' && p.changed) setToast({ text: `${p.row.code} の直しを取り消しました` })
            }}
            find
          />
        )}
      </div>
      <pre className="log" data-testid="log"><div>log</div></pre>
    </div>
  )
}
