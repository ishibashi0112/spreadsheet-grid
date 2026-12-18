// ドキュメントの「テスト」の節のとおりに書いて確かめる
import { describe, expect, it, beforeAll, afterEach } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { createRef } from 'react';
import { SpreadsheetGrid, preloadGridFeatures, type SpreadsheetGridHandle } from '@ishibashi0112/spreadsheet-grid/lazy';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid/testing';

type Row = { id: string; name: string; qty: number };
const rows: Row[] = Array.from({ length: 30 }, (_, i) => ({ id: `R${i + 1}`, name: `品 ${i + 1}`, qty: i }));
const columns = [
  { key: 'name', title: '品名', width: 120 },
  { key: 'qty', title: '数', width: 80, aggFunc: 'sum' as const },
];
const rowKeyGetter = (r: Row) => r.id;

installJsdomLayoutStubs();
afterEach(() => cleanup());

describe('/lazy を jsdom で', () => {
  it('後から読む機能を使わない表はすぐ描く', () => {
    render(<SpreadsheetGrid rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} height={400} />);
    expect(screen.getByText('品 1')).toBeTruthy();
  });

  it('後から読む機能(totalRow)を使う表は、先読みなしでは描いた直後に行が無い / findBy で待てる', async () => {
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    render(<SpreadsheetGrid ref={ref} rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} height={400} totalRow />);
    const syncHasRow = screen.queryByText('品 1') !== null;
    const syncRef = ref.current;
    expect(await screen.findByText('品 1')).toBeTruthy();
    expect(ref.current).not.toBeNull();
    console.log('同期で行があったか:', syncHasRow, 'ref:', syncRef);
  });

  describe('先に preloadGridFeatures() を await', () => {
    beforeAll(async () => {
      await preloadGridFeatures();
    });
    it('描いた直後に同期で表と合計行がある', () => {
      const ref = createRef<SpreadsheetGridHandle<Row>>();
      const { container } = render(<SpreadsheetGrid ref={ref} rows={rows} columns={columns} rowKeyGetter={rowKeyGetter} height={400} totalRow find pagination />);
      expect(screen.getByText('品 1')).toBeTruthy();
      expect(container.querySelector('.ssg-total-row')).not.toBeNull();
      expect(ref.current?.getPageInfo()?.pageCount).toBe(1);
    });
  });
});
