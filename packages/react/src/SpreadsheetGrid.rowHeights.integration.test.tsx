// 追加(1.20.0 / 行ごとの高さ getRowHeight と列の wrapText): 全部入りの表での結合テストです。行ごとの高さで行を描き下の行が
//   ずれること、null / undefined / 使えない値は rowHeight(使えない値は開発時に 1 回警告)、固定行も ctx.pinned で高さを決め
//   本体の上端が下がること、折り返す列のクラスと上ぞろえ、/lite で機能が無いときを固定します。
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, cleanup } from '@testing-library/react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { createSpreadsheetGrid, standardFeatures } from './lite';
import { installJsdomLayoutStubs } from './testing';
import type { GridColumn, GridRowHeightContext } from './model/gridTypes';

type Row = { id: number; name: string; note: string; lines: number };

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 60 },
  { key: 'name', title: '名前', width: 120 },
  { key: 'note', title: 'メモ', width: 160, wrapText: true },
];

const rows: Row[] = [
  { id: 1, name: 'a', note: '短い', lines: 1 },
  { id: 2, name: 'b', note: '長い文\n2 行目\n3 行目', lines: 3 },
  { id: 3, name: 'c', note: '', lines: 1 },
];

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

const bodyRow = (container: HTMLElement, index: number) =>
  container.querySelector<HTMLElement>(`.ssg-body-row[data-row-index="${index}"]`);
const translateY = (el: HTMLElement | null) => {
  const match = /translateY\(([-\d.]+)px\)/.exec(el?.style.transform ?? '');
  return match ? Number(match[1]) : null;
};

describe('getRowHeight', () => {
  it('行ごとの高さで描き、下の行はその分だけ下がる', () => {
    const { container } = render(
      <SpreadsheetGrid rows={rows} columns={columns} rowKeyGetter={(row) => row.id} rowHeight={32} getRowHeight={(row) => row.lines * 24} />,
    );
    // rowHeight より低い値もそのまま使う(1 行 = 24px)。
    expect(bodyRow(container, 0)?.style.height).toBe('24px');
    expect(bodyRow(container, 1)?.style.height).toBe('72px');
    const first = translateY(bodyRow(container, 0));
    const third = translateY(bodyRow(container, 2));
    expect(first).not.toBeNull();
    expect(third! - first!).toBe(24 + 72);
  });

  it('ctx は通しの行の番号と行のキー。null / undefined は rowHeight', () => {
    const seen: GridRowHeightContext[] = [];
    const { container } = render(
      <SpreadsheetGrid
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        rowHeight={30}
        getRowHeight={(row, ctx) => {
          seen.push(ctx);
          return row.id === 1 ? null : row.id === 2 ? undefined : 50;
        }}
      />,
    );
    expect(seen.slice(0, 3)).toEqual([
      { rowIndex: 0, rowKey: 1 },
      { rowIndex: 1, rowKey: 2 },
      { rowIndex: 2, rowKey: 3 },
    ]);
    expect(bodyRow(container, 0)?.style.height).toBe('30px');
    expect(bodyRow(container, 1)?.style.height).toBe('30px');
    expect(bodyRow(container, 2)?.style.height).toBe('50px');
  });

  it('使えない値(文字列・0)は rowHeight にし、開発時に 1 回だけ知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const { container } = render(
      <SpreadsheetGrid
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        rowHeight={30}
        getRowHeight={(row) => (row.id === 1 ? ('40px' as unknown as number) : 0)}
      />,
    );
    expect(bodyRow(container, 0)?.style.height).toBe('30px');
    expect(bodyRow(container, 1)?.style.height).toBe('30px');
    const calls = warn.mock.calls.filter((call) => String(call[0]).includes('getRowHeight'));
    expect(calls).toHaveLength(1);
    expect(String(calls[0]?.[0])).toContain('40px');
  });

  it('固定行も ctx.pinned で高さを決め、本体の上端はその分だけ下がる', () => {
    const pinnedSeen: GridRowHeightContext[] = [];
    const getRowHeight = (_row: Row, ctx: GridRowHeightContext) => {
      if (ctx.pinned) {
        pinnedSeen.push(ctx);
        return 60;
      }
      return undefined;
    };
    const top: Row[] = [{ id: 100, name: '上', note: '', lines: 1 }];
    const plain = render(
      <SpreadsheetGrid rows={rows} columns={columns} rowKeyGetter={(row) => row.id} rowHeight={30} pinnedTopRows={top} />,
    );
    const plainTop = translateY(bodyRow(plain.container, 0));
    cleanup();
    const { container } = render(
      <SpreadsheetGrid
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        rowHeight={30}
        pinnedTopRows={top}
        getRowHeight={getRowHeight}
      />,
    );
    const pinnedRow = container.querySelector<HTMLElement>('.ssg-pinned-row[data-ssg-pinned="top"]');
    expect(pinnedRow?.style.height).toBe('60px');
    expect(pinnedSeen[0]).toEqual({ rowIndex: 0, rowKey: 100, pinned: 'top' });
    expect(translateY(bodyRow(container, 0))).toBe((plainTop ?? 0) + 30);
  });
});

describe('列の wrapText', () => {
  it('折り返すクラスが付き、背の高い行では上にそろえる(既定の高さの行はそろえない)', () => {
    const { container } = render(
      <SpreadsheetGrid rows={rows} columns={columns} rowKeyGetter={(row) => row.id} rowHeight={32} getRowHeight={(row) => row.lines * 24} />,
    );
    const cell = (index: number) =>
      container.querySelector<HTMLElement>(`.ssg-body-row[data-row-index="${index}"] .ssg-body-cell[data-ssg-col-key="note"]`);
    expect(cell(0)?.classList.contains('ssg-body-cell--wrap')).toBe(true);
    expect(cell(0)?.classList.contains('ssg-body-cell--valign-top')).toBe(false);
    expect(cell(1)?.classList.contains('ssg-body-cell--valign-top')).toBe(true);
    const plain = container.querySelector<HTMLElement>('.ssg-body-row[data-row-index="1"] .ssg-body-cell[data-ssg-col-key="name"]');
    expect(plain?.classList.contains('ssg-body-cell--wrap')).toBe(false);
  });
});

describe('/lite で rowHeights の機能が無いとき', () => {
  it('getRowHeight は効かず(どの行も rowHeight)、開発時に機能の名前を知らせる', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Grid = createSpreadsheetGrid({ features: standardFeatures });
    const { container } = render(
      <Grid rows={rows} columns={columns} rowKeyGetter={(row: Row) => row.id} rowHeight={32} getRowHeight={() => 80} />,
    );
    expect(bodyRow(container, 1)?.style.height).toBe('32px');
    expect(warn.mock.calls.some((call) => String(call[0]).includes('rowHeightsFeature'))).toBe(true);
  });
});