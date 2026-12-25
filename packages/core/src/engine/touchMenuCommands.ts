// 追加(2.10.0 / タッチ操作 touch): セルの長押しからメニュー(小さなバーか、下からのシート)を開くまでの流れです(React 非依存。React 版・
//   Solid 版の view/TouchLayer が、後から読むチャンクの中で使う)。
//   右クリックと同じ順です: 範囲の外なら選択をそこへ移す(onActiveCellChange)→ 項目を決める(getContextMenuItems)→ 開く前の通知
//   (onContextMenuOpen)→ 開く。getContextMenuItems と onContextMenuOpen は enableContextMenu の表だけで、切り取り・コピー・貼り付け・
//   消すのボタンは enableContextMenu が無くても出します(スマホには Ctrl+C / Ctrl+V が無い)。
import type { TouchPress } from '../controllers/touchController';
import { formatCellText } from '../logic/cellText';
import { findViewRowIndexByKey } from '../logic/detailRow';
import { createDataRowNumberer } from '../logic/gridBarSummary';
import type { TouchLocaleText } from '../logic/localeTextTouch';
import { toRangeRects, type RangeRect } from '../logic/multiRangeSelection';
import { resolveVisibleRangeRect, type TouchGeometry } from '../logic/touchHandles';
import {
  buildTouchMenu,
  describeTouchTarget,
  TOUCH_QUICK_NAMES,
  type TouchMenuContent,
  type TouchQuickAction,
  type TouchRect,
} from '../logic/touchMenu';
import type {
  CellCoord,
  GridColumn,
  GridContextMenuActionItem,
  GridContextMenuItem,
  GridContextMenuItemName,
  GridContextMenuParams,
  GridSelection,
  RowModel,
} from '../model/gridTypes.unbound';
import { createScrollPointMapper } from '../utils/scrollPointMapper';

type ExpandItem = (name: GridContextMenuItemName) => GridContextMenuItem[];

export type TouchMenuArgs<T extends object> = {
  // 長押しした所の params(範囲の外なら選択を移した後)。セルでも行番号でもない所・グループ行・未読み込みの行では null。
  resolveTarget: (press: TouchPress) => { params: GridContextMenuParams<T>; selectionMoved: boolean } | null;
  // 右クリックの標準の項目の名前を項目へ(標準の項目の機能が無ければ undefined)。pasteFailedText はクリップボードを読めな
  //   かったときの案内(電話には Ctrl+V が無いので、右クリックとは別の文)。
  resolveExpand: (params: GridContextMenuParams<T>, pasteFailedText: string) => ExpandItem | undefined;
  // 右クリックのメニューの項目(enableContextMenu が無い表では null)。
  resolveItems: ((params: GridContextMenuParams<T>, expand: ExpandItem | undefined) => GridContextMenuItem[] | null) | null;
  onContextMenuOpen: ((params: GridContextMenuParams<T>) => void) | undefined;
  // 元に戻す / やり直す(使えない表では null)。
  history: { undo: () => void; redo: () => void; canUndo: () => boolean; canRedo: () => boolean } | null;
  open: (
    params: GridContextMenuParams<T>,
    items: GridContextMenuItem[],
    options: { touch: TouchMenuContent; selectionMoved: boolean },
  ) => void;
  orderedColumns: readonly GridColumn<T>[];
  // 行番号の数え方(ラベル行などを飛ばす。通し番号)と、全ページの行の数。
  numberSkipViewIndexes: ArrayLike<number> | undefined;
  rowCount: number;
  columnName: (column: GridColumn<T>) => string;
  multiSelectSeparator: string | undefined;
  texts: Pick<
    TouchLocaleText,
    | 'touchClear'
    | 'touchUndo'
    | 'touchRedo'
    | 'touchEmptyCell'
    | 'touchSelectedCells'
    | 'touchRow'
    | 'touchRows'
    | 'touchColumns'
    | 'touchPosition'
    | 'touchPasteFailed'
  >;
};

const isActionItem = (item: GridContextMenuItem): item is GridContextMenuActionItem =>
  item.kind === undefined || item.kind === 'action';

const resolveQuickActions = (expand: ExpandItem | undefined, clearLabel: string): TouchQuickAction[] =>
  expand === undefined
    ? []
    : TOUCH_QUICK_NAMES.flatMap((name) => {
        const item = expand(name).find(isActionItem);
        return item === undefined
          ? []
          : [{ name, item: name === 'clearContents' ? { ...item, label: clearLabel } : item }];
      });

// 押したセルの、画面に出ている文字(自前のセルは画面から、ほかは表示の文字)。改行は空白にします。
const readCellText = <T extends object,>(
  press: TouchPress,
  params: GridContextMenuParams<T>,
  separator: string | undefined,
): string => {
  const { target } = params;
  if (target.type !== 'cell') {
    return '';
  }
  const cell = target.column.renderCell === undefined ? null : press.target.closest<HTMLElement>('.ssg-body-cell');
  const shown = cell === null ? '' : (cell.innerText ?? cell.textContent ?? '');
  const text = shown.trim() === '' ? formatCellText(target.column, target.value, target.row, separator) : shown;
  return text.replace(/\s+/g, ' ').trim();
};

// 長押しでメニューを開きます。開くものが無ければ false(長押しは何もしなかったことになり、離すとふつうのタップ)。
export const openTouchMenu = <T extends object,>(press: TouchPress, args: TouchMenuArgs<T>): boolean => {
  const resolved = args.resolveTarget(press);
  if (resolved === null) {
    return false;
  }
  const { params, selectionMoved } = resolved;
  const { texts, history } = args;
  const expand = args.resolveExpand(params, texts.touchPasteFailed);
  const items = args.resolveItems?.(params, expand) ?? null;
  const content = buildTouchMenu({
    quick: resolveQuickActions(expand, texts.touchClear),
    items: items ?? [],
    history: history === null ? null : { ...history, canUndo: history.canUndo(), canRedo: history.canRedo() },
    heading: describeTarget(params, readCellText(press, params, args.multiSelectSeparator), args),
    texts,
  });
  if (content === null) {
    return false;
  }
  if (items !== null) {
    args.onContextMenuOpen?.(params);
  }
  args.open(params, items ?? [], { touch: content, selectionMoved });
  return true;
};

type RowsAndColumns<T extends object> = { rowModel: RowModel<T>; orderedColumns: readonly GridColumn<T>[] };
// 今の表。selection と activeCell は、画面に選択として見えているもの(番号は orderedColumns とページの中の行)。
type TouchMenuTable<T extends object> = RowsAndColumns<T> & { selection: GridSelection; activeCell: CellCoord | null };

// メニューが指す範囲(グリッドの中の番号)。長押しした所が選択の中ならその範囲、外ならその 1 セル(行番号なら行)。
const resolveAnchorRange = <T extends object,>(
  params: GridContextMenuParams<T>,
  { rowModel, orderedColumns }: RowsAndColumns<T>,
): RangeRect => {
  const { target } = params;
  const pageStart = rowModel.pageStart ?? 0;
  const row = target.rowIndex - pageStart;
  const col = target.type === 'cell' ? target.colIndex : null;
  if (params.isTargetSelected) {
    const hit = toRangeRects(params.selectionRanges, pageStart + rowModel.getRowCount(), orderedColumns.length, pageStart).find(
      (rect) =>
        target.rowIndex >= rect.r0 &&
        target.rowIndex <= rect.r1 &&
        (col === null || (col >= rect.c0 && col <= rect.c1)),
    );
    if (hit !== undefined) {
      return { ...hit, r0: Math.max(hit.r0 - pageStart, 0), r1: hit.r1 - pageStart };
    }
  }
  return { r0: row, r1: row, c0: col ?? 0, c1: col ?? orderedColumns.length - 1 };
};

// 選択が覆う行と列の番号(行の選択は行だけ、列の選択は列だけ)。選択の無い表ではアクティブセル。
const readSelectedSpan = ({ selection, activeCell }: Pick<TouchMenuTable<object>, 'selection' | 'activeCell'>) => {
  switch (selection?.type) {
    case 'row':
      return { rows: [selection.startRow, selection.endRow], cols: [] };
    case 'col':
      return { rows: [], cols: [selection.startCol, selection.endCol] };
    default: {
      const start = selection?.range.start ?? activeCell;
      const end = selection?.range.end ?? activeCell;
      return start === null || end === null ? { rows: [], cols: [] } : { rows: [start.row, end.row], cols: [start.col, end.col] };
    }
  }
};

const isShiftedBy = (now: readonly number[], opened: readonly number[], shift: number): boolean =>
  now.length === opened.length && now.every((value, index) => value === opened[index]! + shift);

// メニューが今指す所。moved は、開いたときから動いた量(行は通しの番号。動いていなければ null)。
export type TouchMenuTarget = { range: RangeRect; moved: { rows: number; cols: number } | null };

// 開いている間に行や列が動いたら(ほかの人の変更・並べ替え)、メニューが指す所も一緒に動かします(押したときに効くのは、動いた先の
//   セルなので)。長押しした行か列が無くなったら null。行が動いたのに選択が元の番号に残る表(activeCellFollows の既定の 'index')でも、
//   選択の枠とメニューが別のセルを指すので null(どちらも、呼ぶ側はメニューを閉じる)。
export const createTouchMenuAnchor = <T extends object,>(
  params: GridContextMenuParams<T>,
  opened: TouchMenuTable<T>,
): ((now: TouchMenuTable<T>) => TouchMenuTarget | null) => {
  const range = resolveAnchorRange(params, opened);
  const { target } = params;
  const openedPageStart = opened.rowModel.pageStart ?? 0;
  const row = target.rowIndex - openedPageStart;
  const openedSpan = readSelectedSpan(opened);
  const indexCache = new Map([[target.rowKey, row]]);
  type Located = { rowShift: number; colShift: number; result: TouchMenuTarget };
  let last: RowsAndColumns<T> & { located: Located | null } = {
    ...opened,
    located: { rowShift: 0, colShift: 0, result: { range, moved: null } },
  };
  const locate = (now: RowsAndColumns<T>): Located | null => {
    const rowIndex = now.rowModel === opened.rowModel ? row : findViewRowIndexByKey(now.rowModel, target.rowKey, indexCache);
    const colShift =
      target.type !== 'cell' || now.orderedColumns === opened.orderedColumns
        ? 0
        : now.orderedColumns.findIndex((column) => column.key === target.column.key) - target.colIndex;
    if (rowIndex < 0 || (target.type === 'cell' && target.colIndex + colShift < 0)) {
      return null;
    }
    const rowShift = rowIndex - row;
    const movedRows = rowShift + (now.rowModel.pageStart ?? 0) - openedPageStart;
    return {
      rowShift,
      colShift,
      result: {
        range: {
          r0: Math.max(range.r0 + rowShift, 0),
          r1: Math.min(range.r1 + rowShift, now.rowModel.getRowCount() - 1),
          c0: Math.max(range.c0 + colShift, 0),
          c1: Math.min(range.c1 + colShift, now.orderedColumns.length - 1),
        },
        moved: movedRows === 0 && colShift === 0 ? null : { rows: movedRows, cols: colShift },
      },
    };
  };
  return (now) => {
    if (now.rowModel !== last.rowModel || now.orderedColumns !== last.orderedColumns) {
      last = { rowModel: now.rowModel, orderedColumns: now.orderedColumns, located: locate(now) };
    }
    if (last.located === null) {
      return null;
    }
    const { rowShift, colShift, result } = last.located;
    if (rowShift !== 0 || colShift !== 0) {
      const span = readSelectedSpan(now);
      if (!isShiftedBy(span.rows, openedSpan.rows, rowShift) || !isShiftedBy(span.cols, openedSpan.cols, colShift)) {
        return null;
      }
    }
    return result;
  };
};

const shiftRange = (selection: NonNullable<GridSelection>, rows: number, cols: number): NonNullable<GridSelection> => {
  switch (selection.type) {
    case 'row':
      return { ...selection, startRow: selection.startRow + rows, endRow: selection.endRow + rows };
    case 'col':
      return { ...selection, startCol: selection.startCol + cols, endCol: selection.endCol + cols };
    default: {
      const { start, end } = selection.range;
      return {
        type: 'cell',
        range: { start: { row: start.row + rows, col: start.col + cols }, end: { row: end.row + rows, col: end.col + cols } },
      };
    }
  }
};

type HeadingArgs<T extends object> = Pick<
  TouchMenuArgs<T>,
  'orderedColumns' | 'numberSkipViewIndexes' | 'rowCount' | 'columnName' | 'texts'
>;

const describeTarget = <T extends object,>(params: GridContextMenuParams<T>, cellText: string, args: HeadingArgs<T>) =>
  describeTouchTarget({
    params,
    orderedColumns: args.orderedColumns,
    rowNumberer: createDataRowNumberer(args.numberSkipViewIndexes),
    rowCount: args.rowCount,
    columnName: args.columnName,
    cellText,
    texts: args.texts,
  });

// 開いている間に行や列が動いた後の、シートの見出し(セルの値は開いたときのまま、場所は今の番号)。
export const describeMovedTouchTarget = <T extends object,>(
  params: GridContextMenuParams<T>,
  { rows, cols }: NonNullable<TouchMenuTarget['moved']>,
  heading: string,
  args: HeadingArgs<T>,
): { heading: string; detail: string } => {
  const { target } = params;
  const rowIndex = target.rowIndex + rows;
  return describeTarget(
    {
      ...params,
      target: target.type === 'cell' ? { ...target, rowIndex, colIndex: target.colIndex + cols } : { ...target, rowIndex },
      selectionRanges: params.selectionRanges.map((selection) => shiftRange(selection, rows, cols)),
    },
    heading,
    args,
  );
};

// メニューが指す範囲の、見えている所(画面の座標)。バーとシートの置き場所の基準です。
export const readTouchAnchorRect = <T extends object,>(
  range: RangeRect | null,
  geometry: TouchGeometry<T>,
  scroller: HTMLElement | null,
): TouchRect | null => {
  if (range === null || scroller === null) {
    return null;
  }
  const rect = resolveVisibleRangeRect(range, geometry, { left: scroller.scrollLeft, top: scroller.scrollTop });
  if (rect === null) {
    return null;
  }
  const toScreen = createScrollPointMapper(scroller);
  const start = toScreen(rect.left, rect.top);
  const end = toScreen(rect.right, rect.bottom);
  return { left: start.x, top: start.y, right: end.x, bottom: end.y };
};