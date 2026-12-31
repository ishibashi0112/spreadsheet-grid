// 追加(2026-12-31 / アクセシビリティ): スクリーンリーダー(NVDA / VoiceOver)の読み上げを録るためのページ。
//   tests/ の台本が GitHub Actions の Windows と macOS で開く(静的に書き出したものを配るだけ)。?s=<場面>&lang=en。
//   行と列は、読み上げを人が読んで分かる短い受注の表にしてある。
import { createRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { SpreadsheetGrid, preloadGridPopups } from '@ishibashi0112/spreadsheet-grid';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from '@ishibashi0112/spreadsheet-grid';
import '@ishibashi0112/spreadsheet-grid/style.css';
import { localeTextEn } from '@ishibashi0112/spreadsheet-grid/locales/en';

type Row = { id: number; parent: number | null; item: string; qty: number; status: string; due: string; paid: boolean; dept: string; memo: string };

const params = new URLSearchParams(location.search);
const scene = params.get('s') ?? 'edit';
const en = params.get('lang') === 'en';
const t = (ja: string, english: string) => (en ? english : ja);

const ITEMS = en ? ['Apple', 'Banana', 'Cherry', 'Grape', 'Lemon', 'Mango', 'Orange', 'Peach'] : ['りんご', 'バナナ', 'さくらんぼ', 'ぶどう', 'レモン', 'マンゴー', 'みかん', 'もも'];
const STATUS = en ? ['New', 'Shipped', 'Done'] : ['新規', '出荷済み', '完了'];
const makeRows = (count: number): Row[] =>
  Array.from({ length: count }, (_, i) => ({
    id: i + 1,
    parent: i % 4 === 0 ? null : i - (i % 4) + 1,
    item: ITEMS[i % ITEMS.length],
    qty: (i + 1) * 10,
    status: STATUS[i % 3],
    due: `2026-12-${String((i % 28) + 1).padStart(2, '0')}`,
    paid: i % 2 === 0,
    dept: i % 2 === 0 ? t('東京', 'Tokyo') : t('大阪', 'Osaka'),
    memo: i === 1 ? t('割れ物', 'Fragile') : '',
  }));

const columns: GridColumn<Row>[] = [
  { key: 'item', title: t('品名', 'Item'), width: 140, filterType: 'text' },
  { key: 'qty', title: t('数量', 'Quantity'), width: 110, align: 'right', editor: { type: 'number', min: 0 }, filterType: 'number', aggFunc: 'sum', validate: (value) => (Number(value) > 500 ? t('500 以下で入力してください', 'Enter 500 or less') : true) },
  { key: 'status', title: t('状態', 'Status'), width: 130, editor: { type: 'select', options: STATUS.map((value) => ({ value, label: value })) }, filterType: 'select' },
  { key: 'due', title: t('納期', 'Due date'), width: 140, editor: { type: 'date' }, filterType: 'dateSet' },
  { key: 'paid', title: t('入金', 'Paid'), width: 80, editor: { type: 'checkbox' } },
  { key: 'dept', title: t('部署', 'Department'), width: 110, readOnly: true, cellNote: ({ row }) => (row.id === 2 ? t('来月に移る', 'Moves next month') : null) },
  { key: 'memo', title: t('備考', 'Memo'), width: 160 },
];

type Props = Partial<SpreadsheetGridProps<Row>>;
const SCENES: Record<string, { rows: number; props: Props }> = {
  edit: { rows: 8, props: { enableContextMenu: 'standard', find: true, validationMode: 'reject', ariaLabel: t('受注一覧', 'Orders') } },
  pinned: { rows: 8, props: { columns: columns.map((column, i) => (i === 0 ? { ...column, pinned: 'left' } : i === 6 ? { ...column, pinned: 'right' } : column)), enableRowSelection: true, ariaLabel: t('受注一覧', 'Orders') } },
  group: { rows: 8, props: { columns: columns.map((column) => (column.key === 'dept' ? { ...column, rowGroup: true } : column)), totalRow: true, ariaLabel: t('部署ごとの受注', 'Orders by department') } },
  tree: { rows: 8, props: { treeData: { getParentKey: (row: Row) => row.parent, column: 'item' }, ariaLabel: t('部品の表', 'Parts') } },
  big: { rows: 100000, props: { ariaLabel: t('大きな受注一覧', 'Big order list') } },
};

const grid = createRef<SpreadsheetGridHandle<Row>>();
Object.assign(window, { __grid: grid });

function App() {
  const { rows: count, props } = SCENES[scene] ?? SCENES.edit;
  const [rows, setRows] = useState<Row[]>(() => makeRows(count));
  return (
    <main>
      <h1>{t('受注の画面', 'Orders page')}</h1>
      <button type="button">{t('表の前のボタン', 'Button before the grid')}</button>
      <SpreadsheetGrid<Row>
        ref={grid}
        rows={rows}
        columns={columns}
        onRowsChange={setRows}
        rowKeyGetter={(row) => row.id}
        height={320}
        localeText={en ? localeTextEn : undefined}
        {...props}
      />
      <button type="button">{t('表の後のボタン', 'Button after the grid')}</button>
    </main>
  );
}

// 試し(?fix=1): ペインごとに分かれている行を、中央のペインの行に aria-owns でつなぐ(ライブラリを直す前に、読み上げが直るかを見る)。
const stitch = () => {
  const container = document.querySelector<HTMLElement>('.ssg-scroll-container');
  if (!container) return;
  let count = 0;
  const idOf = (element: Element) => {
    if (element.id === '') element.id = `x${(window as unknown as { __n: number }).__n++}`;
    return element.id;
  };
  const cellsOf = (row: Element | null) => (row ? [...row.children].filter((cell) => /cell|header/.test(cell.getAttribute('role') ?? '')) : []);
  for (const row of container.querySelectorAll<HTMLElement>('[data-pane="center"][role="row"]')) {
    const index = row.getAttribute('aria-rowindex');
    const of = (pane: string) => container.querySelector(`[data-pane="${pane}"][role="row"][aria-rowindex="${index}"]`);
    const owns = [...cellsOf(of('left')), ...cellsOf(row), ...cellsOf(of('right'))].map(idOf).join(' ');
    if (row.getAttribute('aria-owns') !== owns) row.setAttribute('aria-owns', owns);
    count += 1;
  }
  const panes = [...(container.querySelector('.ssg-inner-row')?.children ?? [])];
  const paneOf = (name: string) => panes.find((pane) => pane.querySelector(`[data-pane="${name}"]`));
  const order = ['center', 'left', 'right'].map(paneOf).filter((pane) => pane !== undefined).map((pane) => idOf(pane!)).join(' ');
  if (count > 0 && container.getAttribute('aria-owns') !== order) container.setAttribute('aria-owns', order);
};
if (params.get('fix') === '1') {
  Object.assign(window, { __n: 1 });
  let queued = false;
  new MutationObserver(() => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => { queued = false; stitch(); });
  }).observe(document, { childList: true, subtree: true, attributes: true, attributeFilter: ['id', 'aria-rowindex'] });
}

void preloadGridPopups();
createRoot(document.getElementById('root')!).render(<App />);