// 追加(2.10.0 / カード表示): view="cards" の表をサーバーで描いても(window が無くても)落ちず、カードの表の印と件数が最初の HTML に
//   載ることを確かめます。編集画面の部品はブラウザで後から読みます。
import { describe, expect, it, vi } from 'vitest';
import { renderToString } from 'react-dom/server';

import { SpreadsheetGrid } from './SpreadsheetGrid';
import type { GridColumn } from './model/gridTypes';

type Row = { id: number; name: string; qty: number };
const rows: Row[] = [
  { id: 1, name: 'alpha', qty: 3 },
  { id: 2, name: 'beta', qty: 1 },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160 },
  { key: 'qty', title: '数量', width: 100 },
];

describe('カード表示(SSR)', () => {
  it('サーバーの描画に、カードの表の印がある。列見出しと編集画面は無い', () => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const html = renderToString(
      <SpreadsheetGrid<Row> rows={rows} columns={columns} rowKeyGetter={(row) => row.id} height={300} view="cards" enableRowSelection />,
    );
    expect(html).toContain('ssg-root--cards');
    expect(html).toContain('ssg-card-list');
    expect(html).toContain('aria-rowcount="2"');
    expect(html).not.toContain('ssg-header-cell');
    expect(html).not.toContain('ssg-card-form');
    expect(errors).not.toHaveBeenCalled();
    errors.mockRestore();
  });
});