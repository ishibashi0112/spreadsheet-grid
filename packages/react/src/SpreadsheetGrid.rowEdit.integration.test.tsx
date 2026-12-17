// 追加(1.20.0 / 行単位の編集 editMode: 'row' と validateRow): 全部入りの表での行の編集の結合テストです。
//   帯(保存・取消)が出ること、欄の確定は下書きで rows を変えないこと、Enter / 帯の「保存」で onRowsChange 1 回・元に戻す 1 回、
//   Escape で取り消し、validateRow のエラーの帯と欄の印、ハンドルの stopRowEdit、まとめて書く操作(貼り付け・Delete・
//   setCellValues)の下書きへの回し方と行の検査、validateRow だけ(セル単位)の確定の検査、/lite で機能が無いときを固定します。
// @vitest-environment jsdom
import { describe, it, expect, vi, beforeAll, afterAll, afterEach } from 'vitest';
import { render, cleanup, act, fireEvent } from '@testing-library/react';
import { createRef, useEffect, useState } from 'react';
import type { Ref } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { createSpreadsheetGrid, standardFeatures } from './lite';
import { installJsdomLayoutStubs } from './testing';
import type {
  GridColumn,
  GridRowEditStopParams,
  ServerSideDataSource,
  ServerSideUpdateRowsParams,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from './model/gridTypes';

type Row = { id: number; name: string; qty: number | null; memo: string };

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 60, readOnly: true },
  { key: 'name', title: '名前', width: 120 },
  { key: 'qty', title: '数量', width: 80, editor: { type: 'number' } },
  { key: 'memo', title: 'メモ', width: 120 },
];

const INITIAL: Row[] = [
  { id: 1, name: 'alpha', qty: 1, memo: '' },
  { id: 2, name: 'beta', qty: 2, memo: '' },
  { id: 3, name: 'gamma', qty: 3, memo: '' },
];

// 名前は必須・数量は 0 以上。
const validateRow = (row: Row) => ({
  name: row.name === '' ? '名前は必須です' : null,
  qty: row.qty !== null && row.qty < 0 ? '0 以上にしてください' : null,
});

let restore: () => void;
let clipboardText = '';
beforeAll(() => {
  restore = installJsdomLayoutStubs();
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: (text: string) => {
        clipboardText = text;
        return Promise.resolve();
      },
    },
    configurable: true,
  });
});
afterAll(() => {
  restore();
});
afterEach(() => {
  cleanup();
  clipboardText = '';
  vi.restoreAllMocks();
});

let currentRows: Row[] = [];
let rowsChanges = 0;

function Harness({ gridRef, extra }: { gridRef: Ref<SpreadsheetGridHandle<Row>>; extra?: Partial<SpreadsheetGridProps<Row>> }) {
  const [rows, setRows] = useState<Row[]>(INITIAL);
  useEffect(() => {
    currentRows = rows;
  }, [rows]);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      rows={rows}
      onRowsChange={(next) => {
        rowsChanges += 1;
        setRows(next);
      }}
      columns={columns}
      rowKeyGetter={(row) => row.id}
      editMode="row"
      {...extra}
    />
  );
}

const setup = (extra?: Partial<SpreadsheetGridProps<Row>>) => {
  currentRows = INITIAL;
  rowsChanges = 0;
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const utils = render(<Harness gridRef={ref} extra={extra} />);
  const shell = utils.container.querySelector<HTMLElement>('.ssg-shell')!;
  return { ...utils, ref, shell };
};

const flush = async () => {
  await act(async () => {
    await new Promise((resolve) => setTimeout(resolve, 30));
  });
};
const editorInput = (container: HTMLElement) => container.querySelector<HTMLInputElement>('.ssg-cell-editor-input');
const strip = (container: HTMLElement) => container.querySelector<HTMLElement>('[data-ssg-row-edit-strip]');
const startEdit = (utils: ReturnType<typeof setup>, row: number, col: number) => {
  act(() => {
    utils.ref.current?.setActiveCell({ row, col });
  });
  fireEvent.keyDown(utils.shell, { key: 'F2' });
  return editorInput(utils.container)!;
};
const editingRowCells = (container: HTMLElement) =>
  Array.from(container.querySelectorAll<HTMLElement>('.ssg-body-row--row-editing .ssg-body-cell[data-ssg-col-key]'));
const cellText = (container: HTMLElement, row: number, key: string) =>
  container
    .querySelector<HTMLElement>(`.ssg-body-row[data-row-index="${row}"] .ssg-body-cell[data-ssg-col-key="${key}"]`)
    ?.textContent ?? null;

describe('editMode="row": 帯と下書き', () => {
  it('欄を開くと行の編集が始まり、帯(保存・取消)と行の印が出る。onRowEditStart は 1 回', async () => {
    const onRowEditStart = vi.fn();
    const utils = setup({ onRowEditStart });
    expect(strip(utils.container)).toBeNull();
    const input = startEdit(utils, 0, 1);
    expect(input).not.toBeNull();
    await flush();
    const bar = strip(utils.container);
    expect(bar).not.toBeNull();
    expect(bar?.getAttribute('role')).toBe('group');
    expect(bar?.getAttribute('aria-label')).toBe('行の編集');
    expect(bar?.querySelector('[data-ssg-row-edit-button="save"]')?.textContent).toContain('保存');
    expect(bar?.querySelector('[data-ssg-row-edit-button="cancel"]')?.textContent).toContain('取消');
    expect(editingRowCells(utils.container).length).toBeGreaterThan(0);
    expect(onRowEditStart).toHaveBeenCalledTimes(1);
    expect(onRowEditStart.mock.calls[0]?.[0]).toMatchObject({ rowKey: 1, rowIndex: 0, row: INITIAL[0] });
  });

  it('Tab は下書きへ書いて次の欄へ(rows は変えない)。Enter で 1 回の onRowsChange、帯は消える', async () => {
    const onRowEditStop = vi.fn<(params: GridRowEditStopParams<Row>) => void>();
    const utils = setup({ onRowEditStop });
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: 'ALPHA' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    expect(rowsChanges).toBe(0);
    // 下書きはセルに見える。
    expect(cellText(utils.container, 0, 'name')).toBe('ALPHA');
    const qty = editorInput(utils.container)!;
    expect(qty).not.toBeNull();
    expect(utils.ref.current?.getActiveCell?.() ?? null).toMatchObject({ row: 0, col: 2 });
    fireEvent.change(qty, { target: { value: '9' } });
    fireEvent.keyDown(qty, { key: 'Enter' });
    await flush();
    expect(rowsChanges).toBe(1);
    expect(currentRows[0]).toEqual({ id: 1, name: 'ALPHA', qty: 9, memo: '' });
    expect(currentRows[1]).toBe(INITIAL[1]);
    expect(strip(utils.container)).toBeNull();
    expect(onRowEditStop).toHaveBeenCalledTimes(1);
    expect(onRowEditStop.mock.calls[0]?.[0]).toMatchObject({ reason: 'save', changed: true, rowKey: 1 });
  });

  it('保存は元に戻す 1 回で行の全部の欄が戻る', async () => {
    const utils = setup();
    const input = startEdit(utils, 1, 1);
    fireEvent.change(input, { target: { value: 'BETA' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    const qty = editorInput(utils.container)!;
    fireEvent.change(qty, { target: { value: '20' } });
    fireEvent.keyDown(qty, { key: 'Enter' });
    await flush();
    expect(currentRows[1]).toEqual({ id: 2, name: 'BETA', qty: 20, memo: '' });
    act(() => {
      utils.ref.current?.undo();
    });
    await flush();
    expect(currentRows[1]).toEqual(INITIAL[1]);
  });

  it('変更の追跡(trackChanges)は保存したときだけ印を付ける(下書きの間は 0 件。1.20.0 の見直し)', async () => {
    const onChangesChange = vi.fn();
    const utils = setup({ trackChanges: true, onChangesChange });
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: 'ALPHA' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    expect(utils.ref.current?.getChanges().rowCount).toBe(0);
    expect(utils.container.querySelector('.ssg-body-cell--unsaved')).toBeNull();
    const qty = editorInput(utils.container)!;
    fireEvent.keyDown(qty, { key: 'Enter' });
    await flush();
    const changes = utils.ref.current?.getChanges();
    expect(changes?.rowCount).toBe(1);
    expect(changes?.rows[0]).toMatchObject({ rowKey: 1, columnKeys: ['name'] });
    expect(utils.container.querySelector('.ssg-body-row[data-row-index="0"] .ssg-body-cell--unsaved')).not.toBeNull();
  });

  it('Escape は行の編集を取り消す(rows は変えない・onRowEditStop は cancel)', async () => {
    const onRowEditStop = vi.fn<(params: GridRowEditStopParams<Row>) => void>();
    const utils = setup({ onRowEditStop });
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: 'X' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    expect(cellText(utils.container, 0, 'name')).toBe('X');
    const qty = editorInput(utils.container)!;
    fireEvent.keyDown(qty, { key: 'Escape' });
    await flush();
    expect(rowsChanges).toBe(0);
    expect(strip(utils.container)).toBeNull();
    expect(cellText(utils.container, 0, 'name')).toBe('alpha');
    expect(onRowEditStop.mock.calls.at(-1)?.[0]).toMatchObject({ reason: 'cancel', changed: true });
  });

  it('帯の「保存」と「取消」のボタン', async () => {
    const utils = setup();
    const input = startEdit(utils, 2, 3);
    fireEvent.change(input, { target: { value: 'メモ' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    // 最後の欄の Tab は帯の「保存」へ。
    const save = strip(utils.container)?.querySelector<HTMLButtonElement>('[data-ssg-row-edit-button="save"]');
    expect(save).toBeTruthy();
    expect(document.activeElement).toBe(save);
    fireEvent.click(save!);
    await flush();
    expect(rowsChanges).toBe(1);
    expect(currentRows[2]?.memo).toBe('メモ');
  });
});

describe('editMode="row": validateRow', () => {
  it('通らなければ保存せず、帯にメッセージ・エラーの欄に印。直せば保存できる', async () => {
    const utils = setup({ validateRow });
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: '' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await flush();
    expect(rowsChanges).toBe(0);
    const bar = strip(utils.container);
    expect(bar?.textContent).toContain('名前は必須です');
    expect(utils.container.querySelectorAll('.ssg-body-cell--row-edit-error[data-ssg-col-key="name"]').length).toBeGreaterThan(0);
    // エラーの欄が開いたまま。
    const again = editorInput(utils.container)!;
    expect(again).not.toBeNull();
    fireEvent.change(again, { target: { value: 'ok' } });
    fireEvent.keyDown(again, { key: 'Enter' });
    await flush();
    expect(rowsChanges).toBe(1);
    expect(currentRows[0]?.name).toBe('ok');
    expect(strip(utils.container)).toBeNull();
  });
});

describe('editMode="row": 通らないまま行を出ようとしたとき', () => {
  it('ほかの行を押して留まったら、エラーの欄(同じ欄)のエディタにフォーカスが戻る(1.20.0 の実ブラウザの確かめ)', async () => {
    const utils = setup({ validateRow });
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: '' } });
    const other = utils.container.querySelector<HTMLElement>('.ssg-body-row[data-row-index="1"] .ssg-body-cell[data-ssg-col-key="qty"]')!;
    fireEvent.pointerDown(other, { button: 0, pointerId: 1, isPrimary: true });
    fireEvent.mouseDown(other, { button: 0 });
    fireEvent.pointerUp(other, { button: 0, pointerId: 1, isPrimary: true });
    fireEvent.mouseUp(other, { button: 0 });
    fireEvent.click(other, { button: 0 });
    await flush();
    expect(rowsChanges).toBe(0);
    expect(strip(utils.container)?.textContent).toContain('名前は必須です');
    const reopened = editorInput(utils.container);
    expect(reopened).not.toBeNull();
    expect(reopened?.closest('.ssg-body-row, .ssg-cell-editor')).not.toBeNull();
    expect(utils.ref.current?.getActiveCell()).toEqual({ row: 0, col: 1 });
    expect(document.activeElement).toBe(reopened);
  });

  it('見出しのフィルター欄を押して留まったら、欄は開かずに帯の「保存」へフォーカスを移す(2.0.2 / 総点検 P1-03)', async () => {
    const utils = setup({
      validateRow,
      headerFilters: true,
      columns: columns.map((column) => (column.key === 'memo' ? { ...column, filterType: 'text' as const } : column)),
    });
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: '' } });
    const filterInput = utils.container.querySelector<HTMLInputElement>(
      '[data-ssg-header-filter-key="memo"] input.ssg-header-filter-input',
    )!;
    expect(filterInput).not.toBeNull();
    const down = fireEvent.pointerDown(filterInput, { button: 0, pointerId: 1, isPrimary: true });
    const mouseDown = fireEvent.mouseDown(filterInput, { button: 0 });
    fireEvent.pointerUp(filterInput, { button: 0, pointerId: 1, isPrimary: true });
    fireEvent.mouseUp(filterInput, { button: 0 });
    fireEvent.click(filterInput, { button: 0 });
    await flush();
    // 押したことにならない(フィルター欄へフォーカスが行かない)。
    expect(down || mouseDown).toBe(false);
    expect(rowsChanges).toBe(0);
    expect(strip(utils.container)?.textContent).toContain('名前は必須です');
    // 欄のエディタは開かず、帯の「保存」にフォーカス(続けて打った文字がセルに入らない)。
    expect(editorInput(utils.container)).toBeNull();
    const save = strip(utils.container)?.querySelector<HTMLElement>('[data-ssg-row-edit-button="save"]') ?? null;
    expect(save).not.toBeNull();
    expect(document.activeElement).toBe(save);
    expect(strip(utils.container)?.hasAttribute('data-ssg-flash')).toBe(true);
    // 欄に打っているつもりで続けた文字の後の Space(変換)/ Enter では「保存」を押さない(押すと最初のエラーの欄が開き、続きの
    //   文字がセルに入っていた。別視点の見直し)。
    fireEvent.keyDown(save!, { key: 'y' });
    fireEvent.keyDown(save!, { key: ' ' });
    fireEvent.click(save!, { detail: 0 });
    fireEvent.keyDown(save!, { key: 'Enter' });
    fireEvent.click(save!, { detail: 0 });
    await flush();
    expect(editorInput(utils.container)).toBeNull();
    expect(rowsChanges).toBe(0);
    expect(document.activeElement).toBe(save);
    // Tab で外した後は、ふつうにボタンとして働く(Shift+Tab で「保存」へ戻り Enter で押すと最初のエラーの欄が開く)。
    fireEvent.keyDown(save!, { key: 'Tab' });
    const cancel = strip(utils.container)?.querySelector<HTMLElement>('[data-ssg-row-edit-button="cancel"]') ?? null;
    expect(document.activeElement).toBe(cancel);
    fireEvent.keyDown(cancel!, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(save);
    fireEvent.click(save!, { detail: 0 });
    await flush();
    expect(editorInput(utils.container)).not.toBeNull();
  });
});

describe('editMode="row": ハンドル', () => {
  it('stopRowEdit() は保存、stopRowEdit({ cancel: true }) は取り消し。行の編集が無ければ false', async () => {
    const utils = setup();
    expect(utils.ref.current?.stopRowEdit()).toBe(false);
    let input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: 'saved' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    let result: boolean | undefined;
    act(() => {
      result = utils.ref.current?.stopRowEdit();
    });
    await flush();
    expect(result).toBe(true);
    expect(currentRows[0]?.name).toBe('saved');
    input = startEdit(utils, 1, 1);
    fireEvent.change(input, { target: { value: 'dropped' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    act(() => {
      result = utils.ref.current?.stopRowEdit({ cancel: true });
    });
    await flush();
    expect(result).toBe(true);
    expect(currentRows[1]?.name).toBe('beta');
    expect(strip(utils.container)).toBeNull();
  });

  it('setCellValues で編集中の行へ書いた欄は下書きへ(保存まで rows は変えない)。ほかの行はそのまま書く', async () => {
    const utils = setup();
    const input = startEdit(utils, 0, 1);
    fireEvent.change(input, { target: { value: 'draft' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    act(() => {
      utils.ref.current?.setCellValues([
        { rowKey: 1, columnKey: 'memo', value: 'from api' },
        { rowKey: 2, columnKey: 'memo', value: 'other' },
      ]);
    });
    await flush();
    expect(rowsChanges).toBe(1);
    expect(currentRows[0]).toBe(INITIAL[0]);
    expect(currentRows[1]?.memo).toBe('other');
    expect(cellText(utils.container, 0, 'memo')).toBe('from api');
    expect(cellText(utils.container, 0, 'name')).toBe('draft');
    act(() => {
      utils.ref.current?.stopRowEdit();
    });
    await flush();
    expect(currentRows[0]).toEqual({ id: 1, name: 'draft', qty: 1, memo: 'from api' });
  });
});

describe('editMode="row": serverSide とページ送り(1.20.0 の見直し)', () => {
  it('2 ページ目の編集中の行へ setCellValues で書いた欄は下書きへ(保存で updateRows 1 回)', async () => {
    const serverRows: Row[] = Array.from({ length: 6 }, (_, i) => ({ id: i + 1, name: `r${i + 1}`, qty: i, memo: '' }));
    const updateRows = vi.fn<(params: ServerSideUpdateRowsParams<Row>) => Promise<void>>(() => Promise.resolve());
    const dataSource: ServerSideDataSource<Row> = {
      getRows: (params) =>
        Promise.resolve({ rows: serverRows.slice(params.startIndex, params.endIndex), totalRowCount: serverRows.length }),
      updateRows,
    };
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const utils = render(
      <SpreadsheetGrid
        ref={ref}
        columns={columns}
        dataSource={dataSource}
        rowKeyGetter={(row) => row.id}
        editMode="row"
        pagination={{ pageSize: 2 }}
      />,
    );
    await flush();
    act(() => {
      ref.current?.setPage(1);
    });
    await flush();
    const shell = utils.container.querySelector<HTMLElement>('.ssg-shell')!;
    act(() => {
      ref.current?.setActiveCell({ row: 2, col: 1 });
    });
    fireEvent.keyDown(shell, { key: 'F2' });
    const input = editorInput(utils.container)!;
    expect(input).not.toBeNull();
    fireEvent.change(input, { target: { value: 'draft' } });
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    act(() => {
      ref.current?.setCellValues([{ rowKey: 3, columnKey: 'memo', value: 'from api' }]);
    });
    await flush();
    expect(updateRows).not.toHaveBeenCalled();
    // 行の data-row-index はページの中の番号。
    expect(cellText(utils.container, 0, 'memo')).toBe('from api');
    expect(cellText(utils.container, 0, 'name')).toBe('draft');
    act(() => {
      ref.current?.stopRowEdit();
    });
    await flush();
    expect(updateRows).toHaveBeenCalledTimes(1);
    expect(updateRows.mock.calls[0]?.[0].updates.map((change) => change.row)).toEqual([
      { id: 3, name: 'draft', qty: 2, memo: 'from api' },
    ]);
  });
});

describe('editMode="row": まとめて書く操作', () => {
  it('編集中の行の Delete は下書きへ(rows は変えない)', async () => {
    const utils = setup();
    const input = startEdit(utils, 0, 3);
    fireEvent.change(input, { target: { value: 'kept' } });
    // 最後の欄の Tab で帯の「保存」へ(エディタは閉じる)。同じ行の数量を選んで Delete。
    fireEvent.keyDown(input, { key: 'Tab' });
    await flush();
    expect(editorInput(utils.container)).toBeNull();
    act(() => {
      utils.ref.current?.selectRange({ start: { row: 0, col: 2 }, end: { row: 0, col: 2 } });
    });
    await flush();
    fireEvent.keyDown(utils.shell, { key: 'Delete' });
    await flush();
    expect(rowsChanges).toBe(0);
    expect(cellText(utils.container, 0, 'qty')).toBe('');
    expect(cellText(utils.container, 0, 'memo')).toBe('kept');
    expect(strip(utils.container)).not.toBeNull();
  });

  it('validateRow: ほかの行への貼り付けは通らない行を書かない(案内)', async () => {
    const utils = setup({ validateRow, editMode: 'cell' });
    act(() => {
      utils.ref.current?.selectRange({ start: { row: 0, col: 2 }, end: { row: 1, col: 2 } });
    });
    const event = new Event('paste', { bubbles: true, cancelable: true }) as ClipboardEvent;
    Object.defineProperty(event, 'clipboardData', {
      value: { getData: (type: string) => (type === 'text/plain' ? '5\n-1' : '') },
    });
    act(() => {
      utils.shell.dispatchEvent(event);
    });
    await flush();
    // 1 行目は 5、2 行目は -1 = 0 以上でないので書かない。
    expect(rowsChanges).toBe(1);
    expect(currentRows[0]?.qty).toBe(5);
    expect(currentRows[1]?.qty).toBe(2);
    expect(utils.container.querySelector('.ssg-grid-notice, [data-ssg-notice]')?.textContent ?? document.body.textContent).toContain('検査を通らない');
  });
});

describe('validateRow だけ(editMode="cell")', () => {
  it('セルの確定で行が通らなくなるなら書かずに開いたまま', async () => {
    const utils = setup({ validateRow, editMode: 'cell' });
    const input = startEdit(utils, 0, 2);
    fireEvent.change(input, { target: { value: '-5' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await flush();
    expect(rowsChanges).toBe(0);
    expect(strip(utils.container)).toBeNull();
    expect(editorInput(utils.container)).not.toBeNull();
  });
});

describe('/lite で rowEdit の機能が無いとき', () => {
  it('editMode="row" はセル単位の編集のまま(帯は出ない)。開発時に機能の名前を知らせる', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const Grid = createSpreadsheetGrid({ features: standardFeatures });
    let rows = INITIAL;
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const utils = render(
      <Grid
        ref={ref}
        rows={rows}
        onRowsChange={(next: Row[]) => {
          rows = next;
        }}
        columns={columns}
        rowKeyGetter={(row: Row) => row.id}
        editMode="row"
      />,
    );
    const shell = utils.container.querySelector<HTMLElement>('.ssg-shell')!;
    act(() => {
      ref.current?.setActiveCell({ row: 0, col: 1 });
    });
    fireEvent.keyDown(shell, { key: 'F2' });
    const input = editorInput(utils.container)!;
    fireEvent.change(input, { target: { value: 'cell' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    await flush();
    expect(rows[0]?.name).toBe('cell');
    expect(strip(utils.container)).toBeNull();
    expect(warn.mock.calls.some((call) => String(call[0]).includes('rowEditFeature'))).toBe(true);
  });
});

void clipboardText;