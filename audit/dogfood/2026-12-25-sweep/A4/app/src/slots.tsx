import { For, Show, createContext, createEffect, createMemo, createSignal, flush, onCleanup, useContext, Loading, onSettled } from 'solid-js'
import { render } from '@solidjs/web'
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'
import '@ishibashi0112/spreadsheet-grid-solid/style.css'
import { DEPTS, blank, makeRows, type Row } from './data'
const live: Record<string, number> = {}, made: Record<string, number> = {}, eff: Record<string, number> = {}
const [tick, setTick] = createSignal(0), [on, setOn] = createSignal(true), [cells, setCells] = createSignal(true), [slots, setSlots] = createSignal(true), [detail, setDetail] = createSignal(true), [bars, setBars] = createSignal(true)
const Theme = createContext<() => string>(() => '外')
const Probe = (p: { n: string; children?: any }) => {
  const n = p.n; live[n] = (live[n] ?? 0) + 1; made[n] = (made[n] ?? 0) + 1; onCleanup(() => { live[n]-- })
  const th = useContext(Theme); const [c, setC] = createSignal(0); const m = createMemo(() => tick() + ':' + c())
  createEffect(() => tick(), () => { eff[n] = (eff[n] ?? 0) + 1; return () => { eff[n]-- } })
  onSettled(() => { eff['settled'] = (eff['settled'] ?? 0) + 1; return () => { eff['settled']-- } })
  return <span data-probe={n} data-t={m()} data-th={th()} onClick={() => setC((x) => x + 1)}><Show when={tick() % 2} fallback={<i>偶</i>}><b>奇</b></Show><For each={[tick(), tick() + 1]}>{(x) => <small>{x}</small>}</For>{p.children}</span>
}
const CustomEditor = (p: { ctx: any }) => { const [v, setV] = createSignal(String(p.ctx.initialValue ?? '')); let el!: HTMLInputElement; onSettled(() => { el.focus() }); return <Probe n="editor"><input ref={el} data-my-editor value={v()} onInput={(e) => setV(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') p.ctx.commit(v()); if (e.key === 'Escape') p.ctx.cancel() }} /></Probe> }
const LazyCell = (p: { v: number }) => { const x = createMemo(async () => { const v = p.v; await new Promise((r) => setTimeout(r, 20)); return 'L' + v }); return <Loading fallback={<u>…</u>}><s data-lazy>{x()}</s></Loading> }
const opts = DEPTS.map((v) => ({ value: v, label: v }))
let grid!: SpreadsheetGridHandle<Row>; const notesInit = [{ rowKey: 2, columnKey: 'name', text: '確認' }]
function App() {
  const [rows, setRows] = createSignal<Row[]>(makeRows(300)), [notes, setNotes] = createSignal<any>(notesInit), [ctxv, setCtxv] = createSignal('甲')
  const columns = createMemo<GridColumn<Row>[]>(() => { const s = slots(), c = cells(); return [
    { key: 'code', title: '工程番号', width: 100, pinned: 'left', editable: true, renderHeader: c ? (ctx) => <Probe n="header">{ctx.column.title}</Probe> : undefined },
    { key: 'name', title: '工程名', width: 220, editable: true, filterType: 'custom', filterFn: ({ value, filterValue }: any) => String(value).includes(String(filterValue)), collectFilterOptions: true, renderFilter: s ? (ctx: any) => <Probe n="filter"><input data-f value={ctx.draft ?? ''} onInput={(e) => ctx.setDraft(e.currentTarget.value)} />{ctx.footer}</Probe> : undefined, renderCell: c ? (ctx) => <Probe n="cell"><em>{String(ctx.value)}</em></Probe> : undefined } as any,
    { key: 'owner', title: '担当', width: 140, editable: true, editor: { type: 'custom', render: (ctx: any) => <CustomEditor ctx={ctx} /> } as any },
    { key: 'dept', title: '部署', width: 120, editable: true, editor: { type: 'select', options: opts } },
    { key: 'start', title: '開始', width: 110, editable: true, editor: { type: 'date' }, filterType: 'dateSet' },
    { key: 'hours', title: '時間', width: 90, editable: true, editor: { type: 'number' }, aggFunc: 'sum', renderCell: c ? (ctx) => <LazyCell v={Number(ctx.value)} /> : undefined },
    { key: 'memo', title: '備考', width: 160, editable: true }] })
  Object.assign(T, { rows, setRows, setCtxv, notes })
  return <main><input id="out" /><div id="main" style={{ width: '1100px' }}><Theme value={ctxv}>
    <Show when={on()}><SpreadsheetGrid ref={grid} motion="off" height={460} rows={rows()} onRowsChange={setRows} columns={columns()} rowKeyGetter={(r) => r.id} createRow={blank}
      enableContextMenu="standard" find={{ replace: true }} cellNotes={notes()} onCellNotesChange={(n) => setNotes(n)} totalRow
      renderMenu={slots() ? (ctx) => <Probe n="menu"><For each={ctx.items}>{(i: any) => i.kind === 'action' ? <button type="button" role="menuitem" disabled={i.disabled} data-item={i.name ?? i.id} onClick={() => i.select()}>{i.label}</button> : null}</For></Probe> : undefined}
      renderFindBar={slots() ? (ctx) => <Probe n="find">{ctx.input}<b data-c>{ctx.countText}</b><Show when={ctx.replace?.open}>{ctx.replace!.input}</Show><button type="button" data-x onClick={() => ctx.close()}>x</button></Probe> : undefined}
      renderNoteEditor={slots() ? (ctx) => <Probe n="note">{ctx.input}<button type="button" data-save onClick={() => ctx.save()}>保存</button></Probe> : undefined}
      renderCalendar={slots() ? (ctx) => <Probe n="cal"><b data-title>{ctx.title}</b><For each={ctx.days}>{(d) => <button type="button" data-day={d.key} onClick={() => ctx.chooseDay(d.key)}>{d.day}</button>}</For></Probe> : undefined}
      renderOption={slots() ? (ctx) => <Probe n="opt">{ctx.option.label}</Probe> : undefined}
      renderTopBar={bars() ? (ctx) => <Probe n="top"><input data-top />{String((ctx as any).visibleRowCount)}</Probe> : undefined} renderBottomBar={bars() ? (ctx) => <Probe n="bottom"><output>{JSON.stringify((ctx as any).activeCell ?? null)}</output></Probe> : undefined}
      detailRow={detail() ? { height: 90, render: (ctx) => <Probe n="detail"><strong>{ctx.row.name}</strong><input data-d /></Probe> } : undefined}
    /></Show></Theme></div></main>
}
const T: any = { log: [], flush, live, made, eff, setTick, tick, setOn, setCells, setSlots, setDetail, setBars, get grid() { return grid } }; (window as any).T = T; T.S = () => ({})
T.dispose = render(() => <App />, document.getElementById('root')!)