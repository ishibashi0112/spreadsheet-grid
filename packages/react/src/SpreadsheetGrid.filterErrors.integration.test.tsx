// 追加(2.12.0 / WCAG 3.3.1): 列フィルターの条件に、数や日付として読めない文字を打ったとき。
//   - 数: 「適用」を押すと、条件が黙って消えて閉じていた → 閉じずに、欄の下へ理由を文字で出す。
//   - 日付: 赤い枠だけだった → 欄の下へ理由を文字で出す。
// @vitest-environment jsdom
import { describe, it, expect, beforeAll, beforeEach, afterAll, afterEach, vi } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';

import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type { GridColumn } from './model/gridTypes';

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

type Row = { id: number; qty: number; due: string };

const columns: GridColumn<Row>[] = [
  { key: 'qty', title: '数量', width: 100, filterType: 'number' },
  { key: 'due', title: '期日', width: 140, filterType: 'dateSet' },
];
const rows: Row[] = [
  { id: 1, qty: 5, due: '2026-11-15' },
  { id: 2, qty: 20, due: '2026-11-16' },
];

const openFilter = (container: HTMLElement, key: string) => {
  const button = container.querySelector<HTMLButtonElement>(
    `.ssg-header-row [data-ssg-col-key="${key}"] [data-ssg-tooltip="列メニュー"]`,
  );
  act(() => {
    fireEvent.pointerDown(button!, { button: 0 });
    fireEvent.click(button!);
  });
  const item = Array.from(document.querySelectorAll<HTMLButtonElement>('.ssg-menu-item')).find((element) =>
    element.textContent?.includes('フィルター…'),
  );
  act(() => {
    fireEvent.click(item!);
  });
};
const popover = () => document.querySelector<HTMLElement>('.ssg-filter-popover');
const input = (label: string) => popover()!.querySelector<HTMLInputElement>(`input[aria-label="${label}"]`)!;
const type = (label: string, text: string) => act(() => void fireEvent.change(input(label), { target: { value: text } }));
const wait = (ms: number) => act(() => void vi.advanceTimersByTime(ms));
const apply = () => {
  const button = Array.from(popover()!.querySelectorAll('button')).find((element) => element.textContent === '適用');
  act(() => void fireEvent.click(button!));
};
// 欄の理由の文字(aria-describedby の先。無ければ null)。
const reasonOf = (label: string) => {
  const id = input(label).getAttribute('aria-describedby');
  return id === null ? null : (document.getElementById(id)?.textContent ?? '(行き先が無い)');
};

describe('列フィルターの読めない値', () => {
  it('数: 打つ手が止まると理由を出し、「適用」では閉じない。読める数に直すと消えて、適用できる', () => {
    const onFiltersChange = vi.fn();
    const { container } = render(
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={(row) => row.id} onFiltersChange={onFiltersChange} />,
    );
    openFilter(container, 'qty');
    type('条件の値', 'abc');
    // 打っている途中には出さない。
    expect(input('条件の値').hasAttribute('aria-invalid')).toBe(false);
    expect(reasonOf('条件の値')).toBeNull();
    wait(400);
    expect(input('条件の値').getAttribute('aria-invalid')).toBe('true');
    expect(reasonOf('条件の値')).toBe('数値で入力してください');

    apply();
    expect(popover()).not.toBeNull();
    expect(onFiltersChange).not.toHaveBeenCalled();
    act(() => void fireEvent.keyDown(input('条件の値'), { key: 'Enter' }));
    expect(popover()).not.toBeNull();

    type('条件の値', '１０');
    expect(input('条件の値').hasAttribute('aria-invalid')).toBe(false);
    expect(reasonOf('条件の値')).toBeNull();
    apply();
    expect(popover()).toBeNull();
    expect(onFiltersChange).toHaveBeenCalledTimes(1);
    expect(container.querySelectorAll('.ssg-body-row[data-pane="center"]')).toHaveLength(1);
  });

  it('数の範囲: 読めない方の欄だけに理由が付く。空のままの「適用」は今までどおり閉じる', () => {
    const { container } = render(<SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={(row) => row.id} />);
    openFilter(container, 'qty');
    act(() => void fireEvent.change(popover()!.querySelector('select')!, { target: { value: 'between' } }));
    type('下限', '1');
    type('上限', 'x');
    wait(400);
    expect(input('下限').hasAttribute('aria-invalid')).toBe(false);
    expect(input('上限').getAttribute('aria-invalid')).toBe('true');
    expect(reasonOf('下限')).toBeNull();
    expect(reasonOf('上限')).toBe('数値で入力してください');
    type('下限', '');
    type('上限', '');
    apply();
    expect(popover()).toBeNull();
  });

  it('日付: 欄から出ると理由を出す(押し下げたボタンがずれないように、少し待ってから)', () => {
    const { container } = render(<SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={(row) => row.id} />);
    openFilter(container, 'due');
    type('開始日', 'abc');
    act(() => void fireEvent.blur(input('開始日')));
    expect(input('開始日').getAttribute('aria-invalid')).toBe('true');
    expect(reasonOf('開始日')).toBeNull();
    wait(250);
    expect(reasonOf('開始日')).toBe('日付で入力してください(例: 2026/3/15)');
    expect(reasonOf('終了日')).toBeNull();
    type('開始日', '2026/11/16');
    act(() => void fireEvent.blur(input('開始日')));
    expect(reasonOf('開始日')).toBeNull();
  });
});