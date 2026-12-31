// 追加(2.12.0 / アクセシビリティ): 引かずに列を 1 つ動かす操作の、列メニューの項目と読み上げの文です(React 版・Solid 版で共有。
//   行き先は logic/columnStepMove、確定は列見出しのドラッグのコントローラの moveColumnStep)。列の並べ替えの機能が使うので、
//   /lazy は列のドラッグの中身と一緒に後から読みます。
import type { ColumnMenuMove } from '../logic/columnMenuItems';
import { resolveColumnStepMove, type ColumnStepDirection, type ColumnStepMoveInput } from '../logic/columnStepMove';
import { formatLocaleText, type FeatureLocaleText } from '../logic/localeText';
import type { DEFAULT_COLUMN_REORDER_LOCALE_TEXT } from '../logic/localeTextFeatures';
import { announce } from './liveAnnouncer';

// 列メニューに出す項目: その列と、入っているグループ(外側から)。
const list = <T extends object,>(input: ColumnStepMoveInput<T>, columnKey: string): ColumnMenuMove[] => {
  const canMove = (direction: ColumnStepDirection, groupKey?: string) =>
    resolveColumnStepMove(input, columnKey, direction, groupKey) !== null;
  return [
    { canMoveLeft: canMove('left'), canMoveRight: canMove('right') },
    ...(input.columnGroups?.tree.pathByColumn.get(columnKey) ?? []).map(({ key, title }) => ({
      groupKey: key,
      groupTitle: title,
      canMoveLeft: canMove('left', key),
      canMoveRight: canMove('right', key),
    })),
  ];
};

export type ColumnStepMoveTarget<T extends object> = Pick<ColumnStepMoveInput<T>, 'columns' | 'columnGroups'> & {
  gridRootRef: { readonly current: HTMLElement | null };
  localeTexts: object;
};

// 動かして、着いた列の番号(行番号の列を 1 とする = 支援技術が読む aria-colindex と同じ)を読み上げます。
const run = <T extends object,>(
  moveColumnStep: (columnKey: string, direction: ColumnStepDirection, groupKey?: string | undefined) => number | null,
  { columns, columnGroups, gridRootRef, localeTexts }: ColumnStepMoveTarget<T>,
  columnKey: string,
  direction: ColumnStepDirection,
  groupKey?: string | undefined,
): void => {
  const texts = localeTexts as FeatureLocaleText<typeof DEFAULT_COLUMN_REORDER_LOCALE_TEXT>;
  const index = moveColumnStep(columnKey, direction, groupKey);
  const title =
    groupKey !== undefined
      ? columnGroups?.tree.groups.get(groupKey)?.title
      : columns.find((column) => column.key === columnKey)?.title;
  announce(
    gridRootRef.current,
    index === null
      ? texts.columnMoveBlocked
      : formatLocaleText(texts.columnMoved, { column: title || groupKey || columnKey, position: index + 2 }),
  );
};

export const COLUMN_STEP_MOVES = { list, run };
export type ColumnStepMoves = typeof COLUMN_STEP_MOVES;