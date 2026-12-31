// 追加(2.12.0 / アクセシビリティ): 列(と列のグループ)を、引かずに 1 つ隣へ動かすときの行き先です(列メニューの「左へ移動」
//   「右へ移動」と Alt+Shift+← / →)。純関数で、確定は列見出しのドラッグと同じ口(applyColumnOrderAndPin)へ流します。
//   - 動くのは同じペイン(左の固定 / 中央 / 右の固定)の中だけ。固定の境は越えません(固定は列メニューの「列の固定」)。
//   - 1 つ隣 = 画面に出ている隣の列の向こう側。隠した列・行のグループ化で隠れた列は数えません(ドラッグと同じ)。
//   - 列のグループ(columnGroups)があるときは、ドラッグと同じ「置ける所」のうち、その向きで一番近い所。中の列はグループの外へ
//     出ず、グループに入らない列とグループそのものは、隣のグループをまるごと飛び越えます。
import type { GridColumn } from '../model/gridTypes.unbound';
import { getColumnPane, type ColumnPane, type GridPaneLayout } from './geometry';
import { isSyntheticColumnKey } from './detailRow';
import type {
  ColumnGroupDragItem,
  ColumnGroupTree,
  resolveColumnDragItem,
  resolveColumnGroupDragItem,
  resolveColumnGroupDropPlacement,
} from './columnGroups';

export type ColumnStepDirection = 'left' | 'right';

// 列のグループの部品(ドラッグの ColumnGroupDragSupport と同じもの。グループの無い構成に実体を持ち込まない)。
export type ColumnStepGroupSupport = {
  tree: ColumnGroupTree;
  resolveColumnDragItem: typeof resolveColumnDragItem;
  resolveColumnGroupDragItem: typeof resolveColumnGroupDragItem;
  resolveColumnGroupDropPlacement: typeof resolveColumnGroupDropPlacement;
};

export type ColumnStepMoveInput<T extends object> = {
  columns: readonly GridColumn<T>[];
  paneLayout: GridPaneLayout<T>;
  columnGroups?: ColumnStepGroupSupport | null | undefined;
};

export type ColumnStepMove = {
  // 動かした後の全列の key(非表示の列も保つ)。
  keys: string[];
  // 動かした後の、画面の列の並びでの番号(0 から。グループなら最初の列。行番号の列は数えない)。
  index: number;
};

// 動かす列のペインで画面に出ている列(画面の並び)。入りきらずに中央へ回した固定列も列定義の固定で数えるので、3 つのペインを
//   続けて見ます。
const resolveShownPaneEntries = <T extends object,>(
  paneKeys: ReadonlySet<string>,
  paneLayout: GridPaneLayout<T>,
): { key: string; index: number }[] =>
  [paneLayout.left, paneLayout.center, paneLayout.right].flatMap(({ entries }) =>
    entries
      .filter(({ column }) => !isSyntheticColumnKey(column.key) && paneKeys.has(column.key))
      .map(({ column, logicalIndex }) => ({ key: column.key, index: logicalIndex })),
  );

// 動かす列を抜いて anchorKey の手前(null = そのペインの最後の列の後ろ)へ入れた並び。ほかの列の並びは変えません。
const insertColumnKeys = <T extends object,>(
  columns: readonly GridColumn<T>[],
  movingKeys: ReadonlySet<string>,
  pane: ColumnPane,
  anchorKey: string | null,
): string[] => {
  const rest = columns.filter((column) => !movingKeys.has(column.key));
  const at =
    anchorKey === null
      ? rest.reduce((end, column, index) => (getColumnPane(column) === pane ? index + 1 : end), 0)
      : rest.findIndex((column) => column.key === anchorKey);
  const keys = rest.map((column) => column.key);
  keys.splice(at, 0, ...columns.filter((column) => movingKeys.has(column.key)).map((column) => column.key));
  return keys;
};

// 1 つ隣へ動かした並び。動かせなければ null(ペインの端・グループの端・画面に出ていない列)。groupKey を渡すと、その列のペインに
//   あるグループの列をまとめて動かします。
export const resolveColumnStepMove = <T extends object,>(
  { columns, paneLayout, columnGroups: groups }: ColumnStepMoveInput<T>,
  columnKey: string,
  direction: ColumnStepDirection,
  groupKey?: string | undefined,
): ColumnStepMove | null => {
  const column = columns.find((candidate) => candidate.key === columnKey);
  if (column === undefined) {
    return null;
  }
  const pane = getColumnPane(column);
  const item: ColumnGroupDragItem | null = !groups
    ? { keys: new Set([columnKey]), ancestors: [] }
    : groupKey === undefined
      ? groups.resolveColumnDragItem(groups.tree, columnKey)
      : groups.resolveColumnGroupDragItem(groups.tree, groupKey, columns, pane);
  if (item === null) {
    return null;
  }
  const paneKeys = columns.filter((other) => getColumnPane(other) === pane).map((other) => other.key);
  const entries = resolveShownPaneEntries(new Set(paneKeys), paneLayout);
  const shown = entries.map((entry) => entry.key);
  const first = shown.findIndex((key) => item.keys.has(key));
  if (first < 0) {
    return null;
  }
  const movingCount = shown.filter((key) => item.keys.has(key)).length;
  const last = shown.reduce((end, key, index) => (item.keys.has(key) ? index : end), first);
  const step = direction === 'right' ? 1 : -1;
  // slot = 「shown の何番目の手前か」。右は右隣の向こう(last + 2)から、左は左隣の手前(first - 1)から、置ける所を探します。
  for (let slot = direction === 'right' ? last + 2 : first - 1; slot >= 0 && slot <= shown.length; slot += step) {
    const placement = groups
      ? groups.resolveColumnGroupDropPlacement(groups.tree, item, shown, slot, slot, slot, paneKeys)
      : { anchorKey: shown[slot] ?? null };
    const keys = placement === null ? null : insertColumnKeys(columns, item.keys, pane, placement.anchorKey);
    // 隠れた列を避けて寄せた結果、今と同じ並びになる所は飛ばします。
    if (keys !== null && keys.some((key, index) => key !== columns[index].key)) {
      return { keys, index: entries[0].index + (direction === 'right' ? slot - movingCount : slot) };
    }
  }
  return null;
};