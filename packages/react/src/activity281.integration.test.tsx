// 追加(2.8.1 / 2.8.0 の総点検 V4-01): 開いたまま <Activity> で隠して見せたとき、メニューなどが閉じる。これまでは開いたまま残り、
//   外側を押しても閉じなかった(コントローラの window の見張りが外れたまま)。
// @vitest-environment jsdom
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { Activity, createRef } from 'react';

import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type { GridCellNote, GridCellNoteChange, GridColumn, SpreadsheetGridHandle } from './model/gridTypes';

type Row = { id: number; name: string };
const rows: Row[] = Array.from({ length: 20 }, (_, i) => ({ id: i + 1, name: `row ${i + 1}` }));
const columns: GridColumn<Row>[] = [{ key: 'name', title: '名前', width: 160, filterType: 'text' }];

let restore: () => void;
beforeAll(() => {
  restore = installJsdomLayoutStubs();
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
});

const settle = () =>
  act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 40));
  });

const setup = async () => {
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const onCellNotesChange = vi.fn<(next: GridCellNote[], change: GridCellNoteChange) => void>();
  const view = (visible: boolean) => (
    <Activity mode={visible ? 'visible' : 'hidden'}>
      <SpreadsheetGrid<Row>
        ref={ref}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        onRowsChange={() => {}}
        height={300}
        enableColumnMenu
        enableContextMenu="standard"
        cellNotes={[]}
        onCellNotesChange={onCellNotesChange}
      />
    </Activity>
  );
  const result = render(view(true));
  await settle();
  const hideAndShow = async () => {
    result.rerender(view(false));
    await settle();
    result.rerender(view(true));
    await settle();
  };
  return { ...result, ref, hideAndShow, onCellNotesChange };
};

describe('<Activity> で隠して見せたとき、開いていた画面は閉じる(V4-01)', () => {
  it('右クリックのメニュー', async () => {
    const { container, hideAndShow } = await setup();
    const cell = container.querySelector<HTMLElement>('.ssg-body-cell')!;
    const open = async () => {
      fireEvent.contextMenu(cell);
      await settle();
    };
    await open();
    expect(document.querySelector('.ssg-menu-panel')).not.toBeNull();
    await hideAndShow();
    expect(document.querySelector('.ssg-menu-panel')).toBeNull();
    // もう一度開け、外側を押すと閉じます。
    await open();
    expect(document.querySelector('.ssg-menu-panel')).not.toBeNull();
    fireEvent.pointerDown(document.body);
    await settle();
    expect(document.querySelector('.ssg-menu-panel')).toBeNull();
  });

  it('列メニューとフィルター', async () => {
    const { container, hideAndShow } = await setup();
    const buttons = Array.from(container.querySelectorAll<HTMLElement>('.ssg-header-cell .ssg-icon-btn'));
    expect(buttons.length).toBeGreaterThan(0);
    let opened = 0;
    for (const button of buttons) {
      fireEvent.pointerDown(button);
      fireEvent.click(button);
      await settle();
      if (document.querySelector('.ssg-menu-panel, .ssg-filter-popover') !== null) {
        opened += 1;
      }
      await hideAndShow();
      expect(document.querySelector('.ssg-menu-panel, .ssg-filter-popover')).toBeNull();
    }
    expect(opened).toBe(buttons.length);
  });

  it('メモの画面は、書いた文を保存して閉じる', async () => {
    const { ref, hideAndShow, onCellNotesChange } = await setup();
    act(() => {
      ref.current?.openCellNote(0, 0);
    });
    await settle();
    const input = document.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(input).not.toBeNull();
    fireEvent.input(input, { target: { value: '書きかけ' } });
    await hideAndShow();
    expect(document.querySelector('textarea')).toBeNull();
    expect(onCellNotesChange).toHaveBeenCalledTimes(1);
    expect(onCellNotesChange.mock.calls[0]?.[0]).toEqual([expect.objectContaining({ text: '書きかけ' })]);
  });
});