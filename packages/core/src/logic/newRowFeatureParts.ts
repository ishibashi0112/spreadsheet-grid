// 追加(後から読む入口 2026-12-17): 入力行の機能の部品(engine/newRowController と React 版・Solid 版の features/newRow)だけが
//   使う関数です(範囲の選択を入力行の外へ寄せる決まりと、空の入力行の文字)。logic/newRow から分けました。本体は行モデルから
//   読むだけの関数(newRow)を使い、ここは後から読む入口 /lazy では入力行を書いた表のときだけ読み込まれます。
import type { CellCoord, GridColumn, GridSelection, GridUiState } from '../model/gridTypes.unbound';

// 範囲の選択を入力行の外へ寄せます(engine の reducer の包みから。入力行の番号 = entry)。
//   - 入力行から始めた範囲(ドラッグ / Shift+クリック / Shift+矢印 / 行の選択)は、アクティブセルの 1 セルにします。
//   - データの行から入力行まで広げた範囲は、最後のデータの行までにします。
//   - 入力行でない範囲を選んでいる間は、アクティブセルを入力行に置きません(最後のデータの行へ)。列の選択はそのまま。
const sameCell = (a: CellCoord | null, b: CellCoord): boolean => a !== null && a.row === b.row && a.col === b.col;

// 追加(1.19.0 / 複数の範囲): 足した範囲は入力行の手前で切り、入力行から始まる範囲は外します(列の範囲はそのまま)。
const confineExtraSelections = (
  extras: readonly NonNullable<GridSelection>[],
  entry: number,
): readonly NonNullable<GridSelection>[] => {
  let changed = false;
  const out: NonNullable<GridSelection>[] = [];
  for (const range of extras) {
    if (range.type === 'cell') {
      const top = Math.min(range.range.start.row, range.range.end.row);
      const bottom = Math.max(range.range.start.row, range.range.end.row);
      if (top >= entry) {
        changed = true;
        continue;
      }
      if (bottom >= entry) {
        changed = true;
        const left = Math.min(range.range.start.col, range.range.end.col);
        const right = Math.max(range.range.start.col, range.range.end.col);
        out.push({ type: 'cell', range: { start: { row: top, col: left }, end: { row: entry - 1, col: right } } });
        continue;
      }
    } else if (range.type === 'row') {
      const top = Math.min(range.startRow, range.endRow);
      const bottom = Math.max(range.startRow, range.endRow);
      if (top >= entry) {
        changed = true;
        continue;
      }
      if (bottom >= entry) {
        changed = true;
        out.push({ type: 'row', startRow: top, endRow: entry - 1 });
        continue;
      }
    }
    out.push(range);
  }
  return changed ? out : extras;
};

export const confineSelectionToDataRows = (input: GridUiState, entry: number): GridUiState => {
  if (entry < 0 || input.selection === null) {
    return input;
  }
  const extras = input.extraSelections;
  const confinedExtras = extras === undefined || extras.length === 0 ? extras : confineExtraSelections(extras, entry);
  const state =
    confinedExtras === extras
      ? input
      : { ...input, extraSelections: confinedExtras !== undefined && confinedExtras.length > 0 ? confinedExtras : undefined };
  const { selection, activeCell } = state;
  if (selection === null) {
    return state;
  }
  // 変更(1.19.0 / 実アプリの点検 MR3-02・MR3-03): 入力行から始めた範囲(Ctrl + クリックで入力行を足したときを含む)は、足した範囲も
  //   外します(入力行は下書きなので、ほかの範囲と一緒には書かない。足したままだと 1 つのセルの貼り付けがほかの範囲にだけ入り、
  //   入力行は行にならなかった・下部バーが入力行を数えていた)。
  const collapse = (cell: CellCoord): GridUiState => {
    if (state.extraSelections !== undefined) {
      const next: GridUiState = { ...state, selection: { type: 'cell', range: { start: cell, end: cell } }, activeCell: cell };
      delete next.extraSelections;
      return next;
    }
    return sameCell(activeCell, cell) &&
      selection.type === 'cell' &&
      sameCell(selection.range.start, cell) &&
      sameCell(selection.range.end, cell)
      ? state
      : { ...state, selection: { type: 'cell', range: { start: cell, end: cell } }, activeCell: cell };
  };
  let next = selection;
  if (selection.type === 'cell') {
    const { start, end } = selection.range;
    if (start.row >= entry) {
      // 変更(1.10.0 の実アプリの点検 E5-03): アクティブセルだけをデータの行へ移したとき(ハンドルの setActiveCell)は、選択も
      //   そのセルへ置き直します(入力行へ引き戻していたので、入力行にいる間は setActiveCell が効かなかった)。
      return collapse(activeCell !== null && activeCell.row <= entry ? activeCell : { row: entry, col: start.col });
    }
    if (end.row >= entry) {
      next = { type: 'cell', range: { start, end: { row: entry - 1, col: end.col } } };
    }
  } else if (selection.type === 'row') {
    if (selection.startRow >= entry) {
      return collapse(activeCell !== null && activeCell.row < entry ? activeCell : { row: entry, col: activeCell?.col ?? 0 });
    }
    if (selection.endRow >= entry) {
      next = { ...selection, endRow: entry - 1 };
    }
  }
  const pullActive = activeCell !== null && activeCell.row >= entry && next.type !== 'col';
  if (next === selection && !pullActive) {
    return state;
  }
  return {
    ...state,
    selection: next,
    activeCell: pullActive && activeCell !== null ? { row: entry - 1, col: activeCell.col } : activeCell,
  };
};

// 空の入力行に出す文字(列ごと)。placeholder が関数なら列ごと、文字なら最初の編集できる列(firstEditableKey)だけ。
export const resolveNewRowPlaceholder = <T extends object,>(
  placeholder: string | ((column: GridColumn<T>) => string | null | undefined) | undefined,
  defaultText: string,
  column: GridColumn<T>,
  firstEditableKey: string | undefined,
): string | null => {
  if (typeof placeholder === 'function') {
    const text = placeholder(column);
    return text === undefined || text === null || text === '' ? null : text;
  }
  if (column.key !== firstEditableKey) {
    return null;
  }
  const text = placeholder ?? defaultText;
  return text === '' ? null : text;
};