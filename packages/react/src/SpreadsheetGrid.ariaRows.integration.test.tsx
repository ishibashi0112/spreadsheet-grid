// @vitest-environment jsdom
// 追加(アクセシビリティ。docs/audits/2026-12-31-accessibility の N-1 / N-2 / N-7 / N-8 / N-13): 支援技術に渡る表の形。
//   ペイン(左固定・中央・右固定)に分かれた行を中央の行が aria-owns で 1 つにまとめること、id が重ならないこと、アクティブセルの
//   指す先があること、見出し・グループ行・木の行・チェックボックスの読み上げの名前を、機能の組み合わせごとに確かめます。
import { act, cleanup, render, within } from '@testing-library/react';
import { createRef } from 'react';
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type { GridColumn, SpreadsheetGridHandle, SpreadsheetGridProps } from './model/gridTypes';

let restore: (() => void) | undefined;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => restore?.());
afterEach(cleanup);

type Row = { id: number; parent?: number; name: string; kind: string; qty: number; paid: boolean; note: string };

const rows: Row[] = [
  { id: 1, name: 'りんご', kind: '果物', qty: 1, paid: true, note: 'a' },
  { id: 2, name: 'バナナ', kind: '果物', qty: 2, paid: false, note: 'b' },
  { id: 3, parent: 1, name: 'ふじ', kind: '野菜', qty: 3, paid: true, note: 'c' },
];

const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 120, pinned: 'left', editable: true },
  { key: 'kind', title: '種類', width: 100, filterType: 'text' },
  { key: 'qty', title: '数量', width: 100, aggFunc: 'sum' },
  { key: 'paid', title: '入金', width: 80, editor: { type: 'checkbox' }, editable: true },
  { key: 'note', title: '備考', width: 120, pinned: 'right' },
];

const setup = (props: Partial<SpreadsheetGridProps<Row>> = {}) => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const view = render(
    <SpreadsheetGrid<Row>
      ref={ref}
      rows={rows}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      ariaLabel="在庫"
      onRowsChange={() => {}}
      {...props}
    />,
  );
  const shell = view.container.querySelector<HTMLElement>('.ssg-shell')!;
  const grid = view.container.querySelector<HTMLElement>('.ssg-scroll-container')!;
  return { ref, shell, grid, rerender: view.rerender };
};

const CELL = '[role="gridcell"], [role="rowheader"], [role="columnheader"]';
const idsOf = (element: Element, name: string) => (element.getAttribute(name) ?? '').split(' ').filter(Boolean);
const colOf = (cell: Element) => Number(cell.getAttribute('aria-colindex'));

// 中央の行(aria-owns を持つ行)ごとに、行の番号 → 持っているセルの列の番号。形の約束もここで確かめます。
const readRows = (grid: HTMLElement): Map<number, number[]> => {
  const ids = Array.from(document.querySelectorAll('[id]'), (element) => element.id);
  expect(new Set(ids).size).toBe(ids.length);
  // 表は中央のペインを先に読む。
  const panes = idsOf(grid, 'aria-owns').map((id) => document.getElementById(id));
  expect(panes[0]?.className).toContain('ssg-center-pane');
  const read = new Map<number, number[]>();
  for (const row of Array.from(grid.querySelectorAll<HTMLElement>('[data-pane="center"] [role="row"], [data-pane="center"][role="row"]'))) {
    const rowIndex = Number(row.getAttribute('aria-rowindex'));
    const owned = idsOf(row, 'aria-owns').flatMap((id) => document.getElementById(id) ?? []);
    expect(row.getAttribute('aria-hidden')).toBeNull();
    const cols = owned.map(colOf);
    // 見た目の順(左から右)で、どのセルも同じ行の番号のペインの行のもの。
    expect(cols).toEqual([...cols].sort((a, b) => a - b));
    for (const cell of owned) {
      expect(cell.closest('[role="row"]')?.getAttribute('aria-rowindex')).toBe(String(rowIndex));
    }
    // 同じ番号の行のセルは、1 つも漏れない。
    const all = Array.from(grid.querySelectorAll(`[role="row"][aria-rowindex="${rowIndex}"]`)).flatMap((each) =>
      Array.from(each.querySelectorAll(CELL)),
    );
    expect(new Set(owned)).toEqual(new Set(all));
    expect(read.has(rowIndex)).toBe(false);
    read.set(rowIndex, cols);
  }
  return read;
};

const activeElementOf = (shell: HTMLElement) => document.getElementById(shell.getAttribute('aria-activedescendant') ?? '');

describe('支援技術に渡る表の形(1 行 = 1 つの row)', () => {
  it('左固定・中央・右固定に分かれた行を、中央の行が見た目の順にまとめて持つ', () => {
    const { grid } = setup();
    const read = readRows(grid);
    // 見出しの行 + 3 行。1 = 行番号の列。
    expect([...read.keys()]).toEqual([1, 2, 3, 4]);
    for (const cols of read.values()) {
      expect(cols).toEqual([1, 2, 3, 4, 5, 6]);
    }
  });

  it('固定の列が無い表・中央の列が無い表でも形が崩れない', () => {
    const plain = setup({ columns: columns.map((column) => ({ ...column, pinned: undefined })) });
    expect(readRows(plain.grid).get(2)).toEqual([1, 2, 3, 4, 5, 6]);
    cleanup();
    const allPinned = setup({ columns: columns.map((column) => ({ ...column, pinned: 'left' as const })) });
    expect(readRows(allPinned.grid).get(2)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('列のグループ・見出しのフィルター欄・固定行・合計行・入力行でも 1 行 = 1 つの row', () => {
    const { grid } = setup({
      columnGroups: [
        { key: 'item', title: '品物', children: ['name'] },
        { key: 'amount', title: '数と入金', children: ['qty', 'paid'], collapsible: true },
      ],
      headerFilters: true,
      pinnedTopRows: [rows[0]!],
      pinnedBottomRows: [rows[1]!],
      totalRow: true,
      newRow: true,
      createRow: () => ({ id: 99, name: '', kind: '', qty: 0, paid: false, note: '' }),
    });
    const read = readRows(grid);
    // 段 1・見出し・フィルター欄・上の固定行・3 行・入力行・下の固定行・合計行。
    expect([...read.keys()].sort((a, b) => a - b)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(read.get(1)).toEqual([2, 4]);
    expect(read.get(2)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(read.get(3)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(read.get(4)).toEqual([1, 2, 3, 4, 5, 6]);
  });

  it('左の固定の列にだけグループの見出しがある段も、中央に行がある', () => {
    const { grid } = setup({ columnGroups: [{ key: 'item', title: '品物', children: ['name'] }] });
    expect(readRows(grid).get(1)).toEqual([2]);
  });

  it('結合のあるセルでも、描いているセルを 1 度ずつ持つ', () => {
    const { grid } = setup({
      columns: columns.map((column) => (column.key === 'kind' ? { ...column, spanRows: true } : column)),
    });
    const read = readRows(grid);
    expect(read.get(2)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(read.get(3)).toEqual([1, 2, 4, 5, 6]);
  });

  it('ページ送りの 2 ページ目は、通しの行の番号の id を持つ', () => {
    const { grid, ref, shell } = setup({ pagination: { pageSize: 2 } });
    act(() => {
      ref.current?.setPage(1);
    });
    expect([...readRows(grid).keys()]).toEqual([1, 4]);
    act(() => {
      ref.current?.selectCell(2, 0);
    });
    expect(activeElementOf(shell)?.textContent).toBe('ふじ');
  });

  it('1 つのページに表を 2 つ置いても id は重ならない', () => {
    setup();
    const { grid } = setup();
    expect(readRows(grid).size).toBe(4);
  });
});

describe('読み上げの名前', () => {
  it('列見出しの名前は見出しの文字だけ(⋮ ボタンの名前が混ざらない)。絞り込んでいる列は説明に出る', () => {
    const { grid, ref } = setup();
    const header = within(grid).getByRole('columnheader', { name: '数量' });
    expect(header.querySelector('button')).not.toBeNull();
    expect(header.hasAttribute('aria-description')).toBe(false);
    act(() => {
      ref.current?.applyState({ filters: { globalText: '', columnFilters: { kind: { kind: 'text', value: '果' } } } });
    });
    expect(within(grid).getByRole('columnheader', { name: '種類' }).getAttribute('aria-description')).toBe('フィルター適用中');
  });

  it('renderHeader が文字を持たない列は、中身から名前を作る', () => {
    const { grid } = setup({
      columns: [{ ...columns[1]!, renderHeader: () => <svg role="img" aria-label="種類の絵" /> }],
    });
    expect(within(grid).getByRole('columnheader', { name: /種類の絵/ })).toBeTruthy();
  });

  it('列のグループの見出しの名前に、開閉のボタンの名前が混ざらない', () => {
    const { grid } = setup({ columnGroups: [{ key: 'amount', title: '数と入金', children: ['qty', 'paid'], collapsible: true }] });
    expect(within(grid).getByRole('columnheader', { name: '数と入金' })).toBeTruthy();
  });

  it('チェックボックスの列でもセルを指し、チェックが付いているかをセルの名前にする', () => {
    const { shell, ref } = setup();
    act(() => {
      ref.current?.selectCell(0, 3);
    });
    const cell = activeElementOf(shell);
    // 中のチェックボックスを指すと、NVDA が表の操作をやめて矢印キーが表に届かなくなる(N-14)。
    expect(cell?.getAttribute('role')).toBe('gridcell');
    expect(cell?.getAttribute('aria-label')).toBe('チェックあり');
    expect(cell?.querySelector('[role="checkbox"]')?.getAttribute('aria-checked')).toBe('true');
    act(() => {
      ref.current?.selectCell(1, 3);
    });
    expect(activeElementOf(shell)?.getAttribute('aria-label')).toBe('チェックなし');
    // ほかの列は、中身の文字のまま。
    act(() => {
      ref.current?.selectCell(0, 2);
    });
    expect(activeElementOf(shell)?.hasAttribute('aria-label')).toBe(false);
  });

  it('checkbox のエディタの列でも、renderCell で描いたセルには名前を付けない', () => {
    const { shell, ref } = setup({
      columns: columns.map((column) => (column.key === 'paid' ? { ...column, renderCell: () => <b>済</b> } : column)),
    });
    act(() => {
      ref.current?.selectCell(0, 3);
    });
    expect(activeElementOf(shell)?.getAttribute('role')).toBe('gridcell');
    expect(activeElementOf(shell)?.hasAttribute('aria-label')).toBe(false);
  });

  it('グループの行はアクティブセルを指し、「名前 (件数)」・開閉の状態・深さを持つ', () => {
    const { shell, grid, ref } = setup({
      columns: columns.map((column) =>
        column.key === 'kind' || column.key === 'note' ? { ...column, rowGroup: true } : column,
      ),
      rowGroupDefaultExpanded: true,
    } as Partial<SpreadsheetGridProps<Row>>);
    readRows(grid);
    const outer = within(grid).getByRole('gridcell', { name: /^果物 \(2件\)$/ });
    expect(outer.getAttribute('aria-expanded')).toBe('true');
    expect(outer.hasAttribute('aria-describedby')).toBe(false);
    const inner = within(grid).getByRole('gridcell', { name: /^a \(1件\)$/ });
    expect(document.getElementById(inner.getAttribute('aria-describedby')!)?.getAttribute('aria-label')).toBe('2 階層目');
    act(() => {
      ref.current?.selectCell(0, 0);
    });
    expect(activeElementOf(shell)).toBe(outer);
  });

  it('木の行は、中身だけの名前・開閉の状態・2 段目からの深さを持つ', () => {
    const { grid } = setup({ treeData: { getParentKey: (row) => row.parent ?? null, column: 'name', defaultOpenDepth: 'all' } } as Partial<
      SpreadsheetGridProps<Row>
    >);
    readRows(grid);
    const parent = within(grid).getByRole('gridcell', { name: 'りんご' });
    expect(parent.getAttribute('aria-expanded')).toBe('true');
    expect(parent.hasAttribute('aria-describedby')).toBe(false);
    const child = within(grid).getByRole('gridcell', { name: 'ふじ' });
    expect(child.hasAttribute('aria-expanded')).toBe(false);
    expect(document.getElementById(child.getAttribute('aria-describedby')!)?.getAttribute('aria-label')).toBe('2 階層目');
  });
});