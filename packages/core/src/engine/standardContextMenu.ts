// 追加(1.18.0 / 右クリックの標準の項目): 標準の項目(params.defaultItems の名前)を項目へ広げ、押したときの動きをつなぎます
//   (React 非依存。React 版・Solid 版の機能 standardContextMenu が作る。標準の項目を使わない構成の初期 JS に入れないため、
//   エンジンには持たせない)。
//   - 項目の動きはどれも今あるキーの処理を呼びます: コピー / 切り取り / 貼り付け = clipboardController(範囲を渡す)、内容を消す =
//     cellCommands.clearSelectedCells(範囲を渡す)、並べ替え = 列メニューの並べ替え、絞り込み = 列フィルターの適用、取り消し =
//     params.revertItems(1.8.0)。新しく書くのは行の挿入と削除(logic/rowInsertDelete)と「この値で絞り込む」の記述子
//     (logic/filterByValue)。
//   - 対象: 対象が選んだ範囲の中(params.isTargetSelected)なら、切り取り・コピー・貼り付け・内容を消す・行の挿入と削除は範囲に、
//     外なら右クリックしたセル(行番号なら行)だけに効きます。メモ・絞り込み・並べ替えはいつもそのセル(列)。
//     変更(2.0.0): マウスの右クリックで範囲の外を押したときは、シェルが選択をそこへ移してから開く(logic/contextMenuTarget の
//     resolveContextMenuSelectionMove)ので、ここは範囲の中として扱います。外のままなのはキーで開いたときと編集中だけ。
//   - 出す / 押せない: 表として使えない項目は defaultItems に入れない(logic/contextMenuItems)。この対象・今の状態(読み込み中・
//     取り直し中)で使えない項目は押せない形にします。
//   - 行の番号: params の行は全ページの通し番号です。ここでは行モデル(今のページ)の番号へ戻して使います。
//   - 追加(1.19.0 / 複数の範囲): 範囲を足していて、どれかの範囲の中で開いたら、切り取り・コピー・貼り付け・内容を消すは
//     すべての範囲に(クリップボードの規則のまま)、行を削除は範囲の行の和に効き、行の挿入は押せない形です。外で開いたときは
//     今までどおりそのセルだけ。
import { gridActions, type GridUiAction } from '../model/gridActions';
import type {
  CellCoord,
  ColumnFilterUiType,
  ColumnFilterValue,
  GridColumn,
  GridContextMenuItem,
  GridContextMenuItemName,
  GridContextMenuParams,
  GridRowKey,
  GridSelection,
  RowModel,
} from '../model/gridTypes.unbound';
import type { SortDirection } from './columnCommands';
import type { FillMenuPlan } from '../controllers/fillHandleController';
import { announce } from '../controllers/liveAnnouncer';
import { formatMoveShortcut } from '../logic/moveShortcuts';
import type { GridFillKind } from '../model/gridTypes.core';
import {
  formatContextMenuShortcut,
  resolveDefaultContextMenuItems,
  type StandardContextMenuAvailability,
} from '../logic/contextMenuItems';
import {
  MAX_INSERT_ROWS,
  countDataRowsInRange,
  deleteRowsAt,
  insertRowsAt,
  resolveRowDeleteSources,
  resolveRowInsertPlan,
} from '../logic/rowInsertDelete';
import { buildFilterByValueDescriptor, truncateFilterByValueLabel } from '../logic/filterByValue';
import { formatCellText } from '../logic/cellText';
import { findViewRowIndexByKey, isSyntheticColumnKey, resolveFirstDataColIndex } from '../logic/detailRow';
import { formatLocaleText, type FeatureLocaleText } from '../logic/localeText';
import type { DEFAULT_STANDARD_CONTEXT_MENU_LOCALE_TEXT } from '../logic/localeTextOptionalFeatures';
import type { CellNoteTarget } from './cellNotesController';
import type { ClipboardScope } from '../controllers/clipboardController';
import type { CellSpanRect } from '../logic/cellSpans';
import { getCellValue } from '../utils/permissions';
import { findBodyCellElement } from '../utils/bodyCellElement';
import { showGridNotice } from '../controllers/gridNotice';
import type { ReadonlyElementRef } from '../controllers/popoverSupport';

export type StandardContextMenuTexts = FeatureLocaleText<typeof DEFAULT_STANDARD_CONTEXT_MENU_LOCALE_TEXT>;

// メモ(機能 cellNotes)の口。無ければメモの項目は出さない。
export type StandardContextMenuNotes = {
  resolveTarget: (cell: CellCoord) => CellNoteTarget | null;
  isWritable: () => boolean;
  open: (cell: CellCoord) => boolean;
  remove: (cell: CellCoord) => void;
};

export type StandardContextMenuRowMoves = {
  canMove: (viewIndex: number, direction: 'up' | 'down') => boolean;
  move: (viewIndex: number, direction: 'up' | 'down') => void;
};

export type StandardContextMenuFill = {
  plan: (selection: GridSelection, activeCell: CellCoord | null) => FillMenuPlan | null;
  run: (selection: GridSelection, activeCell: CellCoord | null, kind: GridFillKind) => number;
};

export type StandardContextMenuArgs<T extends object> = {
  availability: StandardContextMenuAvailability;
  // 書き換える項目を押せない間(読み込み中 `loading`・serverSide の取り直し中)。
  busy: boolean;
  texts: StandardContextMenuTexts;
  isMac: boolean;
  rowModel: RowModel<T>;
  orderedColumns: readonly GridColumn<T>[];
  // clientSide の元の行(行の挿入と削除で作り直す)。
  rows: readonly T[];
  // 足す行を作る(行の挿入。無ければ availability.insertRows は false)。
  createRow?: (() => T) | undefined;
  // 行の変更の書き込み口(シェルの履歴の包み。元に戻す 1 回・変更の追跡に入る)。
  onRowsChange?: ((next: T[]) => void) | undefined;
  // 行のキー(足した行へアクティブセルを移すのに使う)。
  getRowKey: (row: T, sourceIndex: number) => GridRowKey;
  // 追加(2.9.0 / 総点検 V1-10): 利用側が行のキーを渡しているか。false ならキーは元の番号なので、行が動いても同じ番号のまま =
  //   開いている間に動いた対象は行のオブジェクトで見分けます(省けば true)。
  hasRowKeys?: boolean | undefined;
  // 足した行のセルを、行が変わった次の描画で選んで見える所へ(engine/gridApi の revealAfterRowsChange)。
  revealAfterRowsChange?: ((rowKey: GridRowKey, colIndex: number) => void) | undefined;
  dispatch: (action: GridUiAction) => void;
  // 結合のセル(このセルを含む結合。無ければ null)。
  getSpan?: ((row: number, col: number) => CellSpanRect | null) | undefined;
  // コピー / 切り取り / 貼り付け(clipboardController。範囲を渡す)。
  copy: (scope: ClipboardScope) => void;
  cut?: ((scope: ClipboardScope) => void) | undefined;
  // 追加(1.19.0 / 実アプリの点検 MR1-04・MR2-06): 範囲をコピーできるか(足した範囲がつなげない形なら false = コピーを押せない形)。
  canCopy?: ((scope: ClipboardScope) => boolean) | undefined;
  pasteText?: ((text: string, scope: ClipboardScope) => boolean) | undefined;
  // クリップボードを読む(navigator.clipboard.readText。無い環境では undefined = 押すと読めなかったときと同じ案内)。
  readClipboardText?: (() => Promise<string>) | undefined;
  // クリップボードを読めなかった(無い・断られた・失敗した)とき。省くとセルの近くに数秒の案内を出します(gridRootRef の器へ)。
  //   どちらでも、先に対象(範囲の外ならそのセル)を選びます(案内の「Ctrl+V で貼り付けて」がそこへ貼るように)。
  onPasteFailed?: ((cell: CellCoord) => void) | undefined;
  // グリッドの器(.ssg-shell。貼り付けの案内を置く)。
  gridRootRef?: ReadonlyElementRef | undefined;
  // 内容を消す(cellCommands.clearSelectedCells。範囲を渡す)。
  clear?: ((scope: ClipboardScope) => void) | undefined;
  // そのセルを書き換えられるか(cellCommands.canWriteCell)。対象に書けるセルが 1 つも無ければ、切り取り・内容を消すを押せない形に
  //   (1.18.0 の点検 MN4-03。読み取り専用の列・ツリーデータの集計のセル)。省けば押せる形のまま。
  isCellWritable?: ((cell: CellCoord) => boolean) | undefined;
  // 今の並べ替え(同じ向きの並べ替えをもう一度押しても外さないため。1.18.0 の点検 MN1-04)。
  getSort?: (() => readonly { columnKey: string; direction: SortDirection }[]) | undefined;
  notes?: StandardContextMenuNotes | undefined;
  // 追加(2.12.0 / アクセシビリティ): 引かずに行を動かす(行のドラッグの機能の口。Alt+Shift+↑ / ↓ と同じ)。番号はグリッドの中の番号。
  rowMoves?: StandardContextMenuRowMoves | undefined;
  // 追加(2.12.0 / アクセシビリティ): 引かずに範囲を埋める(フィルハンドルの機能の口。controllers/fillHandleController)。
  fill?: StandardContextMenuFill | undefined;
  // 追加(2.12.0 / アクセシビリティ): 次に押したセルまで選ぶ(引かずに範囲を選ぶ。pointerInteractionsController の startRangePick)。
  startRangePick?: (() => void) | undefined;
  // この値で絞り込む: 列の種類('auto' は決めた種類。列フィルターが使えない列は null)と、適用(その列の記述子を置き換える)。
  resolveFilterType?: ((column: GridColumn<T>) => ColumnFilterUiType | null) | undefined;
  applyColumnFilter?: ((columnKey: string, descriptor: ColumnFilterValue) => void) | undefined;
  // 並べ替え(列メニューの「昇順 / 降順で並び替え」と同じ。ただし同じ向きで並んでいれば何もしない = getSort)。
  sortColumn?: ((columnKey: string, direction: SortDirection) => void) | undefined;
  // 区切り(複数選択の値の文字をつなぐ)。
  multiSelectSeparator?: string | undefined;
  // 開いているメニューの params(閉じていれば null)と、メニューを閉じる口。書き換える項目のあるメニューを開いている間に
  //   読み込み(busy)が始まったら閉じます(押せる形のまま押しても何もしなかった。1.18.0 の点検 MN4-04)。
  getOpenMenuParams?: (() => GridContextMenuParams<T> | null) | undefined;
  closeMenu?: (() => void) | undefined;
};

export type StandardContextMenu<T extends object> = {
  update: (args: StandardContextMenuArgs<T>) => void;
  // この表とこの対象の既定の並び(params.defaultItems)。
  resolveDefaultItems: (targetType: 'cell' | 'rowHeader') => GridContextMenuItemName[];
  // 名前を項目へ広げます(selection / activeCell / extraSelections はグリッドの中の番号 = ページの中)。
  expand: (
    name: GridContextMenuItemName,
    params: GridContextMenuParams<T>,
    state: StandardContextMenuState,
  ) => GridContextMenuItem[];
};

export type StandardContextMenuState = {
  selection: GridSelection;
  activeCell: CellCoord | null;
  // 追加(1.19.0 / 複数の範囲): 足した範囲(最後の範囲 selection より前)。
  extraSelections?: readonly NonNullable<GridSelection>[] | undefined;
  // 追加(2.10.0 / タッチ操作): クリップボードを読めなかったときの案内の文(省くと「Ctrl+V で貼り付けてください」。
  //   指の長押しで開いたメニューでは、キーボードが無いので別の文にします)。
  pasteFailedText?: string | undefined;
};

// 選んだ範囲の行(グリッドの中の番号)。列の選択は行を決めないので null(対象の行だけ)。
const selectionRows = (selection: GridSelection): [number, number] | null => {
  if (selection === null || selection.type === 'col') {
    return null;
  }
  if (selection.type === 'row') {
    return [Math.min(selection.startRow, selection.endRow), Math.max(selection.startRow, selection.endRow)];
  }
  const { start, end } = selection.range;
  return [Math.min(start.row, end.row), Math.max(start.row, end.row)];
};

type ResolvedTarget = {
  // 右クリックしたセル(結合なら左上。行番号なら行と最初のデータの列)。グリッドの中の番号。
  cell: CellCoord;
  rowHeader: boolean;
  // 切り取り・コピー・貼り付け・内容を消すの範囲。
  scope: ClipboardScope;
  // 行の挿入と削除の範囲(グリッドの中の番号)。
  rows: [number, number];
  // 選んだ範囲の中で開いた(範囲に効く)。外なら scope は対象だけで、選択は今のまま。
  inSelection: boolean;
  // 追加(1.19.0 / 複数の範囲): 足した範囲の中で開いたときの、行を削除の行(重ならない行の区間の和。上から)。
  //   このときは行の挿入を押せない形にします(行が 1 つの区間にならないため)。
  rowRuns?: [number, number][] | undefined;
};

// 追加(1.19.0 / 複数の範囲): 範囲の行の区間の和(上から。重なり・隣り合いはつなぐ)。列の範囲は対象の行だけ(1 つの範囲の
//   ときと同じ)。
const unionSelectionRows = (ranges: readonly NonNullable<GridSelection>[], targetRow: number): [number, number][] => {
  const spans = ranges
    .map((range) => selectionRows(range) ?? ([targetRow, targetRow] as [number, number]))
    .sort((a, b) => a[0] - b[0]);
  const out: [number, number][] = [];
  for (const [start, end] of spans) {
    const last = out[out.length - 1];
    if (last !== undefined && start <= last[1] + 1) {
      last[1] = Math.max(last[1], end);
    } else {
      out.push([start, end]);
    }
  }
  return out;
};

// 切り取り・内容を消すを押せる形にするか決めるときに、書けるセルを探すセルの数の上限(超える範囲は押せる形)。
const WRITABLE_SCAN_LIMIT = 2000;

// 範囲の終わりを押すのを待つ案内を出しておく時間(案内が消えても、押すか Escape まで待っている)。
const RANGE_PICK_NOTICE_MS = 10_000;

// 読み込み中に押せない項目(書き換える項目)。
const BUSY_SENSITIVE_ITEMS: ReadonlySet<GridContextMenuItemName> = /* @__PURE__ */ new Set<GridContextMenuItemName>([
  'cut',
  'paste',
  'clearContents',
  'insertRowAbove',
  'insertRowBelow',
  'moveRowUp',
  'moveRowDown',
  'deleteRows',
  'fillSeries',
  'fillCopy',
]);

// 修正(2.7.1 / 総点検 C2-04): メニューを開いている間に行や列が動いたときの読み替えです。開いたときの番号の区間を、行のキー /
//   列のキーで今の番号へ直します。消えた・並びが変わって 1 つの区間でなくなったら null(メニューを閉じて何もしない。番号の
//   ままだと、別の行を消したり書き換えたりしていた)。
type Span = [number, number];
const moveSpan = (
  [from, to]: Span,
  keyBefore: (index: number) => unknown,
  keyNow: (index: number) => unknown,
  first: number,
): Span | null => {
  if (first < 0) {
    return null;
  }
  for (let offset = 1; offset <= to - from; offset += 1) {
    if (keyBefore(from + offset) !== keyNow(first + offset)) {
      return null;
    }
  }
  return [first, first + to - from];
};

// 追加(2.9.0 / 総点検 V1-10): 行のキーの無い表の読み替え。行のオブジェクトで探し、見つからない行は、行の数が同じならその場で
//   値が替わった行(同じ番号)と見なします。indexes は今の行の索引の控え(要るときだけ作る)。
const moveRowsByObject = <T extends object,>(
  [from, to]: Span,
  before: RowModel<T>,
  now: RowModel<T>,
  indexes: Map<T, number>,
): Span | null => {
  const rowCount = now.getRowCount();
  const sameCount = rowCount === before.getRowCount();
  let shift: number | null = null;
  for (let index = from; index <= to; index += 1) {
    const row = before.getRow(index);
    let next: number | undefined = index;
    if (row === undefined || index >= rowCount || now.getRow(index) !== row) {
      if (indexes.size === 0) {
        for (let at = 0; at < rowCount; at += 1) {
          const candidate = now.getRow(at);
          if (candidate !== undefined) {
            indexes.set(candidate, at);
          }
        }
      }
      next = (row === undefined ? undefined : indexes.get(row)) ?? (sameCount ? index : undefined);
    }
    if (next === undefined || (shift !== null && next - index !== shift)) {
      return null;
    }
    shift = next - index;
  }
  return shift === null ? null : [from + shift, to + shift];
};

const createTargetLocator = <T extends object,>(
  target: ResolvedTarget,
  before: Pick<StandardContextMenuArgs<T>, 'rowModel' | 'orderedColumns' | 'hasRowKeys'>,
  getNow: () => Pick<StandardContextMenuArgs<T>, 'rowModel' | 'orderedColumns'> | null,
): (() => ResolvedTarget | null) => {
  let cache = { rowModel: before.rowModel, orderedColumns: before.orderedColumns, result: target as ResolvedTarget | null };

  const relocate = (now: Pick<StandardContextMenuArgs<T>, 'rowModel' | 'orderedColumns'>): ResolvedTarget | null => {
    let lost = false;
    const indexCache = new Map<GridRowKey, number>();
    const nowRowIndexes = new Map<T, number>();
    const rowSpan = (a: number, b: number): Span => {
      const span: Span = [Math.min(a, b), Math.max(a, b)];
      if (now.rowModel === before.rowModel) {
        return span;
      }
      // 修正(2.8.1 / 総点検 V1-05): 行が減った後は、開いたときの番号が今の行の数を超えることがある(行モデルの範囲の外は読まない)。
      const rowCount = now.rowModel.getRowCount();
      if (before.hasRowKeys === false) {
        const moved = moveRowsByObject(span, before.rowModel, now.rowModel, nowRowIndexes);
        lost ||= moved === null;
        return moved ?? span;
      }
      const keyNow = (index: number) => (index < rowCount ? now.rowModel.getRowKey(index) : undefined);
      const key = before.rowModel.getRowKey(span[0]);
      const first = keyNow(span[0]) === key ? span[0] : findViewRowIndexByKey(now.rowModel, key, indexCache);
      const moved = moveSpan(span, before.rowModel.getRowKey, keyNow, first);
      lost ||= moved === null;
      return moved ?? span;
    };
    const colSpan = (a: number, b: number): Span => {
      const span: Span = [Math.min(a, b), Math.max(a, b)];
      if (now.orderedColumns === before.orderedColumns) {
        return span;
      }
      const key = before.orderedColumns[span[0]]?.key;
      const moved = moveSpan(
        span,
        (index) => before.orderedColumns[index]?.key,
        (index) => now.orderedColumns[index]?.key,
        now.orderedColumns.findIndex((column) => column.key === key),
      );
      lost ||= moved === null;
      return moved ?? span;
    };
    const cellAt = (cell: CellCoord): CellCoord => ({ row: rowSpan(cell.row, cell.row)[0], col: colSpan(cell.col, cell.col)[0] });
    const moveSelection = <S extends GridSelection>(selection: S): S => {
      if (selection === null) {
        return selection;
      }
      if (selection.type === 'row') {
        const [startRow, endRow] = rowSpan(selection.startRow, selection.endRow);
        return { ...selection, startRow, endRow };
      }
      if (selection.type === 'col') {
        const [startCol, endCol] = colSpan(selection.startCol, selection.endCol);
        return { ...selection, startCol, endCol };
      }
      const { start, end } = selection.range;
      const [top, bottom] = rowSpan(start.row, end.row);
      const [left, right] = colSpan(start.col, end.col);
      return { ...selection, range: { start: { row: top, col: left }, end: { row: bottom, col: right } } };
    };
    const { scope } = target;
    const next: ResolvedTarget = {
      ...target,
      cell: cellAt(target.cell),
      rows: target.rowRuns === undefined ? rowSpan(...target.rows) : target.rows,
      scope: {
        ...scope,
        selection: moveSelection(scope.selection),
        activeCell: cellAt(scope.activeCell),
        ...(scope.extraSelections === undefined ? {} : { extraSelections: scope.extraSelections.map(moveSelection) }),
      },
    };
    if (target.rowRuns !== undefined) {
      const rowRuns = target.rowRuns.map(([start, end]) => rowSpan(start, end)).sort((a, b) => a[0] - b[0]);
      next.rowRuns = rowRuns;
      next.rows = [rowRuns[0]?.[0] ?? next.cell.row, rowRuns[rowRuns.length - 1]?.[1] ?? next.cell.row];
    }
    return lost ? null : next;
  };

  return () => {
    const now = getNow();
    if (now === null) {
      return null;
    }
    if (now.rowModel !== cache.rowModel || now.orderedColumns !== cache.orderedColumns) {
      cache = { rowModel: now.rowModel, orderedColumns: now.orderedColumns, result: relocate(now) };
    }
    return cache.result;
  };
};

export const createStandardContextMenu = <T extends object,>(): StandardContextMenu<T> => {
  let args: StandardContextMenuArgs<T> | null = null;
  // 開いているメニュー(名前を広げた params)と、その対象を今の番号へ読み替える口。
  let openedMenu: { params: GridContextMenuParams<T>; row: number; locate: () => ResolvedTarget | null } | null = null;
  // 追加(2.8.1 / 総点検 V1-06): serverSide の取り直しで、開いた行の位置がまだ読み込み中か。届くまで閉じずに待ちます(同じ所に
  //   同じ行が届けば続けて使え、別の行なら閉じる。待つ間に押しても何もしない)。
  const isTargetLoading = ({ rowModel }: StandardContextMenuArgs<T>, row: number): boolean =>
    row < rowModel.getRowCount() &&
    rowModel.getRow(row) === undefined &&
    rowModel.getLabelRow?.(row) === undefined &&
    rowModel.getGroupRow?.(row) === undefined;
  // 書き換える項目を広げたメニューの params(読み込みが始まったときに、そのメニューが開いていれば閉じる)。
  let busySensitiveParams: GridContextMenuParams<T> | null = null;

  const resolveTarget = (
    current: StandardContextMenuArgs<T>,
    params: GridContextMenuParams<T>,
    state: StandardContextMenuState,
  ): ResolvedTarget => {
    const offset = current.rowModel.pageStart ?? 0;
    const target = params.target;
    const row = target.rowIndex - offset;
    // 追加(1.19.0 / 複数の範囲): 範囲を足していて、どれかの範囲の中で開いたら、すべての範囲に効かせます。
    const extras = state.extraSelections;
    if (params.isTargetSelected && state.selection !== null && extras !== undefined && extras.length > 0) {
      const rowHeader = target.type === 'rowHeader';
      const raw = rowHeader ? { row, col: resolveFirstDataColIndex(current.orderedColumns) } : { row, col: target.colIndex };
      const span = rowHeader ? null : (current.getSpan?.(raw.row, raw.col) ?? null);
      const cell = span === null ? raw : { row: span.top, col: span.left };
      const rowRuns = unionSelectionRows([...extras, state.selection], row);
      return {
        cell,
        rowHeader,
        scope: { selection: state.selection, activeCell: state.activeCell ?? cell, extraSelections: extras },
        rows: [rowRuns[0]?.[0] ?? row, rowRuns[rowRuns.length - 1]?.[1] ?? row],
        inSelection: true,
        rowRuns,
      };
    }
    if (target.type === 'rowHeader') {
      const firstCol = resolveFirstDataColIndex(current.orderedColumns);
      const selected = params.isTargetSelected ? selectionRows(state.selection) : null;
      const [startRow, endRow] = selected ?? [row, row];
      const col = state.activeCell?.col ?? firstCol;
      return {
        cell: { row, col: firstCol },
        rowHeader: true,
        scope: { selection: { type: 'row', startRow, endRow }, activeCell: { row: startRow, col } },
        rows: [startRow, endRow],
        inSelection: selected !== null,
      };
    }
    const raw = { row, col: target.colIndex };
    const span = current.getSpan?.(raw.row, raw.col) ?? null;
    const cell = span === null ? raw : { row: span.top, col: span.left };
    if (params.isTargetSelected && state.selection !== null) {
      const rows = selectionRows(state.selection);
      return {
        cell,
        rowHeader: false,
        scope: { selection: state.selection, activeCell: state.activeCell ?? cell },
        rows: rows ?? (span === null ? [cell.row, cell.row] : [span.top, span.bottom]),
        inSelection: true,
      };
    }
    // 範囲の外: そのセル(結合なら結合の全体)だけ。
    const range =
      span === null
        ? { start: cell, end: cell }
        : { start: { row: span.top, col: span.left }, end: { row: span.bottom, col: span.right } };
    return {
      cell,
      rowHeader: false,
      scope: { selection: { type: 'cell', range }, activeCell: cell },
      rows: span === null ? [cell.row, cell.row] : [span.top, span.bottom],
      inSelection: false,
    };
  };

  const action = (item: {
    id: string;
    label: string;
    onSelect: () => void;
    disabled?: boolean;
    danger?: boolean;
    shortcut?: string | undefined;
  }): GridContextMenuItem => {
    const out: GridContextMenuItem = { kind: 'action', id: item.id, label: item.label, onSelect: item.onSelect };
    if (item.disabled) {
      out.disabled = true;
    }
    if (item.danger) {
      out.danger = true;
    }
    if (item.shortcut !== undefined) {
      out.shortcut = item.shortcut;
    }
    return out;
  };

  // 対象に書けるセルがあるか(大きな範囲は見積もらずに「ある」とする。数えるのは WRITABLE_SCAN_LIMIT セルまで)。
  // 変更(1.19.0 / 複数の範囲): 足した範囲があれば、どれかの範囲に書けるセルがあるか。
  const hasWritableCell = (current: StandardContextMenuArgs<T>, scope: ClipboardScope): boolean => {
    const extras = scope.extraSelections;
    if (extras !== undefined && extras.length > 0) {
      return [...extras, scope.selection].some((selection) =>
        hasWritableCellIn(current, { selection, activeCell: scope.activeCell }),
      );
    }
    return hasWritableCellIn(current, scope);
  };

  const hasWritableCellIn = (current: StandardContextMenuArgs<T>, scope: ClipboardScope): boolean => {
    const isWritable = current.isCellWritable;
    if (!isWritable) {
      return true;
    }
    const { selection, activeCell } = scope;
    const colCount = current.orderedColumns.length;
    const rowCount = current.rowModel.getRowCount();
    const [top, bottom, left, right] =
      selection === null
        ? [activeCell.row, activeCell.row, activeCell.col, activeCell.col]
        : selection.type === 'row'
          ? [Math.min(selection.startRow, selection.endRow), Math.max(selection.startRow, selection.endRow), 0, colCount - 1]
          : selection.type === 'col'
            ? [0, rowCount - 1, Math.min(selection.startCol, selection.endCol), Math.max(selection.startCol, selection.endCol)]
            : [
                Math.min(selection.range.start.row, selection.range.end.row),
                Math.max(selection.range.start.row, selection.range.end.row),
                Math.min(selection.range.start.col, selection.range.end.col),
                Math.max(selection.range.start.col, selection.range.end.col),
              ];
    if ((bottom - top + 1) * (right - left + 1) > WRITABLE_SCAN_LIMIT) {
      return true;
    }
    for (let row = top; row <= bottom; row += 1) {
      for (let col = left; col <= right; col += 1) {
        if (isWritable({ row, col })) {
          return true;
        }
      }
    }
    return false;
  };

  // そのセルの近くに数秒の案内を出します(読み上げにも届く)。
  const showNoticeAt = (current: StandardContextMenuArgs<T>, cell: CellCoord, text: string, durationMs?: number) => {
    const root = current.gridRootRef?.current ?? null;
    if (root === null) {
      return;
    }
    const rowKey = current.rowModel.getRowKey(cell.row);
    const column = current.orderedColumns[cell.col];
    const anchor = rowKey !== undefined && rowKey !== null && column ? findBodyCellElement(root, rowKey, column.key) : null;
    showGridNotice(root, anchor, text, durationMs);
  };

  const selectSingleCell = (current: StandardContextMenuArgs<T>, cell: CellCoord) => {
    current.dispatch(gridActions.startSelection(cell));
    current.dispatch(gridActions.endSelection());
  };

  // 対象を選ぶ(範囲の外で開いたときだけ。中なら選択はもう対象)。貼り付けを読めなかったときに、案内のキーがそこへ貼るように。
  const selectTarget = (current: StandardContextMenuArgs<T>, target: ResolvedTarget) => {
    if (target.inSelection) {
      return;
    }
    const { selection, activeCell } = target.scope;
    if (selection !== null && selection.type === 'row') {
      current.dispatch(gridActions.startRowSelection(selection.startRow, activeCell.col));
      current.dispatch(gridActions.updateRowSelection(selection.endRow));
      current.dispatch(gridActions.endSelection());
      return;
    }
    if (selection !== null && selection.type === 'cell') {
      current.dispatch(gridActions.startSelection(selection.range.start));
      current.dispatch(gridActions.updateSelection(selection.range.end));
      current.dispatch(gridActions.endSelection());
      return;
    }
    selectSingleCell(current, activeCell);
  };

  const expandInsert = (
    current: StandardContextMenuArgs<T>,
    target: ResolvedTarget,
    direction: 'above' | 'below',
    locate: () => ResolvedTarget | null,
  ): GridContextMenuItem[] => {
    const { texts, rowModel } = current;
    // 変更(1.19.0 / 実アプリの点検 MR1-05・MR3-07・MR5-02): 足した範囲の中で開いたら、行を削除と同じく範囲の行の和で数えます
    //   (押せない形のときに「上に 7 行」と「4 行を削除」が並んでいた)。
    let count = 0;
    for (const [start, end] of target.rowRuns ?? [target.rows]) {
      count += countDataRowsInRange(rowModel, start, end);
    }
    const label =
      count <= 1
        ? direction === 'above'
          ? texts.contextMenuInsertRowAbove
          : texts.contextMenuInsertRowBelow
        : formatLocaleText(direction === 'above' ? texts.contextMenuInsertRowsAbove : texts.contextMenuInsertRowsBelow, {
            count,
          });
    // 追加(1.19.0 / 複数の範囲): 足した範囲の中で開いたときは押せない形(行が 1 つの区間にならない)。
    const disabled =
      target.rowRuns !== undefined ||
      current.busy ||
      count === 0 ||
      count > MAX_INSERT_ROWS ||
      !current.createRow ||
      !current.onRowsChange;
    return [
      action({
        id: direction === 'above' ? 'ssg-insert-row-above' : 'ssg-insert-row-below',
        label,
        disabled,
        onSelect: () => {
          const latest = args;
          const now = locate();
          if (
            latest === null ||
            now === null ||
            latest.busy ||
            // 修正(2.9.0 / 総点検 V1-09): 開いている間に使えなくなった(readOnly・グループ化した など)。
            !latest.availability.insertRows ||
            !latest.createRow ||
            !latest.onRowsChange ||
            now.rowRuns !== undefined
          ) {
            return;
          }
          const plan = resolveRowInsertPlan(latest.rowModel, latest.rows.length, now.rows[0], now.rows[1], direction);
          if (plan === null || plan.count > MAX_INSERT_ROWS) {
            return;
          }
          const createRow = latest.createRow;
          const newRows = Array.from({ length: plan.count }, () => createRow());
          const first = newRows[0];
          latest.onRowsChange(insertRowsAt(latest.rows, plan.position, newRows));
          // 足した最初の行の同じ列へ(行番号なら今のアクティブセルの列)。絞り込みで見えない行になったら動かない。
          if (first !== undefined) {
            latest.revealAfterRowsChange?.(latest.getRowKey(first, plan.position), now.scope.activeCell.col);
          }
        },
      }),
    ];
  };

  const expandDelete = (
    current: StandardContextMenuArgs<T>,
    target: ResolvedTarget,
    locate: () => ResolvedTarget | null,
  ): GridContextMenuItem[] => {
    const { texts, rowModel } = current;
    // 変更(1.19.0 / 複数の範囲): 足した範囲の中で開いたら、範囲の行の和。
    const runs = target.rowRuns ?? [target.rows];
    let count = 0;
    for (const [start, end] of runs) {
      count += countDataRowsInRange(rowModel, start, end);
    }
    return [
      action({
        id: 'ssg-delete-rows',
        label: count <= 1 ? texts.contextMenuDeleteRow : formatLocaleText(texts.contextMenuDeleteRows, { count }),
        danger: true,
        disabled: current.busy || count === 0 || !current.onRowsChange,
        onSelect: () => {
          const latest = args;
          const now = locate();
          if (latest === null || now === null || latest.busy || !latest.availability.deleteRows || !latest.onRowsChange) {
            return;
          }
          const sources = (now.rowRuns ?? [now.rows]).flatMap(([start, end]) => resolveRowDeleteSources(latest.rowModel, start, end));
          if (sources.length === 0) {
            return;
          }
          latest.onRowsChange(deleteRowsAt(latest.rows, sources));
          // 同じ表示の位置のセル 1 つ(行が減って範囲の外なら、行の数が変わったときに最後の行へ寄る)。
          selectSingleCell(latest, { row: now.rows[0], col: now.scope.activeCell.col });
        },
      }),
    ];
  };

  // 追加(2.12.0 / アクセシビリティ): 行を上へ / 下へ動かす。1 行だけを動かすので、何行かの範囲の中で開いたときは押せない形
  //   (結合のセルを開いたときは、結合の左上の行)。
  const expandMoveRow = (
    current: StandardContextMenuArgs<T>,
    target: ResolvedTarget,
    direction: 'up' | 'down',
    locate: () => ResolvedTarget | null,
  ): GridContextMenuItem[] => {
    const isSingleRow = ({ rowRuns, inSelection, rows, cell }: ResolvedTarget): boolean => {
      if (rowRuns !== undefined || !inSelection || rows[0] === rows[1]) {
        return rowRuns === undefined;
      }
      const span = args?.getSpan?.(cell.row, cell.col) ?? null;
      return span !== null && rows[0] >= span.top && rows[1] <= span.bottom;
    };
    const { texts } = current;
    return [
      action({
        id: direction === 'up' ? 'ssg-move-row-up' : 'ssg-move-row-down',
        label: direction === 'up' ? texts.contextMenuMoveRowUp : texts.contextMenuMoveRowDown,
        shortcut: formatMoveShortcut(direction, current.isMac),
        disabled: current.busy || !isSingleRow(target) || !current.rowMoves?.canMove(target.cell.row, direction),
        onSelect: () => {
          const now = locate();
          if (args !== null && now !== null && !args.busy && args.availability.moveRows && isSingleRow(now)) {
            args.rowMoves?.move(now.cell.row, direction);
          }
        },
      }),
    ];
  };

  // 追加(2.12.0 / WCAG 2.5.7): 右クリックしたセルを起点に、次に押したセルまでを選びます(引く・Shift を押すの代わり)。
  const expandRangePick = (
    current: StandardContextMenuArgs<T>,
    target: ResolvedTarget,
    locate: () => ResolvedTarget | null,
  ): GridContextMenuItem[] =>
    target.rowHeader
      ? []
      : [
          action({
            id: 'ssg-select-range',
            label: current.texts.contextMenuSelectRange,
            onSelect: () => {
              const latest = args;
              const now = locate();
              if (latest === null || now === null || !latest.startRangePick) {
                return;
              }
              selectSingleCell(latest, now.cell);
              latest.dispatch(gridActions.activateCell(now.cell));
              latest.startRangePick();
              showNoticeAt(latest, now.cell, latest.texts.selectRangeHint, RANGE_PICK_NOTICE_MS);
            },
          }),
        ];

  // 追加(2.12.0 / アクセシビリティ): 選んだ範囲の空のセルを、範囲の初めの値から埋める。埋められない範囲(空のセルが無い・間に値が
  //   ある など)と、範囲の外・足した範囲で開いたときは押せない形。見込みは 1 つのメニューで 1 回だけ作ります(大きな範囲を 2 回読まない)。
  let fillPlanCache: { params: GridContextMenuParams<T>; plan: FillMenuPlan | null } | null = null;
  const expandFill = (
    current: StandardContextMenuArgs<T>,
    params: GridContextMenuParams<T>,
    target: ResolvedTarget,
    kind: GridFillKind,
    locate: () => ResolvedTarget | null,
  ): GridContextMenuItem[] => {
    if (target.rowHeader) {
      return [];
    }
    if (fillPlanCache?.params !== params) {
      const { scope } = target;
      const plan =
        target.inSelection && target.rowRuns === undefined ? (current.fill?.plan(scope.selection, scope.activeCell) ?? null) : null;
      fillPlanCache = { params, plan };
    }
    const { plan } = fillPlanCache;
    const { texts } = current;
    return [
      action({
        id: kind === 'series' ? 'ssg-fill-series' : 'ssg-fill-copy',
        label:
          kind === 'copy'
            ? texts.contextMenuFillCopy
            : plan?.seriesAvailable && plan.preview !== null
              ? formatLocaleText(texts.contextMenuFillSeriesPreview, plan.preview)
              : texts.contextMenuFillSeries,
        disabled: current.busy || plan === null || (kind === 'series' && !plan.seriesAvailable),
        onSelect: () => {
          const latest = args;
          const now = locate();
          if (latest === null || now === null || latest.busy || !latest.availability.fill || !latest.fill) {
            return;
          }
          const count = latest.fill.run(now.scope.selection, now.scope.activeCell, kind);
          announce(latest.gridRootRef?.current ?? null, formatLocaleText(latest.texts.cellsFilled, { count }));
        },
      }),
    ];
  };

  const expandNote = (
    current: StandardContextMenuArgs<T>,
    target: ResolvedTarget,
    locate: () => ResolvedTarget | null,
  ): GridContextMenuItem[] => {
    const notes = current.notes;
    if (!notes || target.rowHeader) {
      return [];
    }
    const { texts } = current;
    const noteTarget = notes.resolveTarget(target.cell);
    const writable = notes.isWritable();
    const shortcut = formatContextMenuShortcut('note', current.isMac);
    const open = () => {
      const now = locate();
      if (now !== null) {
        args?.notes?.open(now.cell);
      }
    };
    if (noteTarget === null) {
      return [
        action({
          id: 'ssg-note',
          label: writable ? texts.contextMenuAddNote : texts.contextMenuViewNote,
          disabled: true,
          onSelect: open,
        }),
      ];
    }
    const note = noteTarget.note;
    if (note === undefined) {
      return writable
        ? [action({ id: 'ssg-note', label: texts.contextMenuAddNote, shortcut, onSelect: open })]
        : [action({ id: 'ssg-note', label: texts.contextMenuViewNote, disabled: true, onSelect: open })];
    }
    if (!writable || note.readOnly === true) {
      return [action({ id: 'ssg-note', label: texts.contextMenuViewNote, shortcut, onSelect: open })];
    }
    return [
      action({ id: 'ssg-note', label: texts.contextMenuEditNote, shortcut, onSelect: open }),
      action({
        id: 'ssg-note-delete',
        label: texts.contextMenuDeleteNote,
        onSelect: () => {
          const now = locate();
          if (now !== null) {
            args?.notes?.remove(now.cell);
          }
        },
      }),
    ];
  };

  const expandFilterByValue = (current: StandardContextMenuArgs<T>, target: ResolvedTarget): GridContextMenuItem[] => {
    if (target.rowHeader) {
      return [];
    }
    const { texts, rowModel, orderedColumns } = current;
    const column = orderedColumns[target.cell.col];
    const row = rowModel.getRow(target.cell.row);
    // ツリーデータの集計のセルは、画面の値(集計)が行の値ではないので押せない形(名前は画面の値。1.18.0 の点検 MN3-01)。
    const aggregates = column ? current.rowModel.getTreeRow?.(target.cell.row)?.aggregates : undefined;
    const isAggregate = aggregates !== undefined && column !== undefined && column.key in aggregates;
    const filterType =
      column && !isSyntheticColumnKey(column.key) && !isAggregate ? (current.resolveFilterType?.(column) ?? null) : null;
    const value = isAggregate ? aggregates[column.key] : column && row != null ? getCellValue(row, column) : undefined;
    const built = filterType === null ? null : buildFilterByValueDescriptor(filterType, value, texts);
    const blank = built?.blank ?? (value == null || value === '' || (Array.isArray(value) && value.length === 0));
    const display =
      column && row != null ? truncateFilterByValueLabel(formatCellText(column, value, row, current.multiSelectSeparator)) : '';
    const label =
      blank || display === ''
        ? texts.contextMenuFilterByBlank
        : formatLocaleText(texts.contextMenuFilterByValue, { value: display });
    return [
      action({
        id: 'ssg-filter-by-value',
        label,
        disabled: built === null || !current.applyColumnFilter,
        onSelect: () => {
          if (built !== null && column) {
            args?.applyColumnFilter?.(column.key, built.descriptor);
          }
        },
      }),
    ];
  };

  const expandSort = (
    current: StandardContextMenuArgs<T>,
    target: ResolvedTarget,
    direction: SortDirection,
  ): GridContextMenuItem[] => {
    if (target.rowHeader) {
      return [];
    }
    const column = current.orderedColumns[target.cell.col];
    const sortable = column !== undefined && !isSyntheticColumnKey(column.key) && current.sortColumn !== undefined;
    return [
      action({
        id: direction === 'asc' ? 'ssg-sort-ascending' : 'ssg-sort-descending',
        label: direction === 'asc' ? current.texts.contextMenuSortAscending : current.texts.contextMenuSortDescending,
        disabled: !sortable,
        onSelect: () => {
          const latest = args;
          if (!column || latest === null) {
            return;
          }
          // 同じ向きで並んでいれば何もしない(列メニューと違って今の向きの印が無いので、外すと意図と逆になる)。
          const sort = latest.getSort?.() ?? [];
          if (sort.length === 1 && sort[0]?.columnKey === column.key && sort[0].direction === direction) {
            return;
          }
          latest.sortColumn?.(column.key, direction);
        },
      }),
    ];
  };

  const expand: StandardContextMenu<T>['expand'] = (name, params, state) => {
    const current = args;
    if (current === null) {
      return [];
    }
    const { texts, availability, isMac } = current;
    const target = resolveTarget(current, params, state);
    if (openedMenu?.params !== params) {
      openedMenu = { params, row: target.cell.row, locate: createTargetLocator(target, current, () => args) };
    }
    const { locate } = openedMenu;
    if (BUSY_SENSITIVE_ITEMS.has(name)) {
      busySensitiveParams = params;
    }
    switch (name) {
      case 'separator':
        return [{ kind: 'separator' }];
      case 'copy':
        return [
          action({
            id: 'ssg-copy',
            label: texts.contextMenuCopy,
            shortcut: formatContextMenuShortcut('copy', isMac),
            // 追加(1.19.0 / 実アプリの点検 MR1-04・MR2-06): 足した範囲がつなげない形(行も列もそろわない・重なる)なら押せない形
            //   (押せるときは今までどおり disabled を持たない)。
            ...(target.scope.extraSelections !== undefined && current.canCopy?.(target.scope) === false ? { disabled: true } : {}),
            onSelect: () => {
              const now = locate();
              if (now !== null) {
                args?.copy(now.scope);
              }
            },
          }),
        ];
      case 'cut':
        if (!availability.write) {
          return [];
        }
        return [
          action({
            id: 'ssg-cut',
            label: texts.contextMenuCut,
            shortcut: formatContextMenuShortcut('cut', isMac),
            // 変更(1.19.0 / 実アプリの点検 MR1-04・MR2-06): 足した範囲があると切り取れないので押せない形。
            disabled:
              current.busy ||
              !current.cut ||
              (target.scope.extraSelections?.length ?? 0) > 0 ||
              !hasWritableCell(current, target.scope),
            onSelect: () => {
              const now = locate();
              if (args !== null && now !== null && !args.busy) {
                args.cut?.(now.scope);
              }
            },
          }),
        ];
      case 'paste': {
        if (!availability.write) {
          return [];
        }
        const key = formatContextMenuShortcut('paste', isMac);
        // 読めなかった(クリップボードが無い・ブラウザに断られた)とき: 対象を選んでから案内(キーの貼り付けはアクティブセルへ入るため)。
        const failPaste = () => {
          const failed = args;
          const now = locate();
          if (failed === null || now === null || failed.busy) {
            return;
          }
          selectTarget(failed, now);
          const cell = now.scope.activeCell;
          if (failed.onPasteFailed) {
            failed.onPasteFailed(cell);
            return;
          }
          showNoticeAt(failed, cell, state.pasteFailedText ?? formatLocaleText(failed.texts.contextMenuPasteFailed, { key }));
        };
        return [
          action({
            id: 'ssg-paste',
            label: texts.contextMenuPaste,
            shortcut: key,
            disabled: current.busy || current.pasteText === undefined,
            onSelect: () => {
              const latest = args;
              if (latest === null || latest.busy) {
                return;
              }
              const read = latest.readClipboardText;
              if (!read) {
                failPaste();
                return;
              }
              read().then(
                (text) => {
                  const now = locate();
                  if (now !== null) {
                    args?.pasteText?.(text, now.scope);
                  }
                },
                failPaste,
              );
            },
          }),
        ];
      }
      case 'clearContents':
        if (!availability.write) {
          return [];
        }
        return [
          action({
            id: 'ssg-clear-contents',
            label: texts.contextMenuClearContents,
            shortcut: formatContextMenuShortcut('clear', isMac),
            disabled: current.busy || !current.clear || !hasWritableCell(current, target.scope),
            onSelect: () => {
              const now = locate();
              if (args !== null && now !== null && !args.busy) {
                args.clear?.(now.scope);
              }
            },
          }),
        ];
      case 'insertRowAbove':
      case 'insertRowBelow':
        return availability.insertRows ? expandInsert(current, target, name === 'insertRowAbove' ? 'above' : 'below', locate) : [];
      case 'deleteRows':
        return availability.deleteRows ? expandDelete(current, target, locate) : [];
      case 'moveRowUp':
      case 'moveRowDown':
        return availability.moveRows ? expandMoveRow(current, target, name === 'moveRowUp' ? 'up' : 'down', locate) : [];
      case 'selectRangeFromHere':
        return availability.rangePick ? expandRangePick(current, target, locate) : [];
      case 'fillSeries':
      case 'fillCopy':
        return availability.fill ? expandFill(current, params, target, name === 'fillSeries' ? 'series' : 'copy', locate) : [];
      case 'note':
        return availability.note ? expandNote(current, target, locate) : [];
      case 'filterByValue':
        return availability.filterByValue ? expandFilterByValue(current, target) : [];
      case 'sortAscending':
      case 'sortDescending':
        return availability.sort ? expandSort(current, target, name === 'sortAscending' ? 'asc' : 'desc') : [];
      case 'revertChanges':
        return availability.revert ? params.revertItems : [];
      default:
        return [];
    }
  };

  return {
    update: (next) => {
      const previous = args;
      args = next;
      // 描く途中(Solid 版)や effect の中で閉じないよう、次のマイクロタスクで。
      const closeOpened = (opened: GridContextMenuParams<T>) => {
        queueMicrotask(() => {
          if (args?.getOpenMenuParams?.() === opened) {
            args.closeMenu?.();
          }
        });
      };
      // 追加(2.7.1 / 総点検 C2-04): 開いている間に対象の行や列が無くなったら(1 つの区間でなくなったら)閉じます。
      if (
        openedMenu !== null &&
        (previous?.rowModel !== next.rowModel || previous.orderedColumns !== next.orderedColumns)
      ) {
        if (next.getOpenMenuParams?.() !== openedMenu.params) {
          openedMenu = null;
        } else if (openedMenu.locate() === null && !isTargetLoading(next, openedMenu.row)) {
          closeOpened(openedMenu.params);
        }
      }
      // 変更(2.9.0 / 総点検 V1-09): 開いている間に書き換えられなくなった(readOnly になった)ときも閉じます。
      const isLocked = (current: StandardContextMenuArgs<T>) => current.busy || !current.availability.write;
      if (previous === null || isLocked(previous) || !isLocked(next) || busySensitiveParams === null) {
        return;
      }
      const opened = busySensitiveParams;
      busySensitiveParams = null;
      if (next.getOpenMenuParams?.() === opened) {
        closeOpened(opened);
      }
    },
    resolveDefaultItems: (targetType) =>
      args === null ? [] : resolveDefaultContextMenuItems(targetType, args.availability),
    expand,
  };
};

// 表として使える標準の項目(シェルが props と機能から決める)。
export const resolveStandardContextMenuAvailability = (input: {
  readOnly: boolean;
  isServerSide: boolean;
  // clientSide の onRowsChange か、serverSide の書き込み口(dataSource.updateRows)がある。
  canWriteCells: boolean;
  hasRowsChange: boolean;
  hasCreateRow: boolean;
  grouping: boolean;
  treeData: boolean;
  notes: boolean;
  columnFilter: boolean;
  sorting: boolean;
  changeTracking: boolean;
  // 行のドラッグの掴み手 / フィルハンドルを出しているか(省けば出していない)。
  rowDrag?: boolean | undefined;
  fillHandle?: boolean | undefined;
  // 範囲の選択(enableRangeSelection)を使う表か。
  rangeSelection?: boolean | undefined;
}): StandardContextMenuAvailability => {
  const clientRows = !input.isServerSide && input.hasRowsChange && !input.readOnly && !input.treeData;
  return {
    write: !input.readOnly && input.canWriteCells,
    insertRows: clientRows && input.hasCreateRow && !input.grouping,
    deleteRows: clientRows,
    moveRows: input.rowDrag === true,
    rangePick: input.rangeSelection === true,
    fill: input.fillHandle === true,
    note: input.notes,
    filterByValue: input.columnFilter,
    sort: input.sorting,
    revert: input.changeTracking && !input.readOnly,
  };
};