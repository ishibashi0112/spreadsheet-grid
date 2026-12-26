import { createSignal, Show, untrack, type Component } from 'solid-js'
import type { GridColumn, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid-solid'

type Part = { id: number; name: string; spec: string; qty: number; staff: string[]; ref: { id: number; name: string } }
const LONG = 'とても長い部品の名前で一行に収まらないものがどう見えるかを確かめるための文字列'.repeat(3) + ' ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789'
const make = (p: string): Part[] => Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: i === 0 ? LONG : `${p} ${i + 1}`, spec: i === 0 ? LONG : `M${i}`, qty: i * 3, staff: [], ref: { id: i, name: `倉庫 ${i}` } }))
const columns: GridColumn<Part>[] = [
  { key: 'name', title: '部品', width: 120, editable: true },
  { key: 'spec', title: '仕様', width: 120, editable: true, editor: { type: 'text', multiline: true } },
  { key: 'qty', title: '数', width: 120, editable: true, editor: { type: 'number', min: 0, max: 999 } },
  { key: 'staff', title: '担当', width: 120, editable: true, editor: { type: 'select', multiple: true, search: true, options: [{ value: 'a', label: '青木' }, { value: 'b', label: '馬場' }] } },
  { key: 'ref', title: '置き場(オブジェクト)', width: 120, editable: true, valueFormatter: ({ value }) => (value as { name: string }).name },
]

/** 画面 C: 同じ画面に表 2 つ + <dialog> の中の表 */
export function ExtraScreen(props: { Grid: Component<any>; dark: boolean }) {
  const Grid = untrack(() => props.Grid)
  const [left, setLeft] = createSignal(make('左'))
  const [right, setRight] = createSignal(make('右'))
  const [inner, setInner] = createSignal(make('中'))
  const [open, setOpen] = createSignal(false)
  const g: Record<string, SpreadsheetGridHandle<Part> | undefined> = {}
  let dialog: HTMLDialogElement | undefined
  const [closed, setClosed] = createSignal(0)
  ;(window as any).app = Object.assign((window as any).app ?? {}, {
    c: { grid: () => g.left, g, rows: () => ({ left: left(), right: right(), inner: inner() }), closed: () => closed() },
  })
  const grid = (name: string, rows: () => Part[], set: (r: Part[]) => void) => (
    <Grid ref={(h: any) => (g[name] = h)} rows={rows()} columns={columns} onRowsChange={set} rowKeyGetter={(r: Part) => r.id} view="cards" cardView={{ title: 'name', subtitle: ['spec'], value: 'qty', details: ['ref'] }} trackChanges enableGlobalFilter height={260} theme={props.dark ? 'dark' : 'light'} />
  )
  return (
    <section class="screen" style={{ overflow: 'auto' }}>
      <div class="screen-tools">
        <button type="button" onClick={() => { setOpen(true); queueMicrotask(() => dialog?.showModal()) }}>部品を開く</button>
      </div>
      {grid('left', left, setLeft)}
      {grid('right', right, setRight)}
      <dialog ref={(el) => (dialog = el)} style={{ width: 'min(92vw, 420px)', padding: '12px' }} onClose={() => { setClosed((n) => n + 1); setOpen(false) }}>
        <h2>部品(ダイアログ)</h2>
        <Show when={open()}>{grid('inner', inner, setInner)}</Show>
        <button type="button" onClick={() => dialog?.close()}>閉じる</button>
      </dialog>
    </section>
  )
}