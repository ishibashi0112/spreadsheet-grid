// 追加(2.12.0 / アクセシビリティ): 引かずに範囲を埋める操作(右クリックの「連続データで埋める」「コピーで埋める」)で、選んだ範囲を
//   「元の値」と「埋める空のセル」に分けます(React 非依存)。たとえば 10・20 と、その下の空の 8 セルを選んで開くと、下へ埋めます。
//   - 上から見て値のある行が続き、残りの行がすべて空なら下へ。そうでなければ、左から見て値のある列が続き、残りがすべて空なら右へ。
//     どちらでもなければ埋めません(入っている値は上書きしない。上書きして写すのは Ctrl+D / Ctrl+R)。
//   - 値を見るのは、範囲の最後の行(右へなら最後の列)で書けるセルのある列(行)だけです(書けない ID の列などを一緒に選んでいても
//     埋められるように)。残りの中の書けないセルに値があっても、書かないので数えません。書けて値のあるセルが 1 つでもあれば、
//     どの列(行)でも埋めません(上書きになるため)。
//   - ラベル行・グループ行・入力行・合成列は飛ばします。まだ読み込んでいない行(serverSide)に当たったら埋めません。
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';
import { getCellValue } from '../utils/permissions';
import { isSyntheticColumnKey } from './detailRow';
import { isFilledCell, isStructuralRow, type BuildFillEditsParams, type FillRange, type FillTarget } from './fillHandle';

export type FillPlan = {
  source: FillRange;
  target: FillTarget;
  // 埋める値を先に見せる分(初めの 2 行 / 2 列まで。交わる向きも PREVIEW_CROSS まで)。
  preview: { source: FillRange; target: FillTarget };
};

// 元の値として見る行 / 列の数の上限(値で埋まった大きな範囲を開くたびに終わりまで読まない)。
const MAX_SEED_LINES = 1000;
const PREVIEW_CROSS = 50;
// 交わる向き(下へなら列、右へなら行)の数の上限。100 万行を選んで開くたびに、右へ埋められるかを全部の行で調べない。
const MAX_CROSS_LINES = 100_000;

export const resolveFillFromSelection = <T extends object,>({
  range,
  rowModel,
  columns,
  canWriteCell,
}: {
  range: FillRange;
} & Pick<BuildFillEditsParams<T>, 'rowModel' | 'columns' | 'canWriteCell'>): FillPlan | null => {
  const dataRow = (row: number) => !isStructuralRow(rowModel as RowModel<T>, row);
  const dataCol = (col: number) => columns[col] !== undefined && !isSyntheticColumnKey((columns[col] as GridColumn<T>).key);
  let unloaded = false;

  // 値のあるセルか。writableOnly なら書けるセルだけ。
  const holdsValue = (rowIndex: number, col: number, writableOnly: boolean): boolean => {
    const row = rowModel.getRow(rowIndex) as T | undefined;
    if (row === undefined) {
      unloaded = true;
      return true;
    }
    const column = columns[col] as GridColumn<T>;
    const value = getCellValue(row, column);
    return (
      isFilledCell(value) &&
      !(Array.isArray(value) && value.length === 0) &&
      (!writableOnly || canWriteCell(rowIndex, col, row, column))
    );
  };

  const resolveAlong = (vertical: boolean): FillPlan | null => {
    const [from, to, crossFrom, crossTo] = vertical
      ? [range.startRow, range.endRow, range.startCol, range.endCol]
      : [range.startCol, range.endCol, range.startRow, range.endRow];
    const [isLine, isCross] = vertical ? [dataRow, dataCol] : [dataCol, dataRow];
    let last = to;
    while (last > from && !isLine(last)) {
      last -= 1;
    }
    const isWritable = (line: number, cross: number): boolean => {
      const [rowIndex, col] = vertical ? [line, cross] : [cross, line];
      const row = rowModel.getRow(rowIndex) as T | undefined;
      return row !== undefined && canWriteCell(rowIndex, col, row, columns[col] as GridColumn<T>);
    };
    if (crossTo - crossFrom >= MAX_CROSS_LINES) {
      return null;
    }
    const holds = (line: number, cross: number, writableOnly: boolean): boolean =>
      vertical ? holdsValue(line, cross, writableOnly) : holdsValue(cross, line, writableOnly);
    const dataLines: number[] = [];
    const crossLines: number[] = [];
    for (let cross = crossFrom; cross <= crossTo; cross += 1) {
      if (!isCross(cross)) {
        continue;
      }
      dataLines.push(cross);
      if (isWritable(last, cross)) {
        // 最後の行(列)に値があれば、埋める先が無い(値で埋まった大きな範囲は、ここですぐ終わる)。
        if (holds(last, cross, false)) {
          return null;
        }
        crossLines.push(cross);
      }
    }

    let seedEnd = -1;
    let seeds = 0;
    // 空の行 / 列(埋める先)の初めの 2 つ。
    const blanks: number[] = [];
    for (let line = from; line <= last; line += 1) {
      if (!isLine(line)) {
        continue;
      }
      if (blanks.length === 0 && crossLines.some((cross) => holds(line, cross, false))) {
        seedEnd = line;
        seeds += 1;
        if (unloaded || seeds > MAX_SEED_LINES) {
          return null;
        }
        continue;
      }
      if (seeds === 0 || dataLines.some((cross) => holds(line, cross, true))) {
        return null;
      }
      if (blanks.length < 2) {
        blanks.push(line);
      }
    }
    if (blanks.length === 0) {
      return null;
    }
    const build = (end: number, crossEnd: number): { source: FillRange; target: FillTarget } =>
      vertical
        ? {
            source: { startRow: from, endRow: seedEnd, startCol: crossFrom, endCol: crossEnd },
            target: {
              direction: 'down',
              range: { startRow: seedEnd + 1, endRow: end, startCol: crossFrom, endCol: crossEnd },
            },
          }
        : {
            source: { startRow: crossFrom, endRow: crossEnd, startCol: from, endCol: seedEnd },
            target: {
              direction: 'right',
              range: { startRow: crossFrom, endRow: crossEnd, startCol: seedEnd + 1, endCol: end },
            },
          };
    return {
      ...build(to, crossTo),
      preview: build(blanks[blanks.length - 1] as number, Math.min(crossTo, crossFrom + PREVIEW_CROSS - 1)),
    };
  };

  const down = range.endRow > range.startRow ? resolveAlong(true) : null;
  return down ?? (unloaded || range.endCol === range.startCol ? null : resolveAlong(false));
};