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

// short=1 のときは、ページを画面に収まる高さにする(VoiceOver の End の動きを見分けるため)。
if (params.has('short')) document.body.style.minHeight = '0';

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
        {...(cuts.has('bars') ? { showTopBar: false, showBottomBar: false } : null)}
      />
      <button type="button">{t('表の後のボタン', 'Button after the grid')}</button>
    </main>
  );
}

void preloadGridPopups();
// cut=<名前,…> は、ライブラリの作りを 1 つずつ外して録るためのもの(VoiceOver の動きがどの作りから来るかを見分ける)。
const cuts = new Set((params.get('cut') ?? '').split(',').filter(Boolean));
// static = 描いた DOM の写しに差し替え、小さな見本と同じ簡単なキーの処理だけを付ける(ライブラリの JS は動かない)。
//   css = 見た目なし / aria = 位置と選択の属性なし / shell = 表の枠だけ(バー・知らせの箱なし)/ small = 3 行 × 3 列。
// 3 回目: ライブラリを使わない小さな表を、同じページ・同じ枠に入れる。
//   plain = 表ごと小さな表に替える(ページのせいかを見分ける)/ hull = 表の枠(.ssg-shell)は残し、中身だけ小さな表に / roving = セルそのものがフォーカスを持つ
//   nogroup = 枠ではなく role=grid の要素がフォーカスを持つ / bare = ページを「題名・ボタン・表・ボタン」だけにする / noreset = 録り始めの作り直しをしない
const make = (tag: string, attrs: Record<string, string>, ...kids: (string | Element)[]) => {
  const element = document.createElement(tag);
  for (const [name, value] of Object.entries(attrs)) element.setAttribute(name, value);
  element.append(...kids);
  return element;
};
const plainGrid = () => {
  const words = [['りんご', '東京', '新規'], ['バナナ', '大阪', '出荷済み'], ['さくらんぼ', '名古屋', '完了'], ['ぶどう', '福岡', '保留']];
  const titles = ['品名', '届け先', '状態'];
  const css = 'display:inline-block;width:120px;padding:6px;border:1px solid #ccc';
  return make('div', { role: 'grid', 'aria-label': '見本' },
    make('div', { role: 'row' }, ...titles.map((title) => make('div', { role: 'columnheader', style: css }, title))),
    ...words.map((line, r) => make('div', { role: 'row' }, ...line.map((text, c) => make('div', { role: 'gridcell', id: `p-r${r}c${c}`, style: css }, text)))));
};
// 矢印と Home / End だけの簡単なキーの処理。roving のときはセルへフォーカスを移し、ほかは aria-activedescendant で指す。
const wireKeys = (holder: HTMLElement, table: HTMLElement[][]) => {
  const roving = cuts.has('roving');
  let r = roving ? 0 : -1;
  let c = 0;
  if (roving) {
    holder.removeAttribute('tabindex');
    table.flat().forEach((cell) => { cell.tabIndex = -1; });
    table[0][0].tabIndex = 0;
  }
  holder.addEventListener('keydown', (event) => {
    const step = ({ ArrowDown: [1, 0], ArrowUp: [-1, 0], ArrowLeft: [0, -1], ArrowRight: [0, 1], End: [0, 99], Home: [0, -99] } as Record<string, number[]>)[event.key];
    if (!step) return;
    event.preventDefault();
    r = Math.max(0, Math.min(table.length - 1, r + step[0]));
    c = Math.max(0, Math.min(table[r].length - 1, c + step[1]));
    if (roving) {
      table.flat().forEach((cell) => { cell.tabIndex = -1; });
      table[r][c].tabIndex = 0;
      table[r][c].focus();
      return;
    }
    holder.setAttribute('aria-activedescendant', table[r][c].id);
  });
};
const plainCells = (grid: Element) => [...grid.querySelectorAll('[role=row]')].slice(1).map((row) => [...row.children] as HTMLElement[]);
const makePlain = (root: Element) => {
  const inner = plainGrid();
  if (cuts.has('hull')) {
    const copy = root.cloneNode(true) as HTMLElement;
    root.replaceWith(copy);
    const shell = copy.querySelector<HTMLElement>('.ssg-shell')!;
    copy.replaceChildren(shell);
    shell.replaceChildren(inner);
    wireKeys(shell, plainCells(inner));
    return;
  }
  const outer = make('div', { role: 'group', 'aria-label': '見本', tabindex: '0' }, inner);
  root.replaceWith(outer);
  wireKeys(outer, plainCells(inner));
};
const makeStatic = (root: Element) => {
  const copy = root.cloneNode(true) as HTMLElement;
  root.replaceWith(copy);
  const shell = copy.querySelector<HTMLElement>('.ssg-shell')!;
  if (cuts.has('shell')) copy.replaceChildren(shell);
  const cellsOf = () => {
    const lines = new Map<number, HTMLElement[]>();
    shell.querySelectorAll<HTMLElement>('[role=gridcell][aria-colindex]').forEach((cell) => {
      const line = Number(/r(\d+)c\d+$/.exec(cell.id)?.[1] ?? NaN);
      if (Number.isNaN(line)) return;
      lines.set(line, [...(lines.get(line) ?? []), cell]);
    });
    return [...lines].sort((a, b) => a[0] - b[0]).map(([, list]) => list.sort((a, b) => Number(a.getAttribute('aria-colindex')) - Number(b.getAttribute('aria-colindex'))));
  };
  if (cuts.has('small')) {
    cellsOf().forEach((line, i) => line.forEach((cell, n) => {
      if (i > 2) (cell.closest('[role=row]') ?? cell).remove();
      else if (n > 2) cell.remove();
    }));
    shell.querySelectorAll('[role=columnheader]').forEach((cell, n) => { if (n > 3) cell.remove(); });
  }
  const table = cellsOf();
  if (cuts.has('css')) {
    document.querySelectorAll('style, link[rel=stylesheet]').forEach((e) => e.remove());
    copy.querySelectorAll('[style]').forEach((e) => e.removeAttribute('style'));
  }
  if (cuts.has('aria')) {
    copy.querySelectorAll('*').forEach((e) => {
      for (const name of ['aria-selected', 'aria-multiselectable', 'aria-readonly', 'aria-rowindex', 'aria-colindex', 'aria-rowcount', 'aria-colcount', 'aria-owns', 'aria-sort', 'aria-live', 'aria-busy', 'aria-description', 'aria-keyshortcuts']) e.removeAttribute(name);
    });
  }
  let holder = shell;
  if (cuts.has('nogroup')) {
    holder = shell.querySelector<HTMLElement>('[role=grid]') ?? shell;
    for (const name of ['tabindex', 'role', 'aria-label', 'aria-activedescendant']) shell.removeAttribute(name);
    holder.tabIndex = 0;
  }
  if (cuts.has('bare')) document.body.replaceChildren(make('h1', {}, '受注の画面'), make('button', { type: 'button' }, '表の前のボタン'), copy, make('button', { type: 'button' }, '表の後のボタン'));
  wireKeys(holder, table);
};
const cutParts = () => {
  const root = document.querySelector('.ssg-root');
  if (!root) return;
  if (cuts.has('owns')) root.querySelectorAll('[aria-owns]').forEach((e) => e.removeAttribute('aria-owns'));
  if (cuts.has('exit')) root.querySelectorAll('.ssg-tab-exit').forEach((e) => e.remove());
  if (cuts.has('buttons')) root.querySelectorAll('.ssg-header-actions, .ssg-header-resize').forEach((e) => e.remove());
  if (cuts.has('box')) root.querySelectorAll('[role=grid]').forEach((e) => e.removeAttribute('tabindex'));
  if (cuts.has('mute')) {
    window.addEventListener('keydown', (event) => {
      if (event.key === 'End') {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    }, true);
  }
  if (cuts.has('static')) makeStatic(root);
  else if (cuts.has('plain')) makePlain(root);
  if (cuts.has('select')) document.head.insertAdjacentHTML('beforeend', '<style>.ssg-root, .ssg-root * { user-select: text !important; -webkit-user-select: text !important }</style>');
};
// 録る側が最初に画面の中央をクリックするので、押されたセルが始まりの位置になる。録り始める前に表を作り直す。
const root = createRoot(document.getElementById('root')!);
let drawn = 0;
const draw = () => {
  root.render(<App key={(drawn += 1)} />);
  setTimeout(cutParts, 200);
};
if (!cuts.has('noreset')) (window as unknown as { __resetTable: () => void }).__resetTable = draw;
draw();