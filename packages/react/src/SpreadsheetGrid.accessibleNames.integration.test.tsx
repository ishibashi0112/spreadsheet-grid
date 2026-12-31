// 追加(2.12.0 / アクセシビリティ): 読み上げの名前と、読み上げの対象から外す行を固定します(axe で見つけた所見 A-01〜A-05。
//   docs/audits/2026-12-31-accessibility/README.md)。
// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { SortManagementPanel } from './view/SortManagementPanel';
import { installJsdomLayoutStubs } from './testing';
import type { GridColumn, SpreadsheetGridHandle } from './model/gridTypes';

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(cleanup);

type Row = { id: number; name: string; status: string };
const rows: Row[] = [
  { id: 1, name: 'りんご', status: '新規' },
  { id: 2, name: 'みかん', status: '完了' },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '品名', width: 120 },
  { key: 'status', title: '状態', width: 100, filterType: 'select' },
];
const noop = () => {};

describe('読み上げの名前(アクセシビリティ)', () => {
  it('並び替えのタブの、列を選ぶ欄に基準の番号つきの名前がある', () => {
    render(
      <SortManagementPanel
        entries={[
          { columnKey: 'name', direction: 'asc' },
          { columnKey: 'status', direction: 'desc' },
        ]}
        columns={columns.map((column) => ({ key: column.key, title: column.title ?? column.key }))}
        canSort
        onAddLevel={noop}
        onChangeDirection={noop}
        onChangeColumn={noop}
        onRemoveLevel={noop}
        onClearAll={noop}
        onMove={noop}
      />,
    );
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '並び替え 1 の列' }).value).toBe('name');
    expect(screen.getByRole<HTMLSelectElement>('combobox', { name: '並び替え 2 の列' }).value).toBe('status');
  });

  it('フォーカスを受ける要素は表の名前を借りる(N-15。aria-label は 1 つだけ)', () => {
    const { rerender } = render(<SpreadsheetGrid rows={rows} columns={columns} ariaLabel="在庫の表" />);
    const shell = screen.getByRole('group', { name: '在庫の表' });
    expect(shell.classList.contains('ssg-shell')).toBe(true);
    // 利用側のテストで `getByLabelText(表の名前)` が 2 つ見つけない。
    expect(screen.getByLabelText('在庫の表')).toBe(screen.getByRole('grid', { name: '在庫の表' }));
    rerender(<SpreadsheetGrid rows={rows} columns={columns} />);
    expect(shell.hasAttribute('aria-labelledby')).toBe(false);
  });

  it('選ぶ型の列フィルターの、値を選ぶ欄に名前がある', () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const { container } = render(<SpreadsheetGrid ref={ref} rows={rows} columns={columns} rowKeyGetter={(row) => row.id} />);
    act(() => ref.current?.setActiveCell({ row: 0, col: ref.current.getColIndex('status') }));
    fireEvent.keyDown(container.querySelector('.ssg-shell')!, { key: 'ArrowDown', altKey: true });
    fireEvent.click(screen.getByRole('menuitem', { name: /フィルター…/ }));
    expect(screen.getByRole('combobox', { name: '条件の値' })).toBeTruthy();
  });

  it('列をすべて左に固定した表では、中央の空の行が左のセルを自分のセルとして持つ', () => {
    const { container } = render(<SpreadsheetGrid rows={rows} columns={columns.map((column) => ({ ...column, pinned: 'left' as const }))} rowKeyGetter={(row) => row.id} />);
    const center = [...container.querySelectorAll<HTMLElement>('[data-pane="center"][role="row"]')];
    expect(center.length).toBeGreaterThan(0);
    for (const row of center) {
      expect(row.childElementCount).toBe(0);
      expect(row.getAttribute('aria-hidden')).toBeNull();
      const owned = row.getAttribute('aria-owns')!.split(' ').map((id) => document.getElementById(id));
      expect(owned.map((cell) => cell?.getAttribute('aria-colindex'))).toEqual(['1', ...columns.map((_, index) => String(index + 2))]);
    }
  });

  it('ふつうの表の行は隠さない', () => {
    const { container } = render(<SpreadsheetGrid rows={rows} columns={columns} rowKeyGetter={(row) => row.id} />);
    expect(container.querySelector('[role="row"][aria-hidden]')).toBeNull();
  });
});