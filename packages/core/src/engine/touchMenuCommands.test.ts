// 追加(2.10.0 / タッチ操作 touch): セルの長押しからメニューを開くまでの流れと、メニューが指す範囲のテストです。
// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_TOUCH_LOCALE_TEXT } from '../logic/localeTextOptionalFeatures';
import type {
  GridColumn,
  GridContextMenuItem,
  GridContextMenuItemName,
  GridContextMenuParams,
  GridSelection,
  RowModel,
} from '../model/gridTypes.unbound';
import type { TouchGeometry } from '../logic/touchHandles';
import { createUniformRowMetrics } from '../logic/verticalGeometry';
import { createTouchMenuAnchor, openTouchMenu, readTouchAnchorRect, type TouchMenuArgs } from './touchMenuCommands';

type Row = { id: number; name: string };

const columns: GridColumn<Row>[] = [
  { key: 'id', title: 'ID', width: 100 },
  { key: 'name', title: '名前', width: 100 },
  { key: 'memo', title: 'メモ', width: 100 },
];
const rows: Row[] = Array.from({ length: 10 }, (_, id) => ({ id, name: `品名 ${id}` }));
const modelOf = (list: Row[], pageStart?: number): RowModel<Row> => ({
  getRowCount: () => list.length,
  getRow: (index) => list[index],
  getSourceIndex: (index) => index,
  getRowKey: (index) => list[index]?.id ?? index,
  ...(pageStart === undefined ? {} : { pageStart }),
});
const cellRange = (r0: number, c0: number, r1: number, c1: number): NonNullable<GridSelection> => ({
  type: 'cell',
  range: { start: { row: r0, col: c0 }, end: { row: r1, col: c1 } },
});

const makeParams = (
  rowIndex: number,
  colIndex: number,
  { ranges = [], selected = ranges.length > 0, column = columns[colIndex] }: {
    ranges?: NonNullable<GridSelection>[];
    selected?: boolean;
    column?: GridColumn<Row>;
  } = {},
): GridContextMenuParams<Row> => ({
  target: { type: 'cell', rowIndex, colIndex, rowKey: rows[rowIndex].id, row: rows[rowIndex], column, value: rows[rowIndex].name },
  clientX: 10,
  clientY: 10,
  selection: ranges[ranges.length - 1] ?? null,
  selectionRanges: ranges,
  activeCell: { row: rowIndex, col: colIndex },
  isTargetSelected: selected,
  revertItems: [],
  defaultItems: [],
});

const cellElement = (html = '') => {
  const cell = document.createElement('div');
  cell.className = 'ssg-body-cell';
  cell.innerHTML = html;
  return cell;
};
const press = (target: Element = cellElement()) => ({ target, clientX: 10, clientY: 10 });

const makeArgs = (overrides: Partial<TouchMenuArgs<Row>> = {}) => {
  const order: string[] = [];
  const open = vi.fn<TouchMenuArgs<Row>['open']>(() => order.push('open'));
  const args: TouchMenuArgs<Row> = {
    resolveTarget: () => {
      order.push('target');
      return { params: makeParams(3, 1, { ranges: [cellRange(3, 1, 3, 1)] }), selectionMoved: true };
    },
    resolveExpand: () => (name: GridContextMenuItemName) => [{ id: `ssg-${name}`, label: `標準の ${name}`, onSelect: () => {} }],
    resolveItems: null,
    onContextMenuOpen: () => order.push('onContextMenuOpen'),
    history: null,
    open,
    orderedColumns: columns,
    numberSkipViewIndexes: undefined,
    rowCount: 10,
    columnName: (column) => column.title ?? column.key,
    multiSelectSeparator: undefined,
    texts: DEFAULT_TOUCH_LOCALE_TEXT,
    ...overrides,
  };
  return { args, open, order };
};

describe('openTouchMenu', () => {
  it('enableContextMenu の無い表では 4 つの操作だけを開き、開く前の通知は呼ばない', () => {
    const { args, open, order } = makeArgs();
    expect(openTouchMenu(press(), args)).toBe(true);
    expect(order).toEqual(['target', 'open']);
    const [params, items, options] = open.mock.calls[0];
    expect(params.target.rowIndex).toBe(3);
    expect(items).toEqual([]);
    expect(options.selectionMoved).toBe(true);
    expect(options.touch.quick.map(({ name, item }) => [name, item.label])).toEqual([
      ['cut', '標準の cut'],
      ['copy', '標準の copy'],
      ['paste', '標準の paste'],
      ['clearContents', '消す'],
    ]);
    expect(options.touch).toMatchObject({ items: [], history: [], heading: '品名 3', detail: '名前 ・ 4 行目' });
  });

  it('enableContextMenu の表では項目を決めてから通知し、項目つきで開く(元に戻すもその時点の状態で)', () => {
    const own: GridContextMenuItem = { id: 'own', label: '自分の項目', onSelect: () => {} };
    const { args, open, order } = makeArgs({
      resolveItems: () => {
        order.push('items');
        return [own];
      },
      history: { undo: () => {}, redo: () => {}, canUndo: () => true, canRedo: () => false },
    });
    expect(openTouchMenu(press(), args)).toBe(true);
    expect(order).toEqual(['target', 'items', 'onContextMenuOpen', 'open']);
    expect(open.mock.calls[0][1]).toEqual([own]);
    expect(open.mock.calls[0][2].touch.items).toEqual([own]);
    expect(open.mock.calls[0][2].touch.history.map((item) => item.disabled)).toEqual([false, true]);
  });

  it('対象が無い・出すものが無いときは開かない(通知もしない)', () => {
    const none = makeArgs({ resolveTarget: () => null });
    expect(openTouchMenu(press(), none.args)).toBe(false);
    // 標準の項目の機能が無く、getContextMenuItems も空を返した。
    const empty = makeArgs({ resolveExpand: () => undefined, resolveItems: () => null });
    expect(openTouchMenu(press(), empty.args)).toBe(false);
    expect(empty.open).not.toHaveBeenCalled();
    expect(empty.order).toEqual(['target']);
  });

  it('見出しの値は、自前のセルなら画面の文字、ほかは表示の文字', () => {
    const custom = { ...columns[1], renderCell: () => null };
    const headingOf = (column: GridColumn<Row>, target: Element) => {
      const { args, open } = makeArgs({
        resolveTarget: () => ({ params: makeParams(3, 1, { column }), selectionMoved: false }),
      });
      openTouchMenu(press(target), args);
      return open.mock.calls[0][2].touch.heading;
    };
    expect(headingOf(custom, cellElement('<b>在庫\n あり</b>').firstElementChild!)).toBe('在庫 あり');
    expect(headingOf(custom, cellElement(''))).toBe('品名 3');
    expect(headingOf({ ...columns[1], valueFormatter: ({ value }) => `【${String(value)}】` }, cellElement('画面'))).toBe('【品名 3】');
  });
});

describe('createTouchMenuAnchor', () => {
  const opened = { rowModel: modelOf(rows), orderedColumns: columns };

  it('範囲の中なら、押した所を含む範囲。外ならその 1 セル、行番号なら行', () => {
    const ranges = [cellRange(0, 0, 1, 1), cellRange(3, 1, 5, 2)];
    expect(createTouchMenuAnchor(makeParams(4, 1, { ranges }), opened)(opened)).toEqual({ r0: 3, r1: 5, c0: 1, c1: 2 });
    expect(createTouchMenuAnchor(makeParams(4, 1, { ranges, selected: false }), opened)(opened)).toEqual({ r0: 4, r1: 4, c0: 1, c1: 1 });
    const gutter: GridContextMenuParams<Row> = {
      ...makeParams(4, 1),
      target: { type: 'rowHeader', rowIndex: 4, rowKey: 4, row: rows[4] },
    };
    expect(createTouchMenuAnchor(gutter, opened)(opened)).toEqual({ r0: 4, r1: 4, c0: 0, c1: 2 });
  });

  it('ページ送りの表では、通しの番号からページの中の番号へ', () => {
    const page = { rowModel: modelOf(rows.slice(4, 8), 4), orderedColumns: columns };
    const params = makeParams(5, 1, { ranges: [cellRange(5, 1, 6, 1)] });
    expect(createTouchMenuAnchor(params, page)(page)).toEqual({ r0: 1, r1: 2, c0: 1, c1: 1 });
  });

  it('開いている間に行と列が動いたら付いていき、無くなったら null', () => {
    const anchor = createTouchMenuAnchor(makeParams(4, 1, { ranges: [cellRange(4, 1, 5, 1)] }), opened);
    const moved = { rowModel: modelOf([{ id: 90, name: '' }, { id: 91, name: '' }, ...rows]), orderedColumns: [columns[2], ...columns.slice(0, 2)] };
    expect(anchor(moved)).toEqual({ r0: 6, r1: 7, c0: 2, c1: 2 });
    expect(anchor(opened)).toEqual({ r0: 4, r1: 5, c0: 1, c1: 1 });
    expect(anchor({ ...opened, rowModel: modelOf(rows.filter((row) => row.id !== 4)) })).toBeNull();
    expect(anchor({ ...opened, orderedColumns: [columns[0], columns[2]] })).toBeNull();
  });
});

describe('readTouchAnchorRect', () => {
  // 見出し 30・行 20px × 10・列 100px × 3(固定なし)・見えている所 200 × 150。
  const geometry: TouchGeometry<Row> = {
    paneLayout: {
      left: { pane: 'left', entries: [], totalWidth: 0 },
      center: {
        pane: 'center',
        entries: columns.map((column, index) => ({
          column,
          logicalIndex: index,
          paneLocalStart: index * 100,
          paneLocalSize: 100,
          paneLocalEnd: (index + 1) * 100,
        })),
        totalWidth: 300,
      },
      right: { pane: 'right', entries: [], totalWidth: 0 },
    },
    rowMetrics: createUniformRowMetrics(10, 20),
    rowCount: 10,
    windowFirstRow: 0,
    windowLastRow: 9,
    overlayBaseOffset: 0,
    bodyLayerTranslateY: 0,
    headerHeight: 30,
    footerHeight: 0,
    contentHeight: 230,
    leftLeadingWidth: 0,
    centerLeadingWidth: 0,
    rightLeadingWidth: 0,
    leftPaneTotalWidth: 0,
    rightPaneTotalWidth: 0,
    totalScrollWidth: 300,
    viewportWidth: 200,
    viewportHeight: 150,
  };
  const scrollerAt = (scale: number, scroll: { left: number; top: number }) => {
    const scroller = document.createElement('div');
    Object.defineProperties(scroller, {
      clientLeft: { value: 1 },
      clientTop: { value: 1 },
      offsetWidth: { value: 202 },
      offsetHeight: { value: 152 },
    });
    scroller.getBoundingClientRect = () => new DOMRect(50, 100, 202 * scale, 152 * scale);
    scroller.scrollLeft = scroll.left;
    scroller.scrollTop = scroll.top;
    return scroller;
  };
  const range = { r0: 1, r1: 2, c0: 0, c1: 1 };

  it('範囲の見えている所を画面の座標で返す(スクロールと、祖先の拡大縮小も)', () => {
    expect(readTouchAnchorRect(range, geometry, scrollerAt(1, { left: 0, top: 0 }))).toEqual({ left: 51, top: 151, right: 251, bottom: 191 });
    expect(readTouchAnchorRect(range, geometry, scrollerAt(1, { left: 50, top: 30 }))).toEqual({ left: 51, top: 131, right: 201, bottom: 161 });
    expect(readTouchAnchorRect(range, geometry, scrollerAt(0.5, { left: 0, top: 0 }))).toEqual({ left: 50.5, top: 125.5, right: 150.5, bottom: 145.5 });
  });

  it('範囲・スクローラ・列が無ければ null', () => {
    const scroller = scrollerAt(1, { left: 0, top: 0 });
    expect(readTouchAnchorRect(null, geometry, scroller)).toBeNull();
    expect(readTouchAnchorRect(range, geometry, null)).toBeNull();
    expect(readTouchAnchorRect({ ...range, c1: 7 }, geometry, scroller)).toBeNull();
  });
});