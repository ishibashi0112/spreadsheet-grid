// 追加(2.2.0 / 行の追加と削除・メモの書き込み): 命令的 API の insertRows / deleteRows / getCellNotes / setCellNotes と
//   getCapabilities の insertRows / deleteRows / editNotes の結合テストです。使える条件(標準の右クリックと同じ)・値の規則
//   (貼り付けと同じ)・元に戻す 1 回・変更の追跡の印・足した行の選択・メモの通知(前の変更を重ねた配列)・外したハンドルを固定します。
// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { render, cleanup, act } from '@testing-library/react';
import { createRef, useEffect, useState } from 'react';
import type { Ref } from 'react';
import { SpreadsheetGrid } from './SpreadsheetGrid';
import { installJsdomLayoutStubs } from './testing';
import type {
  GridCellNote,
  GridCellNoteChange,
  GridColumn,
  SpreadsheetGridHandle,
  SpreadsheetGridProps,
} from './model/gridTypes';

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

type Row = { id: number; name: string; qty: number; status: string; note?: string; parent?: number | null };
const initialRows = (): Row[] => [
  { id: 1, name: 'alpha', qty: 5, status: 'open' },
  { id: 2, name: 'beta', qty: 12, status: 'done' },
  { id: 3, name: 'gamma', qty: 30, status: 'open' },
];
const columns: GridColumn<Row>[] = [
  { key: 'name', title: '名前', width: 160, editable: true },
  {
    key: 'qty',
    title: '数量',
    width: 100,
    editable: true,
    editor: { type: 'number', min: 0 },
    validationMode: 'reject',
  },
  {
    key: 'status',
    title: '状態',
    width: 100,
    editable: true,
    editor: {
      type: 'select',
      options: [
        { value: 'open', label: '未着手' },
        { value: 'done', label: '完了' },
      ],
    },
  },
  { key: 'note', title: '備考', width: 120, readOnly: true },
];

let currentRows: Row[] = [];
let nextId = 100;
const createRow = (): Row => ({ id: nextId++, name: '', qty: 0, status: 'open' });

function Harness({ gridRef, extra }: { gridRef: Ref<SpreadsheetGridHandle<Row>>; extra?: Partial<SpreadsheetGridProps<Row>> }) {
  const [rows, setRows] = useState<Row[]>(initialRows);
  useEffect(() => {
    currentRows = rows;
  }, [rows]);
  return (
    <SpreadsheetGrid
      ref={gridRef}
      columns={columns}
      rows={rows}
      onRowsChange={setRows}
      rowKeyGetter={(row) => row.id}
      createRow={createRow}
      {...extra}
    />
  );
}

const setup = (extra?: Partial<SpreadsheetGridProps<Row>>) => {
  nextId = 100;
  const ref = createRef<SpreadsheetGridHandle<Row>>();
  const utils = render(<Harness gridRef={ref} extra={extra} />);
  return { ...utils, ref };
};

describe('insertRows', () => {
  it('既定は末尾に 1 行。値は貼り付けと同じ規則で入れ、元に戻す 1 回で消える。足した行のセルを選ぶ', () => {
    const { ref } = setup();
    let result: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    act(() => {
      result = ref.current!.insertRows({ values: [{ name: 'delta', qty: '１,２００', status: '完了' }] });
    });
    expect(result).toEqual({ inserted: 1, rowKeys: [100], skipped: [], marked: [] });
    expect(currentRows.map((row) => [row.id, row.name, row.qty, row.status])).toEqual([
      [1, 'alpha', 5, 'open'],
      [2, 'beta', 12, 'done'],
      [3, 'gamma', 30, 'open'],
      [100, 'delta', 1200, 'done'],
    ]);
    // 足した行のセル(アクティブセルが無ければ最初のデータの列)を選ぶ。
    expect(ref.current!.getActiveCell()).toEqual({ row: 3, col: 0 });
    act(() => {
      ref.current!.undo();
    });
    expect(currentRows).toEqual(initialRows());
    expect(ref.current!.canUndo()).toBe(false);
  });

  it('count で空の行をまとめて足す。before / after は行のキーの前 / 後ろ(両方なら before)', () => {
    const { ref } = setup();
    act(() => {
      ref.current!.insertRows({ count: 2, after: 1 });
    });
    expect(currentRows.map((row) => row.id)).toEqual([1, 100, 101, 2, 3]);
    act(() => {
      ref.current!.insertRows({ before: 3, after: 1 });
    });
    expect(currentRows.map((row) => row.id)).toEqual([1, 100, 101, 2, 102, 3]);
    // 2 回の挿入は元に戻す 2 回。
    act(() => {
      ref.current!.undo();
    });
    expect(currentRows.map((row) => row.id)).toEqual([1, 100, 101, 2, 3]);
  });

  it('続けて呼ぶと(描く前でも)前の挿入に重ねる', () => {
    const { ref } = setup();
    act(() => {
      ref.current!.insertRows({ values: [{ name: 'x' }] });
      ref.current!.insertRows({ values: [{ name: 'y' }], before: 2 });
    });
    expect(currentRows.map((row) => row.name)).toEqual(['alpha', 'y', 'beta', 'gamma', 'x']);
  });

  it('入れなかった値は行の番号・列・理由で返す(行は足す)。検査の mark は marked に', () => {
    const { ref } = setup({
      columns: columns.map((column) =>
        column.key === 'name' ? { ...column, validate: ({ value }) => (value === 'bad' ? '使えない名前' : true), validationMode: 'mark' as const } : column,
      ),
    });
    let result: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    act(() => {
      result = ref.current!.insertRows({
        values: [
          { name: 'bad', nope: 1, note: 'x', status: 'blocked' },
          { qty: -1, status: 'open' },
        ],
      });
    });
    expect(result?.inserted).toBe(2);
    expect(result?.rowKeys).toEqual([100, 101]);
    // status: 'open' は作った行と同じ値なので理由に出さない。
    expect(result?.skipped.map((skip) => `${skip.index}.${skip.columnKey}:${skip.reason}`)).toEqual([
      '0.nope:noColumn',
      '0.note:readOnly',
      '0.status:notOption',
      '1.qty:invalid',
    ]);
    expect(result?.marked).toEqual([{ rowKey: 100, columnKey: 'name', message: '使えない名前' }]);
    expect(currentRows.slice(3).map((row) => [row.name, row.qty])).toEqual([
      ['bad', 0],
      ['', 0],
    ]);
  });

  it('rowKeyGetter の無い表で続けて足すと、marked の行のキーは足した位置(2.2.0 の見直し R1-05)', () => {
    const { ref } = setup({
      rowKeyGetter: undefined,
      columns: columns.map((column) =>
        column.key === 'name' ? { ...column, validate: ({ value }) => (value === 'bad' ? '使えない名前' : true), validationMode: 'mark' as const } : column,
      ),
    });
    let second: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    act(() => {
      ref.current!.insertRows();
      second = ref.current!.insertRows({ values: [{ name: 'bad' }] });
    });
    expect(second?.rowKeys).toEqual([4]);
    expect(second?.marked).toEqual([{ rowKey: 4, columnKey: 'name', message: '使えない名前' }]);
    expect(currentRows.map((row) => row.name)).toEqual(['alpha', 'beta', 'gamma', '', 'bad']);
  });

  it('dryRun は足さずに同じ結果(rowKeys は空)。0 行は何もしない', () => {
    const { ref } = setup();
    let dry: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    let none: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    act(() => {
      dry = ref.current!.insertRows({ values: [{ name: 'a' }, { status: 'blocked' }], dryRun: true });
      none = ref.current!.insertRows({ count: 0 });
    });
    expect(dry).toEqual({
      inserted: 2,
      rowKeys: [],
      skipped: [{ index: 1, columnKey: 'status', reason: 'notOption', message: undefined }],
      marked: [],
    });
    expect(none).toEqual({ inserted: 0, rowKeys: [], skipped: [], marked: [] });
    expect(currentRows).toEqual(initialRows());
    expect(ref.current!.canUndo()).toBe(false);
  });

  it('足せない表・読み込み中・多すぎる・位置の行が無いときは reason を返して何もしない', () => {
    const blockedReason = (extra: Partial<SpreadsheetGridProps<Row>>, options?: Parameters<SpreadsheetGridHandle<Row>['insertRows']>[0]) => {
      const { ref, unmount } = setup(extra);
      let result: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
      act(() => {
        result = ref.current!.insertRows(options);
      });
      unmount();
      return result?.reason;
    };
    expect(blockedReason({ createRow: undefined })).toBe('unavailable');
    // readOnly の間は表の作りでなく今の状態(2.2.0 の見直し R2-06)。
    expect(blockedReason({ readOnly: true })).toBe('readOnly');
    expect(blockedReason({ onRowsChange: undefined })).toBe('unavailable');
    expect(blockedReason({ columns: columns.map((column) => (column.key === 'status' ? { ...column, rowGroup: true } : column)) })).toBe(
      'unavailable',
    );
    expect(blockedReason({ treeData: { getParentKey: (row) => row.parent ?? null, column: 'name' } })).toBe('unavailable');
    expect(blockedReason({ loading: true })).toBe('busy');
    expect(blockedReason({}, { count: 1001 })).toBe('tooMany');
    expect(blockedReason({}, { after: 99 })).toBe('notShown');
    expect(
      blockedReason({ enableGlobalFilter: true, initialState: { filters: { globalText: 'gamma' } } }, { before: 1 }),
    ).toBe('notShown');
    expect(currentRows).toEqual(initialRows());
  });

  it('変更の追跡({ rows: true })では足した行に追加の印', () => {
    const { ref } = setup({ trackChanges: { rows: true } });
    act(() => {
      ref.current!.insertRows({ values: [{ name: 'new' }] });
    });
    const changes = ref.current!.getChanges();
    expect(changes.addedCount).toBe(1);
    expect(changes.added?.map((entry) => entry.rowKey)).toEqual([100]);
  });
});

describe('deleteRows', () => {
  it('見えている行を消す(重複は 1 回・無いキーと絞り込みで外れた行は notShown)。元に戻す 1 回', () => {
    const { ref } = setup({ enableGlobalFilter: true, initialState: { filters: { globalText: 'a' } } });
    // 'a' は alpha / beta / gamma すべてに当たる。
    let result: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    act(() => {
      result = ref.current!.deleteRows([3, 1, 3, 99]);
    });
    // 消した行は渡したキーの順。
    expect(result).toEqual({
      deleted: 2,
      rows: [expect.objectContaining({ id: 3 }), expect.objectContaining({ id: 1 })],
      skipped: [{ rowKey: 99, reason: 'notShown' }],
    });
    expect(currentRows.map((row) => row.id)).toEqual([2]);
    act(() => {
      ref.current!.undo();
    });
    expect(currentRows).toEqual(initialRows());
  });

  it('絞り込みで外れた行は消さない。消した後は最初の行の位置のセルを選ぶ', () => {
    const { ref } = setup({ enableGlobalFilter: true, initialState: { filters: { globalText: 'ta' } } });
    // 'ta' は beta だけ(alpha / gamma は外れている)。
    act(() => {
      ref.current!.selectCell(0, 1);
    });
    let result: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    act(() => {
      result = ref.current!.deleteRows([1, 2]);
    });
    expect(result).toEqual({ deleted: 1, rows: [expect.objectContaining({ id: 2 })], skipped: [{ rowKey: 1, reason: 'notShown' }] });
    expect(currentRows.map((row) => row.id)).toEqual([1, 3]);
  });

  it('dryRun は消さずに数だけ。消せない表と読み込み中は reason', () => {
    const { ref, unmount } = setup();
    let dry: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    act(() => {
      dry = ref.current!.deleteRows([1, 2], { dryRun: true });
    });
    expect(dry).toEqual({ deleted: 2, rows: [expect.objectContaining({ id: 1 }), expect.objectContaining({ id: 2 })], skipped: [] });
    expect(currentRows).toEqual(initialRows());
    unmount();
    const reasonOf = (extra: Partial<SpreadsheetGridProps<Row>>) => {
      const view = setup(extra);
      let result: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
      act(() => {
        result = view.ref.current!.deleteRows([1]);
      });
      view.unmount();
      return result?.reason;
    };
    expect(reasonOf({ readOnly: true })).toBe('readOnly');
    expect(reasonOf({ onRowsChange: undefined })).toBe('unavailable');
    expect(reasonOf({ treeData: { getParentKey: (row) => row.parent ?? null, column: 'name' } })).toBe('unavailable');
    expect(reasonOf({ loading: true })).toBe('busy');
    // 行グルーピングの表は消せる(足せない)。createRow が無くても消せる。
    expect(reasonOf({ createRow: undefined })).toBeUndefined();
  });

  it('rowKeyGetter の無い表(キーは位置)は、前の変更が描かれる前に続けて呼ぶと busy(別の行を消さない。2.2.0 の見直し R1-02)', () => {
    const { ref } = setup({ rowKeyGetter: undefined });
    let first: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    let second: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    let inserted: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    act(() => {
      first = ref.current!.deleteRows([0]);
      second = ref.current!.deleteRows([2]);
      inserted = ref.current!.insertRows({ values: [{ name: 'x' }], before: 1 });
    });
    expect(first?.deleted).toBe(1);
    expect(second).toEqual({ deleted: 0, rows: [], skipped: [], reason: 'busy' });
    expect(inserted?.reason).toBe('busy');
    expect(currentRows.map((row) => row.id)).toEqual([2, 3]);
    // 描いた後なら位置で引ける。
    act(() => {
      second = ref.current!.deleteRows([1]);
    });
    expect(second?.rows.map((row) => row.id)).toEqual([3]);
    expect(currentRows.map((row) => row.id)).toEqual([2]);
  });

  it('続けて呼ぶと前の削除に重ねる', () => {
    const { ref } = setup();
    let second: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    act(() => {
      ref.current!.deleteRows([1]);
      second = ref.current!.deleteRows([3]);
    });
    expect(currentRows.map((row) => row.id)).toEqual([2]);
    expect(second?.rows.map((row) => row.id)).toEqual([3]);
  });
});

// 追加(2.2.0 の実アプリの点検): 足した行・消した後の選び方、編集中、ページ送り、行のグループ、キーの無い表の dryRun。
describe('insertRows / deleteRows の選び方(2.2.0 の実アプリの点検)', () => {
  it('insertRows は足した行のうち表示にある最初の行を選び、どれも表示に無ければ選択を動かさない(D1-03 / D2-06)', () => {
    // 'a' は alpha / beta / gamma すべてに当たる。
    const { ref } = setup({ enableGlobalFilter: true, initialState: { filters: { globalText: 'a' } } });
    act(() => {
      ref.current!.selectCell(0, 1);
    });
    act(() => {
      ref.current!.insertRows({ values: [{ name: 'zzz' }, { name: 'ab' }] });
    });
    // 'zzz' は絞り込みで隠れ、'ab' が 4 行目に出る。
    expect(currentRows.map((row) => row.id)).toEqual([1, 2, 3, 100, 101]);
    expect(ref.current!.getActiveCell()).toEqual({ row: 3, col: 1 });
    act(() => {
      ref.current!.insertRows({ values: [{ name: 'yyy' }] });
    });
    expect(currentRows).toHaveLength(6);
    expect(ref.current!.getActiveCell()).toEqual({ row: 3, col: 1 });
  });

  it('人が打っている間は insertRows / deleteRows が選択を動かさない(D1-01 / D1-02 / D3-11)', () => {
    const { ref, container } = setup();
    act(() => {
      ref.current!.selectCell(1, 0);
    });
    act(() => {
      ref.current!.startEditing();
    });
    expect(container.querySelector('.ssg-root input')).not.toBeNull();
    act(() => {
      ref.current!.insertRows({ values: [{ name: 'x' }] });
    });
    act(() => {
      ref.current!.deleteRows([3]);
    });
    expect(currentRows.map((row) => row.id)).toEqual([1, 2, 100]);
    expect(ref.current!.getActiveCell()).toEqual({ row: 1, col: 0 });
    expect(container.querySelector('.ssg-root input')).not.toBeNull();
  });

  it('deleteRows はほかのページの行なら、そのページへ替えて最初の行の位置を選ぶ(D1-04 / D4-02)', () => {
    const { ref } = setup({ pagination: { pageSize: 2 } });
    act(() => {
      ref.current!.insertRows({ count: 2 });
    });
    // 1, 2 | 3, 100 | 101
    act(() => {
      ref.current!.setPage(0);
    });
    act(() => {
      ref.current!.selectCell(0, 1);
    });
    act(() => {
      ref.current!.deleteRows([100]);
    });
    expect(currentRows.map((row) => row.id)).toEqual([1, 2, 3, 101]);
    expect(ref.current!.getPageInfo()?.page).toBe(1);
    // ハンドルの行の番号は通し番号(100 を消した位置には 101 が来る)。
    expect(ref.current!.getActiveCell()).toEqual({ row: 3, col: 1 });
    expect(ref.current!.getRowKey(3)).toBe(101);
  });

  it('行のグループの表で、アクティブセルが無ければ最初のデータの列を選ぶ(自動グループの列ではない。D2-07)', () => {
    const grouped = columns.map((column) => (column.key === 'status' ? { ...column, rowGroup: true } : column));
    const { ref } = setup({ columns: grouped });
    act(() => {
      ref.current!.expandAllGroups();
    });
    act(() => {
      ref.current!.deleteRows([2]);
    });
    expect(currentRows.map((row) => row.id)).toEqual([1, 3]);
    const col = ref.current!.getActiveCell()?.col;
    expect(col).toBe(ref.current!.getColIndex('name'));
    expect(col).toBeGreaterThan(0);
  });

  it('rowKeyGetter の無い表は、前の変更が描かれる前の dryRun も busy(D3-04)', () => {
    const { ref } = setup({ rowKeyGetter: undefined });
    let dryInsert: ReturnType<SpreadsheetGridHandle<Row>['insertRows']> | undefined;
    let dryDelete: ReturnType<SpreadsheetGridHandle<Row>['deleteRows']> | undefined;
    act(() => {
      ref.current!.deleteRows([0]);
      dryInsert = ref.current!.insertRows({ values: [{ name: 'x' }], before: 1, dryRun: true });
      dryDelete = ref.current!.deleteRows([1], { dryRun: true });
    });
    expect(dryInsert?.reason).toBe('busy');
    expect(dryDelete?.reason).toBe('busy');
    // 描いた後なら位置で引ける。
    act(() => {
      dryDelete = ref.current!.deleteRows([1], { dryRun: true });
    });
    expect(dryDelete?.rows.map((row) => row.id)).toEqual([3]);
    expect(ref.current!.getCapabilities().stableRowKeys).toBe(false);
  });
});

describe('getCellNotes / setCellNotes', () => {
  type NotesHarnessProps = {
    gridRef: Ref<SpreadsheetGridHandle<Row>>;
    initialNotes: GridCellNote[];
    onChange?: ((next: GridCellNote[], change: GridCellNoteChange) => void) | undefined;
    writable?: boolean;
  };
  let currentNotes: GridCellNote[] = [];
  const changes: GridCellNoteChange[] = [];
  function NotesHarness({ gridRef, initialNotes, writable = true }: NotesHarnessProps) {
    const [notes, setNotes] = useState<GridCellNote[]>(initialNotes);
    useEffect(() => {
      currentNotes = notes;
    }, [notes]);
    return (
      <SpreadsheetGrid
        ref={gridRef}
        columns={columns}
        rows={initialRows()}
        rowKeyGetter={(row) => row.id}
        cellNotes={notes}
        onCellNotesChange={
          writable
            ? (next, change) => {
                changes.push(change);
                setNotes(next);
              }
            : undefined
        }
      />
    );
  }
  const setupNotes = (initialNotes: GridCellNote[], writable = true) => {
    changes.length = 0;
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    const utils = render(<NotesHarness gridRef={ref} initialNotes={initialNotes} writable={writable} />);
    return { ...utils, ref };
  };

  it('getCellNotes は効いているメモだけ(同じセルは後のもの・空は除く)', () => {
    const notes: GridCellNote[] = [
      { rowKey: 1, columnKey: 'name', text: '古い' },
      { rowKey: 1, columnKey: 'name', text: '新しい' },
      { rowKey: 2, columnKey: 'qty', text: '   ' },
      { rowKey: 3, columnKey: 'status', text: '確認', readOnly: true },
    ];
    const { ref } = setupNotes(notes);
    expect(ref.current!.getCellNotes()).toEqual([notes[1], notes[3]]);
  });

  it('足す・直す・消すを 1 つずつ知らせ(next は前の変更を重ねた配列)、元に戻すには入れない', () => {
    const { ref } = setupNotes([{ rowKey: 2, columnKey: 'qty', text: '多い?' }]);
    let result: ReturnType<SpreadsheetGridHandle<Row>['setCellNotes']> | undefined;
    act(() => {
      result = ref.current!.setCellNotes([
        { rowKey: 1, columnKey: 'name', text: '確認する' },
        { rowKey: 2, columnKey: 'qty', text: '多い' },
        { rowKey: 1, columnKey: 'status', text: '  ' },
      ]);
    });
    // 最後は無いメモを空にする = 変わらない。
    expect(result).toEqual({ written: 2, skipped: [{ rowKey: 1, columnKey: 'status', reason: 'unchanged' }] });
    expect(changes.map((change) => change.type)).toEqual(['add', 'edit']);
    expect(currentNotes).toEqual([
      { rowKey: 2, columnKey: 'qty', text: '多い' },
      { rowKey: 1, columnKey: 'name', text: '確認する' },
    ]);
    expect(ref.current!.canUndo()).toBe(false);
    act(() => {
      result = ref.current!.setCellNotes([{ rowKey: 2, columnKey: 'qty', text: '' }]);
    });
    expect(result).toEqual({ written: 1, skipped: [] });
    expect(changes.at(-1)?.type).toBe('delete');
    expect(ref.current!.getCellNotes()).toEqual([{ rowKey: 1, columnKey: 'name', text: '確認する' }]);
  });

  it('続けて呼ぶと(描く前でも)前の書き込みに重ねる', () => {
    const { ref } = setupNotes([]);
    act(() => {
      ref.current!.setCellNotes([{ rowKey: 1, columnKey: 'name', text: 'a' }]);
      ref.current!.setCellNotes([{ rowKey: 2, columnKey: 'name', text: 'b' }]);
    });
    expect(currentNotes.map((note) => note.text)).toEqual(['a', 'b']);
  });

  it('親がメモを後で入れる(間に notes の変わらない描き直しがある)ときも前の書き込みに重ねる(2.2.0 の見直し R1-01)', () => {
    const received: GridCellNote[][] = [];
    const ref = createRef<SpreadsheetGridHandle<Row>>();
    // 親の持つ配列(描き直しても同じ参照)。
    const notes: GridCellNote[] = [];
    const rows = initialRows();
    const grid = (tick: number) => (
      <SpreadsheetGrid
        ref={ref}
        columns={columns}
        rows={rows}
        rowKeyGetter={(row) => row.id}
        cellNotes={notes}
        onCellNotesChange={(next) => {
          received.push(next);
        }}
        rowHeight={30 + tick}
      />
    );
    const { rerender } = render(grid(0));
    act(() => {
      ref.current!.setCellNotes([{ rowKey: 1, columnKey: 'name', text: 'a' }]);
    });
    // 親はまだ入れていない(保存の後で入れるなど)。notes の変わらない描き直し。
    rerender(grid(1));
    act(() => {
      ref.current!.setCellNotes([{ rowKey: 2, columnKey: 'name', text: 'b' }]);
    });
    expect(received.at(-1)?.map((note) => note.text)).toEqual(['a', 'b']);
    expect(ref.current!.getCellNotes().map((note) => note.text)).toEqual(['a', 'b']);
  });

  it('書かなかったメモは理由つき(無い行・無い列・合成列・読み取り専用のメモ)。dryRun は知らせない', () => {
    const { ref } = setupNotes([{ rowKey: 3, columnKey: 'status', text: '確認', readOnly: true }]);
    let result: ReturnType<SpreadsheetGridHandle<Row>['setCellNotes']> | undefined;
    act(() => {
      result = ref.current!.setCellNotes(
        [
          { rowKey: 99, columnKey: 'name', text: 'x' },
          { rowKey: 1, columnKey: 'nope', text: 'x' },
          { rowKey: 3, columnKey: 'status', text: '直す' },
          { rowKey: 1, columnKey: 'qty', text: 'ok' },
        ],
        { dryRun: true },
      );
    });
    expect(result).toEqual({
      written: 1,
      skipped: [
        { rowKey: 99, columnKey: 'name', reason: 'notShown' },
        { rowKey: 1, columnKey: 'nope', reason: 'noColumn' },
        { rowKey: 3, columnKey: 'status', reason: 'readOnly' },
      ],
    });
    expect(changes).toEqual([]);
  });

  it('onCellNotesChange が無い表は読むだけ(editNotes: false・書くと readOnly)', () => {
    const { ref } = setupNotes([{ rowKey: 1, columnKey: 'name', text: 'メモ' }], false);
    expect(ref.current!.getCapabilities().editNotes).toBe(false);
    expect(ref.current!.getCellNotes()).toEqual([{ rowKey: 1, columnKey: 'name', text: 'メモ' }]);
    let result: ReturnType<SpreadsheetGridHandle<Row>['setCellNotes']> | undefined;
    act(() => {
      result = ref.current!.setCellNotes([{ rowKey: 2, columnKey: 'name', text: 'x' }]);
    });
    expect(result).toEqual({ written: 0, skipped: [{ rowKey: 2, columnKey: 'name', reason: 'readOnly' }] });
  });

  it('cellNotes を使わない表は getCellNotes が空で、書くと notShown', () => {
    const { ref } = setup();
    expect(ref.current!.getCellNotes()).toEqual([]);
    expect(ref.current!.getCapabilities().editNotes).toBe(false);
    let result: ReturnType<SpreadsheetGridHandle<Row>['setCellNotes']> | undefined;
    act(() => {
      result = ref.current!.setCellNotes([{ rowKey: 1, columnKey: 'name', text: 'x' }]);
    });
    expect(result?.skipped.map((skip) => skip.reason)).toEqual(['notShown']);
  });
});

describe('getCapabilities と外したハンドル', () => {
  it('insertRows / deleteRows / editNotes', () => {
    const { ref, unmount } = setup();
    expect(ref.current!.getCapabilities()).toMatchObject({ insertRows: true, deleteRows: true, editNotes: false });
    unmount();
    const grouped = setup({ columns: columns.map((column) => (column.key === 'status' ? { ...column, rowGroup: true } : column)) });
    expect(grouped.ref.current!.getCapabilities()).toMatchObject({ insertRows: false, deleteRows: true });
    grouped.unmount();
    // 読み込み中も使える表なら true(その間は readOnly が true でメソッドは busy)。
    const loading = setup({ loading: true });
    expect(loading.ref.current!.getCapabilities()).toMatchObject({ insertRows: true, deleteRows: true, readOnly: true });
    loading.unmount();
    // readOnly の表も同じ(2.2.0 の見直し R2-06。AI が「この表では使えない」と答えないため)。
    const readOnly = setup({ readOnly: true });
    expect(readOnly.ref.current!.getCapabilities()).toMatchObject({ insertRows: true, deleteRows: true, readOnly: true });
  });

  it('外したハンドルは足さず・消さず・書かない(読むメソッドは外したときの値)', () => {
    const { ref, unmount } = setup();
    const handle = ref.current!;
    unmount();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(handle.insertRows()).toEqual({ inserted: 0, rowKeys: [], skipped: [], marked: [], reason: 'unavailable' });
    expect(handle.deleteRows([1])).toEqual({ deleted: 0, rows: [], skipped: [], reason: 'unavailable' });
    expect(handle.setCellNotes([{ rowKey: 1, columnKey: 'name', text: 'x' }])).toEqual({ written: 0, skipped: [] });
    expect(handle.getCellNotes()).toEqual([]);
  });
});