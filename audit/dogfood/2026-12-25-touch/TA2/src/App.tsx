import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { GridCellRef, GridColumn, GridColumnGroup, GridContextMenuEntry, GridContextMenuParams, GridMenuActionItem, RowSelectionModel, SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lite';
import { db, makeLines, orderSource, server, type Line, type Order, type OrderStatus } from './data';
import * as Grids from './grids';

const q = new URLSearchParams(location.search);
const lack = q.get('lack');
const OrdersGrid = lack === 'touch' ? Grids.OrdersNoTouch : lack === 'context' ? Grids.OrdersNoContext : lack === 'standard' ? Grids.OrdersNoStandard : Grids.OrdersGrid;
const LinesGrid = lack === 'touch' ? Grids.LinesNoTouch : lack === 'context' ? Grids.LinesNoContext : lack === 'standard' ? Grids.LinesNoStandard : lack === 'fill' ? Grids.LinesNoFill : Grids.LinesGrid;

const STATUS: { value: OrderStatus; label: string }[] = [
  { value: 'new', label: '受付' }, { value: 'arranging', label: '手配中' }, { value: 'shipped', label: '出荷済み' }, { value: 'hold', label: '保留' },
];
const yen = (v: unknown) => (typeof v === 'number' ? v.toLocaleString('ja-JP') : '');

const useMedia = (query: string) => {
  const [on, setOn] = useState(() => matchMedia(query).matches);
  useEffect(() => { const m = matchMedia(query); const f = () => setOn(m.matches); m.addEventListener('change', f); return () => m.removeEventListener('change', f); }, [query]);
  return on;
};

const Icon = ({ d }: { d: string }) => <svg viewBox="0 0 24 24" className="size-5 shrink-0" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d={d} /></svg>;
const ICONS: Record<string, string> = {
  call: 'M5 4h4l2 5-3 2a11 11 0 0 0 5 5l2-3 5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2',
  filter: 'M4 5h16l-6 8v6l-4-2v-4z', ship: 'M3 7h11v9H3zM14 10h4l3 3v3h-7z',
};
const orderKey = (o: Order) => o.id;
const lineKey = (l: Line) => l.id;
const LINE_GROUPS: GridColumnGroup[] = [
  { key: 'item', title: '品物', children: ['code', 'name'] },
  { key: 'count', title: '数量', children: ['qty', 'allocated'] },
  { key: 'money', title: '金額', children: ['price', 'total'] },
];

export function App() {
  const narrow = useMedia('(max-width: 640px)');
  const ordersRef = useRef<SpreadsheetGridHandle<Order>>(null);
  const linesRef = useRef<SpreadsheetGridHandle<Line>>(null);
  const [touch, setTouch] = useState(q.get('touch') !== '0');
  const [tab, setTab] = useState<'orders' | 'summary'>('orders');
  const [orderId, setOrderId] = useState('J10001');
  const [lines, setLines] = useState<Line[]>(() => makeLines('J10001'));
  const [rowSel, setRowSel] = useState<RowSelectionModel>({ type: 'include', rowKeys: [] });
  const [toast, setToast] = useState('');
  const [dialog, setDialog] = useState(false);
  const [lineReadOnly, setLineReadOnly] = useState(false);
  const [editRow, setEditRow] = useState(q.get('edit') !== 'cell');
  const log = useRef<string[]>([]);
  const note = useCallback((s: string) => { log.current.push(s); }, []);

  const openOrder = useCallback((id: string) => {
    setOrderId((prev) => { if (prev !== id) { setLines(makeLines(id)); setRowSel({ type: 'include', rowKeys: [] }); } return id; });
  }, []);

  const orderColumns = useMemo<GridColumn<Order>[]>(() => [
    { key: 'id', title: '受注番号', width: 96, pinned: 'left', editable: false },
    { key: 'customer', title: '得意先', width: narrow ? 130 : 200, filterType: 'text' },
    { key: 'status', title: '状態', width: 100, editor: { type: 'select', options: STATUS, clipboard: 'label' }, filterType: 'set', filterOptions: STATUS, valueFormatter: ({ value }) => STATUS.find((s) => s.value === value)?.label ?? '' },
    { key: 'amount', title: '金額', width: 110, align: 'right', editor: { type: 'number', min: 0 }, valueFormatter: ({ value }) => yen(value) },
    { key: 'dueAt', title: '納期', width: 120, editor: { type: 'date', picker: 'native' } },
    { key: 'rep', title: '担当', width: 90 },
    { key: 'tel', title: '電話', width: 130, editable: false },
    { key: 'note', title: '備考', width: 200 },
  ], [narrow]);

  const lineColumns = useMemo<GridColumn<Line>[]>(() => [
    { key: 'kind', title: '区分', width: 80, spanRows: true },
    { key: 'code', title: '品番', width: 90 },
    { key: 'name', title: '品名', width: 130 },
    { key: 'qty', title: '受注数', width: 80, align: 'right', editor: { type: 'number', min: 0, integer: true } },
    { key: 'allocated', title: '引当数', width: 80, align: 'right', editor: { type: 'number', min: 0, integer: true } },
    { key: 'price', title: '単価', width: 90, align: 'right', editor: { type: 'number', min: 0 }, valueFormatter: ({ value }) => yen(value) },
    { key: 'total', title: '金額', width: 100, align: 'right', editable: false, getValue: (r) => (r.qty ?? 0) * (r.price ?? 0), valueFormatter: ({ value }) => yen(value) },
    { key: 'memo', title: '備考', width: 160 },
  ], []);

  const orderMenu = useCallback((params: GridContextMenuParams<Order>): GridContextMenuEntry[] => {
    const { row, rowKey } = params.target;
    note(`menu ${params.target.type} ${String(rowKey)}`);
    return [
      { id: 'call', label: `${row.customer} へ電話する`, onSelect: () => { note(`call ${row.tel}`); setToast(`発信: ${row.tel}`); } },
      { id: 'filter', label: 'この得意先で絞り込む', onSelect: () => { ordersRef.current?.applyState({ filters: { globalText: '', columnFilters: { customer: { kind: 'text', value: row.customer, mode: 'equals' } } } }); } },
      { id: 'ship', label: '出荷済みにする', disabled: row.status === 'shipped', onSelect: () => { ordersRef.current?.setCellValues([{ rowKey, columnKey: 'status', value: 'shipped' }]); note(`ship ${String(rowKey)}`); } },
      'separator',
      ...params.defaultItems,
    ];
  }, [note]);

  const renderOrderItem = useCallback((item: GridMenuActionItem) => {
    const d = ICONS[item.id];
    return d ? <span className="flex items-center gap-2 font-semibold"><Icon d={d} />{item.label}</span> : undefined;
  }, []);

  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2500); return () => clearTimeout(t); }, [toast]);

  const total = lines.reduce((s, l) => s + (l.qty ?? 0) * (l.price ?? 0), 0);
  Object.assign(window as object, { __app: { orders: ordersRef, lines: linesRef, getLines: () => lines, setLines, setTouch, setLineReadOnly, setEditRow, setTab, setDialog, openOrder, db, server, log: log.current, rowSel } });

  return (
    <div className={`flex h-full flex-col ${q.has('dark') ? 'dark' : ''}`}>
      <header className="flex flex-wrap items-center gap-2 p-2">
        <h1 className="mr-auto text-lg font-bold">受注ビューア</h1>
        <button type="button" id="tab-orders" aria-pressed={tab === 'orders'} onClick={() => setTab('orders')}>受注</button>
        <button type="button" id="tab-summary" aria-pressed={tab === 'summary'} onClick={() => setTab('summary')}>集計</button>
        <button type="button" id="save" onClick={() => { linesRef.current?.stopRowEdit(); setDialog(true); }}>保存</button>
        <input id="search" className="w-40" placeholder="受注を検索" onChange={(e) => ordersRef.current?.applyState({ filters: { globalText: e.target.value, columnFilters: {} } })} />
        <label className="text-sm"><input id="touch-switch" type="checkbox" checked={touch} onChange={(e) => setTouch(e.target.checked)} /> 指の操作</label>
      </header>
      {tab === 'summary' ? <p id="summary" className="p-6 text-2xl">明細の合計 {total.toLocaleString()} 円</p> : (
        <main id="scroller" className="min-h-0 flex-1 overflow-auto p-2">
          <section id="orders">
            <OrdersGrid<Order>
              ref={ordersRef}
              dataSource={orderSource}
              columns={orderColumns}
              rowKeyGetter={orderKey}
              height={narrow ? '45dvh' : 320}
              theme="class"
              touch={touch}
              enableContextMenu
              getContextMenuItems={orderMenu}
              renderMenuItem={renderOrderItem}
              serverSideRefetch="keep"
              onCellClick={(p: GridCellRef<Order>) => { note(`click ${p.row.id}`); openOrder(p.row.id); }}
              onContextMenuOpen={(p) => note(`open ${String(p.target.rowKey)}`)}
              onServerSideWriteError={() => note('write-error')}
            />
          </section>
          <h2 className="my-3 text-base font-bold">{orderId} の明細(<span id="line-count">{lines.length}</span> 件・合計 {total.toLocaleString()} 円)</h2>
          <section id="lines">
            <LinesGrid<Line>
              ref={linesRef}
              rows={lines}
              onRowsChange={(next) => { note('lines-change'); setLines(next); }}
              columns={lineColumns}
              columnGroups={LINE_GROUPS}
              rowKeyGetter={lineKey}
              height={narrow ? 360 : 400}
              theme="class"
              touch={touch}
              fillHandle
              readOnly={lineReadOnly}
              editMode={editRow ? 'row' : 'cell'}
              validateRow={(r) => ((r.allocated ?? 0) > (r.qty ?? 0) ? { allocated: '引当数は受注数までです' } : undefined)}
              onRowEditStop={(p) => note(`row-edit-stop ${p.reason} ${p.changed}`)}
              enableRowDrag
              enableRowSelection
              rowSelection={rowSel}
              onRowSelectionChange={setRowSel}
              enableContextMenu="standard"
              createRow={() => ({ id: crypto.randomUUID(), kind: '作業', code: '', name: '', qty: null, allocated: null, price: null, memo: '' })}
            />
          </section>
          <p className="h-40 p-4 text-sm">明細の下の注意書き。ページの続き。</p>
        </main>
      )}
      {toast && <div id="toast" className="fixed inset-x-4 bottom-4 rounded bg-slate-900 p-3 text-white">{toast}</div>}
      {dialog && (
        <div role="dialog" aria-modal="true" id="dialog" className="fixed inset-0 z-[2000] grid place-items-center bg-black/50">
          <div className="rounded bg-white p-6 dark:bg-slate-800"><p>{orderId} の明細を保存しますか?</p><button type="button" id="dialog-close" onClick={() => setDialog(false)}>閉じる</button></div>
        </div>
      )}
    </div>
  );
}
