// 追加(2.10.0 / カード表示 view="cards"): 一覧のカードに何を並べるかと、カードの間のキーの決まりです(純粋な計算。React 版と
//   Solid 版の view/CardViewLayer とシェルが使う)。
import type { GridTreeRow } from '../model/gridTypes.core';
import type { GridCardViewOptions, GridColumn, GridRowKey, RowModel } from '../model/gridTypes.unbound';
import { getCellValue } from '../utils/permissions';
import { formatCellText } from './cellText';
import { isUnsavedCell, type UnsavedCells } from './changeTracking';
import { isSyntheticColumnKey } from './detailRow';
import { resolveSelectOptionRowHeight } from './selectEditorState';

// 候補を選ぶ画面の 1 行の高さ。表の一覧(optionHeight)より低くはせず、名前と説明の 2 行が入る高さから始めます。
export const resolveCardOptionHeight = (optionHeight: number | undefined): number => Math.max(48, resolveSelectOptionRowHeight(optionHeight));

export type CardColumn<T extends object> = { column: GridColumn<T>; colIndex: number };

export type CardLayout<T extends object> = {
  title: CardColumn<T> | undefined;
  subtitle: readonly CardColumn<T>[];
  value: CardColumn<T> | undefined;
  details: readonly CardColumn<T>[];
  // 見えている(合成でない)列。
  byKey: ReadonlyMap<string, CardColumn<T>>;
};

// 題名の列(一覧のカードと編集画面で同じ): 書いた列、無ければ右上の値に使っていない先頭の列。
export const resolveCardTitleColumn = <T extends object,>(
  visibleColumns: readonly GridColumn<T>[],
  { title, value }: { title?: string | undefined; value?: string | undefined },
): GridColumn<T> | undefined => {
  const columns = visibleColumns.filter((column) => !isSyntheticColumnKey(column.key));
  return columns.find((column) => column.key === title) ?? columns.find((column) => column.key !== value) ?? columns[0];
};

// 型だけの宣言です(ブラウザに process は無く、利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

const toColumnKeys = (keys: string | readonly string[] | undefined): readonly string[] =>
  typeof keys === 'string' ? [keys] : (keys ?? []);

// 同じ列の知らせは 1 回だけ(cardView をインラインで渡すと描くたびに呼ばれる)。
let warnedCardKeys: Set<string> | null = null;

// 開発時だけ: cardView に書いた列のうち、列定義に無いもの(打ち間違い)を知らせます。隠しているだけの列は知らせません。
export const warnUnknownCardKeys = <T extends object,>(
  { title, subtitle, value, details, fields }: Pick<GridCardViewOptions<T>, 'title' | 'subtitle' | 'value' | 'details' | 'fields'>,
  columns: readonly { key: string }[],
): void => {
  // 列をあとから読み込む表では、列が届くまで見ません。
  if (process.env.NODE_ENV === 'production' || columns.length === 0) {
    return;
  }
  warnedCardKeys ??= new Set();
  const keys = [title, ...toColumnKeys(subtitle), value, ...toColumnKeys(details), ...(fields ?? []).flatMap((group) => group.columns)];
  for (const key of new Set(keys)) {
    if (key === undefined || warnedCardKeys.has(key) || columns.some((column) => column.key === key)) {
      continue;
    }
    warnedCardKeys.add(key);
    console.warn(
      `[spreadsheet-grid] cardView: 列定義(columns)に無い列 \`${key}\` があります(無視します。書き間違いでないか確かめてください)。\n` +
        `[spreadsheet-grid] cardView: \`${key}\` is not in the columns (ignored; check for typos).`,
    );
  }
};

// 何も書かなければ、先頭の列を題名、次の 2 列をその下に並べます。見えていない列のキーは飛ばします。
export const resolveCardLayout = <T extends object,>(
  visibleColumns: readonly GridColumn<T>[],
  options: Pick<GridCardViewOptions<T>, 'title' | 'subtitle' | 'value' | 'details'>,
): CardLayout<T> => {
  const all = visibleColumns.flatMap((column, colIndex) => (isSyntheticColumnKey(column.key) ? [] : [{ column, colIndex }]));
  const byKey = new Map(all.map((entry) => [entry.column.key, entry]));
  const pick = (keys: string | readonly string[]) => toColumnKeys(keys).flatMap((key) => byKey.get(key) ?? []);
  const value = options.value === undefined ? undefined : byKey.get(options.value);
  const titleColumn = resolveCardTitleColumn(visibleColumns, options);
  const title = titleColumn && byKey.get(titleColumn.key);
  const details = pick(options.details ?? []);
  return {
    title,
    value,
    details,
    subtitle:
      options.subtitle === undefined
        ? all.filter((entry) => entry !== title && entry !== value && !details.includes(entry)).slice(0, 2)
        : pick(options.subtitle),
    byKey,
  };
};

// 列の値の文字(表のセルと同じ。ツリーの親の集計のある列は集計値)。見えていない列は空。
export const resolveCardText = <T extends object,>(
  entry: CardColumn<T> | undefined,
  row: T,
  treeRow: GridTreeRow | undefined,
  separator: string,
): string => {
  if (entry === undefined) {
    return '';
  }
  const { column } = entry;
  const aggregates = treeRow?.aggregates;
  const value = aggregates !== undefined && Object.hasOwn(aggregates, column.key) ? aggregates[column.key] : getCellValue(row, column);
  return formatCellText(column, value, row, separator);
};

// 保存していないセルの数(trackChanges。saved = 列のキー → 保存済みの値)。
export const countUnsavedCardCells = <T extends object,>(
  row: T,
  saved: UnsavedCells | undefined,
  byKey: CardLayout<T>['byKey'],
): number => {
  let count = 0;
  for (const key of saved?.keys() ?? []) {
    const entry = byKey.get(key);
    if (entry !== undefined && isUnsavedCell(row, entry.column, saved)) {
      count += 1;
    }
  }
  return count;
};

type CardKeyEvent = Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>;

// カードの間のキー: 'open' = アクティブなカードを開く / 'check' = 行選択のチェック(無い表では開く)/ 'treeOpen'・'treeClose' = 木の
//   開閉(表と同じ Alt+Shift+↓ / ↑)/ 'pass' = 表のキー操作へ(行の移動・元に戻す・検索)/ 'ignore' = 何もしない(見えないセルへの
//   打ち込み・Delete・貼り付け・左右の移動を起こさない。ブラウザの既定の動きは残す)。
export const resolveCardKey = (event: CardKeyEvent): 'open' | 'check' | 'treeOpen' | 'treeClose' | 'pass' | 'ignore' => {
  const { key, altKey, shiftKey } = event;
  if (event.ctrlKey || event.metaKey) {
    return !altKey && /^(z|y|f|home|end|arrowup|arrowdown)$/i.test(key) && !(shiftKey && !/^z$/i.test(key)) ? 'pass' : 'ignore';
  }
  if (altKey && shiftKey) {
    return key === 'ArrowDown' ? 'treeOpen' : key === 'ArrowUp' ? 'treeClose' : 'ignore';
  }
  if (altKey || shiftKey) {
    return 'ignore';
  }
  if (key === 'Enter' || key === 'F2') {
    return 'open';
  }
  if (key === ' ') {
    return 'check';
  }
  return ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Escape'].includes(key) ? 'pass' : 'ignore';
};

export type CardKeyArgs<T extends object> = {
  rowModel: RowModel<T>;
  openCard: (rowKey: GridRowKey) => void;
  // 行選択のチェックがある表だけ。
  toggleChecked: ((rowIndex: number) => void) | undefined;
  // ツリーデータの表だけ。
  setTreeRowOpen: ((rowKey: GridRowKey, open: boolean) => void) | undefined;
};

// controllers/keyboardController の onCardKeyDown の中身。true = ここで済んだ(表のキー操作へ渡さない)。グループの見出しの開閉
//   (Enter / Space)は表のキー操作がする。
export const handleCardKeyDown = <T extends object,>(
  event: CardKeyEvent & { target: EventTarget | null; preventDefault: () => void },
  activeRow: number | null,
  { rowModel, openCard, toggleChecked, setTreeRowOpen }: CardKeyArgs<T>,
): boolean => {
  const action = resolveCardKey(event);
  // 中身のリンクなどにフォーカスがあるときのキーは、そのまま中身へ。
  const inContent = event.target instanceof Element && event.target.closest('.ssg-card-content a[href], .ssg-card-content [role]') !== null;
  if (action === 'pass' || action === 'ignore' || activeRow === null || inContent) {
    return action !== 'pass';
  }
  if (rowModel.getGroupRow?.(activeRow)) {
    return event.key === 'F2';
  }
  if (!rowModel.getRow(activeRow) || rowModel.getLabelRow?.(activeRow) || rowModel.getRemovedRow?.(activeRow)) {
    return true;
  }
  event.preventDefault();
  const rowKey = rowModel.getRowKey(activeRow);
  if (action === 'treeOpen' || action === 'treeClose') {
    setTreeRowOpen?.(rowKey, action === 'treeOpen');
  } else if (action === 'check' && toggleChecked) {
    toggleChecked(activeRow);
  } else {
    openCard(rowKey);
  }
  return true;
};