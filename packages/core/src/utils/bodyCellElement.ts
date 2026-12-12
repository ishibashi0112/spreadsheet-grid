// 追加(1.18.0): 描いたセルの要素を行のキーと列のキーで探します(メモの画面と貼り付けの案内を置く基準)。行は 3 ペインに分かれるので、
//   行の要素を行のキーで探してから列のキーのセルを探します。展開行のカードの中の入れ子のグリッドは見ません。描かれていなければ null。
import type { GridRowKey } from '../model/gridTypes.unbound';

export const findBodyCellElement = (root: HTMLElement, rowKey: GridRowKey, columnKey: string): HTMLElement | null => {
  const key = String(rowKey);
  for (const row of Array.from(root.querySelectorAll<HTMLElement>('.ssg-body-row[data-row-key]'))) {
    if (row.getAttribute('data-row-key') !== key || row.closest('[data-ssg-detail]') !== null) {
      continue;
    }
    for (const cell of Array.from(row.querySelectorAll<HTMLElement>('.ssg-body-cell[data-ssg-col-key]'))) {
      if (cell.getAttribute('data-ssg-col-key') === columnKey) {
        return cell;
      }
    }
  }
  return null;
};

// 追加(1.19.0 / 実アプリの点検 MR3-01): 行の番号(内部の番号 = data-row-index)と列のキーで探します。行のキーを持たない行
//   (グループ行)のセルの基準に使います。展開行のカードの中は見ません。描かれていなければ null。
export const findBodyCellElementAt = (root: HTMLElement, rowIndex: number, columnKey: string): HTMLElement | null => {
  const index = String(rowIndex);
  for (const row of Array.from(root.querySelectorAll<HTMLElement>('.ssg-body-row[data-row-index]'))) {
    if (row.getAttribute('data-row-index') !== index || row.closest('[data-ssg-detail]') !== null) {
      continue;
    }
    for (const cell of Array.from(row.querySelectorAll<HTMLElement>('.ssg-body-cell[data-ssg-col-key]'))) {
      if (cell.getAttribute('data-ssg-col-key') === columnKey) {
        return cell;
      }
    }
  }
  return null;
};