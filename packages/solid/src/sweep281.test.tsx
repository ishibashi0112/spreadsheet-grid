// 2.8.0 の総点検(docs/audits/2026-12-25-sweep)の回帰テスト(Solid 版。React 版の sweep281.integration.test.tsx と同じ場面のうち、
//   表の外の例外で反応が止まる所)。所見の ID をテスト名に。
import { fireEvent, render } from '@solidjs/testing-library';
import { createSignal, flush } from 'solid-js';
import { beforeAll, describe, expect, it, vi } from 'vitest';
import { installJsdomLayoutStubs } from '@ishibashi0112/spreadsheet-grid-core/testing';
import { SpreadsheetGrid } from './index';
import type { GridCellNote, GridColumn, SpreadsheetGridHandle } from './index';

type Row = { id: string; a: string };
const columns: GridColumn<Row>[] = [{ key: 'a', title: 'A', width: 100 }];
const rowsOf = (): Row[] => Array.from({ length: 9 }, (_, index) => ({ id: String(index + 1), a: `a${index + 1}` }));

beforeAll(() => {
  installJsdomLayoutStubs({ width: 800, height: 600 });
});

describe('2.8.0 の総点検の回帰(Solid 版)', () => {
  it('V1-05 / V3-02: メニューやメモを開いている間に行が減っても、反応が止まらない', async () => {
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const [rows, setRows] = createSignal(rowsOf());
    const onCellNotesChange = vi.fn<(notes: GridCellNote[]) => void>();
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows()}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={setRows}
        height={500}
        enableContextMenu="standard"
        cellNotes={[]}
        onCellNotesChange={onCellNotesChange}
      />
    ));
    flush();
    const cells = () => Array.from(container.querySelectorAll<HTMLElement>('.ssg-body-cell[data-ssg-col-key="a"]'));
    fireEvent.contextMenu(cells()[8] as HTMLElement, { clientX: 20, clientY: 20 });
    flush();
    expect(document.querySelector('[role="menuitem"]')).not.toBeNull();
    setRows((current) => current.slice(0, 5));
    flush();
    await vi.waitFor(() => expect(document.querySelector('[role="menuitem"]')).toBeNull());
    expect(cells().map((cell) => cell.textContent)).toEqual(['a1', 'a2', 'a3', 'a4', 'a5']);

    grid?.openCellNote(4, 0);
    await vi.waitFor(() => expect(document.querySelector('.ssg-note-editor-input')).not.toBeNull());
    fireEvent.input(document.querySelector('.ssg-note-editor-input') as HTMLTextAreaElement, { target: { value: '大事' } });
    setRows((current) => current.slice(0, 2));
    flush();
    await vi.waitFor(() => expect(document.querySelector('.ssg-note-editor-input')).toBeNull());
    expect(onCellNotesChange.mock.calls.map(([notes]) => notes.map(({ rowKey, text }) => [rowKey, text]))).toEqual([
      [['5', '大事']],
    ]);
    expect(cells().map((cell) => cell.textContent)).toEqual(['a1', 'a2']);
  });

  it('V3-03: 編集中の行が消えたら、続きの文字を別の行へ書かず、案内を出す', async () => {
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const [rows, setRows] = createSignal(rowsOf());
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows()}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={setRows}
        height={500}
      />
    ));
    flush();
    const root = container.querySelector<HTMLElement>('.ssg-shell') as HTMLElement;
    grid?.setActiveCell({ row: 1, col: 0 });
    grid?.focus();
    flush();
    fireEvent.keyDown(root, { key: 'x' });
    flush();
    expect(document.querySelector('.ssg-cell-editor-input')).not.toBeNull();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    setRows((current) => current.filter((row) => row.id !== '2'));
    flush();
    await vi.waitFor(() => expect(document.querySelector('.ssg-cell-editor-input')).toBeNull());
    for (const key of ['y', 'z', 'Enter', 'Delete']) {
      fireEvent.keyDown(root, { key });
      flush();
    }
    expect(document.querySelector('.ssg-cell-editor-input')).toBeNull();
    expect(rows().slice(0, 3).map((row) => row.a)).toEqual(['a1', 'a3', 'a4']);
    await vi.waitFor(() =>
      expect(document.querySelector('.ssg-grid-notice')?.textContent).toContain('続きの入力を止めました'),
    );
  });

  it('V4-03: 親が rows を遅れて入れる間に続けて編集しても、前の編集が消えず、1 つずつ元に戻せる', async () => {
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const [rows, setRows] = createSignal(rowsOf());
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows()}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={(next) => setTimeout(() => setRows(next), 30)}
        trackChanges
        height={500}
      />
    ));
    flush();
    const root = container.querySelector<HTMLElement>('.ssg-shell') as HTMLElement;
    for (const [row, key] of [[0, 'x'], [1, 'y']] as const) {
      grid?.setActiveCell({ row, col: 0 });
      grid?.focus();
      flush();
      fireEvent.keyDown(root, { key: 'F2' });
      flush();
      const input = container.querySelector('.ssg-cell-editor-input') as HTMLInputElement;
      fireEvent.input(input, { target: { value: key } });
      fireEvent.keyDown(input, { key: 'Enter' });
      flush();
    }
    await vi.waitFor(() => expect(rows().slice(0, 2).map((row) => row.a)).toEqual(['x', 'y']));
    flush();
    expect(grid?.getChanges().rows.map(({ rowKey }) => rowKey)).toEqual(['1', '2']);
    grid?.undo();
    await vi.waitFor(() => expect(rows().slice(0, 2).map((row) => row.a)).toEqual(['x', 'a2']));
    flush();
    grid?.undo();
    await vi.waitFor(() => expect(rows().slice(0, 2).map((row) => row.a)).toEqual(['a1', 'a2']));
  });

  it('点検アプリの確かめ直し: 外からの更新と編集が入る前に元に戻しても、履歴と未保存の印が残る', async () => {
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const [rows, setRows] = createSignal(rowsOf());
    render(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows()}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={(next) => setTimeout(() => setRows(next), 40)}
        trackChanges
        height={500}
      />
    ));
    flush();
    const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
    const write = (rowKey: string, value: string) => grid?.setCellValues([{ rowKey, columnKey: 'a', value }]);
    grid?.applyRows((prev) => prev.map((row) => (row.id === '3' ? { ...row, a: 'live' } : row)), { undoable: false });
    await wait(5);
    write('1', 'x');
    await wait(5);
    write('2', 'y');
    await wait(5);
    grid?.undo();
    await wait(100);
    flush();
    expect(rows().slice(0, 3).map((row) => row.a)).toEqual(['x', 'a2', 'live']);
    expect([grid?.canUndo(), grid?.canRedo()]).toEqual([true, true]);
    expect(grid?.getChanges().rows.map(({ rowKey }) => rowKey)).toEqual(['1']);
  });

  it('V4-03 の見直し: 親が断った編集は、すぐ次の編集に混ざらない', async () => {
    let grid: SpreadsheetGridHandle<Row> | undefined;
    const [rows, setRows] = createSignal(rowsOf());
    const { container } = render(() => (
      <SpreadsheetGrid<Row>
        ref={(handle: SpreadsheetGridHandle<Row>) => {
          grid = handle;
        }}
        rows={rows()}
        columns={columns}
        rowKeyGetter={(row) => row.id}
        onRowsChange={(next) => {
          if (!next.some((row) => row.a === 'bad')) {
            setRows(next);
          }
        }}
        trackChanges
        height={500}
      />
    ));
    flush();
    const root = container.querySelector<HTMLElement>('.ssg-shell') as HTMLElement;
    for (const [row, value, expected] of [[0, 'bad', ['a1', 'a2']], [1, 'good', ['a1', 'good']], [0, 'bad', ['a1', 'good']], [0, 'ok', ['ok', 'good']]] as const) {
      grid?.setActiveCell({ row, col: 0 });
      grid?.focus();
      flush();
      fireEvent.keyDown(root, { key: 'F2' });
      flush();
      const input = container.querySelector('.ssg-cell-editor-input') as HTMLInputElement;
      fireEvent.input(input, { target: { value } });
      fireEvent.keyDown(input, { key: 'Enter' });
      flush();
      await new Promise((resolve) => setTimeout(resolve, 30));
      expect(rows().slice(0, 2).map((item) => item.a)).toEqual(expected);
    }
    expect(grid?.getChanges().rows.map(({ rowKey }) => rowKey)).toEqual(['1', '2']);
  });
});