import { Show, createMemo, createSignal, flush, onCleanup, type Component } from 'solid-js'
import type { GridCellNote, GridColumn, GridColumnGroup, GridState, SpreadsheetGridHandle, SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid-solid'
import { DEPTS, OWNERS, TAGS, blank, makeRow, makeRows, type Row } from './data'

export type Sw = Record<string, any>
export const [S, setS] = createSignal<Sw>({})
const opts = (v: readonly string[]) => v.map((x) => ({ value: x, label: x }))
const groups: GridColumnGroup[] = [
  { key: 'g1', title: '担当', children: ['dept', 'owner', 'tags'], collapsible: { keep: ['owner'] } },
  { key: 'g2', title: '予定', children: ['start', 'at'], collapsible: true },
  { key: 'g3', title: '実績', children: ['hours', { key: 'g31', title: '金', children: ['cost'] }] },
]
const base = (): GridColumn<Row>[] => [
  { key: 'code', title: '工程番号', width: 100, editable: true, filterType: 'text', aggFunc: 'count' },
  { key: 'name', title: '工程名', width: 150, editable: true, filterType: 'text' },
  { key: 'dept', title: '部署', width: 90, editable: true, editor: { type: 'select', options: opts(DEPTS) }, filterType: 'set' },
  { key: 'owner', title: '担当', width: 90, editable: true, filterType: 'textSet' },
  { key: 'tags', title: '印', width: 130, editable: true, editor: { type: 'select', multiple: true, options: opts(TAGS) }, filterType: 'set' },
  { key: 'start', title: '開始', width: 110, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'at', title: '日時', width: 140, editable: true, editor: { type: 'datetime' } },
  { key: 'hours', title: '時間', width: 90, align: 'right', editable: true, editor: { type: 'number', min: 0 }, filterType: 'number', aggFunc: 'sum' },
  { key: 'cost', title: '費用', width: 110, align: 'right', editable: true, editor: { type: 'number' }, filterType: 'numberSet', aggFunc: 'avg', valueFormatter: ({ value }) => (value == null || value === '' ? '' : '¥' + Math.round(Number(value)).toLocaleString('ja-JP')) },
  { key: 'done', title: '済', width: 60, editable: true, editor: { type: 'checkbox' }, filterType: 'select' },
  { key: 'memo', title: '備考', width: 160, editable: true, filterType: 'text' },
]
const Badge = (props: { v: unknown; row: Row }) => { const up = createMemo(() => String(props.v ?? '')); return <span class="badge" data-b={String(props.row.id)}><Show when={up()} fallback={<i>無</i>}><b>{up()}</b></Show></span> }
const patch = (c: GridColumn<Row>, s: Sw): GridColumn<Row> => {
  const o: GridColumn<Row> = { ...c }
  const k = c.key
  if (s.pins && !o.pinned) { if (k === 'code') o.pinned = 'left'; if (k === 'memo') o.pinned = 'right' }
  if (s.group && k === 'dept') o.rowGroup = true
  if (s.group2 && k === 'owner') o.rowGroup = true
  if (s.span && k === 'dept') o.spanRows = true
  if (s.span && k === 'name') o.colSpan = ({ row }) => (row.kind === 'wide' ? 2 : 1)
  if (s.autoHeight && k === 'memo') o.autoHeight = true
  if (s.wrap && k === 'memo') o.wrapText = true
  if (s.validate && k === 'hours') { o.validate = ({ value }) => value == null || Number(value) <= 40 || '40 まで'; if (s.validate === 'reject') o.validationMode = 'reject' }
  if (s.custom && k === 'owner') o.renderCell = (ctx) => <Badge v={ctx.value} row={ctx.row} />
  if (s.custom && k === 'name') o.renderHeader = (ctx) => <em>{ctx.column.title}*</em>
  if (s.cf && k === 'hours') o.conditionalFormat = { dataBar: {} }
  if (s.cf && k === 'cost') o.conditionalFormat = { colorScale: {} }
  if (s.cf && k === 'dept') o.conditionalFormat = { chips: { 設計: 'good', 検査: 'critical' } }
  if (s.hide && k === s.hide) o.visible = false
  if (s.flex && k === 'name') o.flex = 1
  if (s.sfr && k === 'hours') o.editorForRow = (r) => (r.id % 2 ? { type: 'text' } : undefined)
  if (s.search && k === 'dept') o.editor = { type: 'select', options: opts(DEPTS), search: true, allowFreeText: true }
  return o
}
const target = (n: number, name: string): Row => ({ ...makeRow(n), id: n, name, code: name, owner: '森' })

export function Proc(props: { G: Component<SpreadsheetGridProps<Row>>; rows: Row[]; onRows: (n: Row[]) => void; clone?: { state: any; order: string[]; notes: any }; bag: any; baseline?: Row[] }) {
  let grid!: SpreadsheetGridHandle<Row>
  const s = S
  const clone = props.clone
  const [order, setOrder] = createSignal<{ key: string; pinned?: 'left' | 'right' | null; visible?: boolean; rowGroup?: boolean }[]>(clone ? (clone.order as any) : base().map((c) => ({ key: c.key })))
  const cols = createMemo(() => { const b = new Map(base().map((c) => [c.key, c])); return order().map((o) => { const c = patch(b.get(o.key)!, s()); if (o.pinned !== undefined) { if (o.pinned) c.pinned = o.pinned; else delete c.pinned } if (o.visible !== undefined && !(s().hide === o.key)) c.visible = o.visible; return c }) })
  const [notes, setNotes] = createSignal<readonly GridCellNote[]>(clone ? clone.notes : [{ rowKey: 2, columnKey: 'name', text: '確認' }])
  const log = (...a: unknown[]) => props.bag.log.push(a)
  Object.assign(props.bag, { notes, order })
  Object.defineProperty(props.bag, 'grid', { configurable: true, get: () => grid })
  const pinTop = [target(-1, '目標')], pinBottom = [target(-2, '前年')]
  const deco = [{ id: 'd1', rowKeys: [3, 4, 5], columnKeys: ['name', 'dept'], label: '予約' }]
  const track = createMemo(() => { const t = s(); return t.diff ? { baseline: props.baseline ?? [], showRemoved: !!t.removed, changedOnly: !!t.changedOnly, showOriginal: !!t.original } : t.track ? { rows: true as const } : false })
  onCleanup(() => props.bag.log.push(['cleanup']))
  return (
    <props.G
      ref={grid} motion="off" height={clone ? props.bag.h ?? 460 : 460}
      initialState={clone?.state}
      rows={props.rows} onRowsChange={(n: Row[]) => { log('rows', n.length); props.onRows(n) }}
      columns={cols()} onColumnsChange={(n: GridColumn<Row>[]) => { log('cols', n.map((c) => c.key + (c.pinned ?? '')).join()); const cur = cols(); setOrder(n.map((c) => { const q = cur.find((x) => x.key === c.key); return { key: c.key, pinned: c.pinned ?? null, visible: c.visible ?? q?.visible } })) }}
      columnGroups={s().colGroups ? groups : undefined}
      rowKeyGetter={(r: Row) => r.id} createRow={blank}
      newRow={!!s().newRow} includeGroupingInState
      treeData={s().tree ? { getParentKey: (r: Row) => r.parent, column: 'name' } : undefined}
      pinnedTopRows={s().pinTop ? pinTop : undefined} pinnedBottomRows={s().pinBottom ? pinBottom : undefined}
      totalRow={!!s().total} trackChanges={track() as any} onChangesChange={(c: any) => log('changes', c.rowCount, c.cellCount)}
      cellNotes={s().notes ? notes() : undefined} onCellNotesChange={s().notes ? (n: any, c: any) => { log('note', c.type); setNotes(n) } : undefined}
      editMode={s().rowEdit ? 'row' : 'cell'} validateRow={s().validateRow ? (r: Row) => (r.name === 'NG' ? { name: 'だめ' } : undefined) : undefined}
      onRowEditStart={(p: any) => log('reStart', p.rowKey)} onRowEditStop={(p: any) => log('reStop', p.rowKey, p.reason)}
      pagination={s().page ? { pageSize: 7, pageSizeOptions: [7, 20] } : undefined} onPageChange={(p: any) => log('page', p.page)}
      headerFilters={s().hf ? { operators: true } : undefined} filterConditions={s().fc2 ? 2 : 1} enableAdvancedFilter={!!s().adv}
      find={s().find ? { replace: true } : false} enableRowDrag={!!s().rowDrag} fillHandle={!!s().fill}
      detailRow={s().detail ? { height: 120, render: (ctx: any) => <Inner G={props.G} ctx={ctx} /> } : undefined}
      autoHeight={!!s().autoHeight} getRowHeight={s().rowH ? (r: Row) => (r.id % 3 === 0 ? 60 : undefined) : undefined}
      readOnly={!!s().ro} loading={!!s().loading} enableRowSelection={!!s().rowSel}
      enableContextMenu={s().ctxMenu ? 'standard' : false} printShortcut={!!s().print}
      rangeDecorations={s().deco ? deco : undefined} density={s().dense ? 'compact' : 'standard'} theme={s().dark ? 'dark' : 'light'}
      labelRow={s().label ? { isLabelRow: (r: Row) => r.kind === 'wide', getLabel: (r: Row) => '見出し ' + r.name } : undefined}
      imeDirectInput={!!s().ime} activeCellFollows={s().follow ? 'row' : undefined} multiRangeSelection={!s().noMulti}
      canEditCell={s().canEdit ? (_r: number, _c: number, row: Row) => row.id % 5 !== 0 : undefined}
      highlightChanges={!!s().hl} hoverHighlight={s().cross ? 'cross' : 'row'} copyFormat={s().rich ? 'rich' : 'text'} scrollHint={!!s().hint}
      onActiveCellChange={(p: any) => log('active', p?.rowKey ?? null, p?.columnKey ?? p?.column?.key ?? null)}
    />
  )
}
const Inner = (props: { G: any; ctx: any }) => {
  const [r, setR] = createSignal([{ id: 1, t: '子 1', n: 1 }, { id: 2, t: '子 2', n: 2 }])
  return <div data-inner={props.ctx.rowKey}><span data-inner-name>{props.ctx.row.name}</span><props.G motion="off" height={80} rows={r()} onRowsChange={setR as any} rowKeyGetter={(x: any) => x.id} columns={[{ key: 't', title: '名', width: 120 }, { key: 'n', title: '数', width: 60 }]} showTopBar={false} showBottomBar={false} /></div>
}
export { flush, makeRows }