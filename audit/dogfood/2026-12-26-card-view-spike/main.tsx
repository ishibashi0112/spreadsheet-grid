import { useMemo, useRef, useState, type ComponentProps, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid, type GridColumn, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid';
import { columns, makeRows, type Item } from './data';
import './app.css';

const query = new URLSearchParams(location.search);
const scenario = query.get('s') ?? 'stock';
// 触れる見本では、カードの間は表のバーの代わりに検索だけの欄を出す(前からある renderTopBar の口)。?bar=grid で表のバーのまま。
const ownBar = query.get('bar') !== 'grid';
// 試作の口は公開の型に無いので、ここだけで型を足す。
type Card = { row: Item; text: (key: string) => string; cell: (key: string) => ReactNode; unsavedCount: number };
type SpikeProps = { view: 'table' | 'cards'; cardView: { cardHeight?: number; title?: string; subtitle?: string[]; value?: string; renderCard?: (card: Card) => ReactNode; fields?: string[][]; form?: 'grid' | 'screen' } };
const Grid = SpreadsheetGrid as unknown as (props: ComponentProps<typeof SpreadsheetGrid<Item>> & SpikeProps) => ReactNode;

const extraColumns: GridColumn<Item>[] = [
  { key: 'time', title: '時刻', width: 90, editor: { type: 'time' } },
  { key: 'tags', title: '札', width: 140, editor: { type: 'select', multiple: true, options: ['急ぎ', '割れ物', '要確認'].map((value) => ({ value, label: value })) } },
  { key: 'color', title: '色', width: 90, editor: { type: 'custom', render: (ctx) => <span>{['赤', '青'].map((color) => <button key={color} type="button" onClick={() => ctx.commit(color)}>{color}</button>)}</span> } },
];

function App() {
  const [rows, setRows] = useState<Item[]>(() => makeRows(scenario === 'big' ? 1_000_000 : 150));
  const [view, setView] = useState<'table' | 'cards'>(query.get('v') === 'table' ? 'table' : 'cards');
  const [form, setForm] = useState<'grid' | 'screen'>(query.get('form') === 'grid' ? 'grid' : 'screen');
  const [look, setLook] = useState<'plain' | 'own'>(query.get('look') === 'plain' ? 'plain' : 'own');
  const [todo, setTodo] = useState(false);
  const [changes, setChanges] = useState(0);
  const grid = useRef<SpreadsheetGridHandle<Item> | null>(null);
  const cols = useMemo(() => (scenario === 'editors' ? [...columns, ...extraColumns] : scenario === 'group' ? columns.map((column) => (column.key === 'kind' ? { ...column, rowGroup: true } : column.key === 'book' ? { ...column, aggFunc: 'sum' as const } : column)) : columns), []);
  const shown = useMemo(() => (todo ? rows.filter((row) => !row.ok) : rows), [rows, todo]);
  const dataSource = useMemo(
    () =>
      scenario === 'ssrm'
        ? {
            getRows: async ({ startIndex, endIndex }: { startIndex: number; endIndex: number }) => {
              await new Promise((resolve) => setTimeout(resolve, 250));
              return { rows: rows.slice(startIndex, endIndex), totalRowCount: rows.length };
            },
            updateRows: async () => {
              await new Promise((resolve) => setTimeout(resolve, 200));
              if (query.get('fail') === '1') throw new Error('保存できない');
            },
          }
        : undefined,
    [],
  );
  (window as unknown as Record<string, unknown>).spike = { grid, setView, setForm, getRows: () => rows };
  const cardView: SpikeProps['cardView'] = {
    title: 'name', subtitle: ['shelf', 'id'], value: 'count', form,
    fields: [['count', 'ok', 'date'], ['shelf', 'kind', 'memo', ...(scenario === 'editors' ? ['time', 'tags', 'color'] : [])], ['book', 'diff', 'id']],
    cardHeight: 76,
    ...(look === 'own'
      ? {
          renderCard: ({ row, cell, text }: Card) => (
            <span className="stock-card">
              <span className={`stock-state${row.ok ? ' done' : ''}`} aria-label={row.ok ? '確認済み' : '未確認'}>{row.ok ? '✓' : ''}</span>
              <span className="stock-main"><strong>{cell('name')}</strong><small>{cell('shelf')} ／ 帳簿 {text('book')}</small></span>
              <span className="stock-count"><b>{row.count === null ? '—' : text('count')}</b>{text('diff') !== '' && text('diff') !== '0' && <em>{text('diff')}</em>}</span>
            </span>
          ),
        }
      : null),
  };
  return (
    <main>
      <header className="app-bar">
        <h1>倉庫の棚卸し</h1>
        <div className="seg" role="group" aria-label="見せ方">
          <button type="button" aria-pressed={view === 'cards'} onClick={() => setView('cards')}>カード</button>
          <button type="button" aria-pressed={view === 'table'} onClick={() => setView('table')}>表</button>
        </div>
      </header>
      {query.get('bare') !== '1' && (
        <div className="app-tools">
          <label><input type="checkbox" checked={todo} onChange={(event) => setTodo(event.target.checked)} />未確認だけ</label>
          <span>確認済み {rows.filter((row) => row.ok).length} / {rows.length}</span>
          <button type="button" disabled={changes === 0} onClick={() => grid.current?.undo()}>元に戻す</button>
        </div>
      )}
      <Grid
        ref={grid}
        rows={shown}
        dataSource={dataSource as never}
        columns={cols}
        rowKeyGetter={(row) => row.id}
        onRowsChange={(next) => setRows((all) => { const by = new Map(next.map((row) => [row.id, row])); return all.map((row) => by.get(row.id) ?? row); })}
        height="100%"
        touch
        enableGlobalFilter
        showTopBarSummary={!ownBar}
        showBottomBar={!ownBar || view === 'table'}
        renderTopBar={ownBar && view === 'cards' ? ({ globalFilterText, setGlobalFilterText }) => <input className="app-search" type="search" placeholder="品名・棚・品番で探す" aria-label="品名・棚・品番で探す" value={globalFilterText} onChange={(event) => setGlobalFilterText(event.target.value)} /> : undefined}
        find
        trackChanges={scenario !== 'ssrm'}
        onChangesChange={(next) => setChanges(next.cellCount)}
        enableRowSelection={scenario === 'select'}
        pagination={scenario === 'page' ? { pageSize: 20 } : undefined}
        labelRow={scenario === 'label' ? { isLabelRow: (row) => row.id.endsWith('5'), getLabel: (row) => `棚 ${row.shelf} から` } : undefined}
        validateRow={scenario === 'rowcheck' ? (row) => (row.ok && row.count === null ? { ok: '実数を入れてから確認済みにしてください' } : undefined) as never : undefined}
        view={view}
        cardView={cardView}
      />
      {query.get('bare') !== '1' && (
        <footer className="app-opts">
          <label>編集画面<select value={form} onChange={(event) => setForm(event.target.value as 'grid' | 'screen')}><option value="screen">画面いっぱい</option><option value="grid">表の枠の中</option></select></label>
          <label>カード<select value={look} onChange={(event) => setLook(event.target.value as 'plain' | 'own')}><option value="own">アプリで描く</option><option value="plain">おまかせ</option></select></label>
        </footer>
      )}
    </main>
  );
}
createRoot(document.getElementById('root')!).render(<App />);