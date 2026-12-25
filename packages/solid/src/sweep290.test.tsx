// 2.9.0 の見直し(docs/audits/2026-12-25-sweep の V4-05)の回帰テスト(Solid 版。React 版の sweep290.integration.test.tsx と同じ場面)。
import { fireEvent, render } from '@solidjs/testing-library';
import { flush } from 'solid-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid } from './index';
import type { GridColumn, SpreadsheetGridHandle } from './index';

type Row = { id: string; a: string; b: string };
const rows: Row[] = [
  { id: '1', a: 'a1', b: 'x' },
  { id: '2', a: 'a2', b: 'x' },
];
const innerColumns: GridColumn<Row>[] = [
  { key: 'a', title: 'A', width: 100 },
  {
    key: 'b',
    title: 'B',
    width: 100,
    editable: true,
    editor: { type: 'select', options: [{ value: 'x', label: 'X' }] },
  },
];

beforeAll(() => {
  installJsdomLayoutStubs({ width: 1200, height: 600 });
});

describe('2.9.0 の見直しの回帰(Solid 版)', () => {
  it('V4-05: 中に置いた別の表とその候補の一覧を押しても、外の表は選択・編集・通知をしない', async () => {
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const notices = vi.fn();
    const columns: GridColumn<Row>[] = [
      { key: 'a', title: 'A', width: 100 },
      {
        key: 'b',
        title: 'B',
        width: 400,
        renderCell: ({ rowIndex }) =>
          rowIndex === 0 ? (
            <div id="inner">
              <SpreadsheetGrid<Row>
                rows={rows}
                columns={innerColumns}
                rowKeyGetter={(row) => row.id}
                onRowsChange={() => {}}
                height={100}
              />
            </div>
          ) : null,
      },
    ];
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        rowHeight={200}
        height={500}
        onCellClick={() => notices('click')}
        onCellDoubleClick={() => notices('dblclick')}
        onActiveCellChange={() => notices('active')}
      />
    ));
    flush();
    grid?.setActiveCell({ row: 1, col: 0 });
    flush();
    await vi.waitFor(() => expect(notices).toHaveBeenCalledWith('active'));
    notices.mockClear();
    const press = (target: HTMLElement) => {
      fireEvent.pointerDown(target, { button: 0, pointerType: 'mouse', pointerId: 1 });
      fireEvent.pointerUp(target, { button: 0, pointerType: 'mouse', pointerId: 1 });
      fireEvent.click(target);
      fireEvent.dblClick(target);
      flush();
    };
    press(container.querySelector('#inner .ssg-body-cell[data-ssg-col-key="b"]') as HTMLElement);
    await vi.waitFor(() => expect(document.querySelector('[role="option"]')).not.toBeNull());
    press(document.querySelector('[role="option"]') as HTMLElement);
    await new Promise((resolve) => setTimeout(resolve, 60));
    expect(notices).not.toHaveBeenCalled();
  });
});