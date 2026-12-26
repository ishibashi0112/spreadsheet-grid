// 追加(2.10.0 / カード表示 view="cards"): 一覧のカードに何を並べるかと、カードの間のキーの決まりです(純粋な計算。React 版と
//   Solid 版の view/CardViewLayer とシェルが使う)。
import type { GridCardViewOptions, GridColumn } from '../model/gridTypes.unbound';
import { getCellValue } from '../utils/permissions';
import { isSyntheticColumnKey } from './detailRow';

export const DEFAULT_CARD_HEIGHT = 76;
// 表の本体の行の高さと同じ下限(押せる大きさ)。
export const MIN_CARD_HEIGHT = 44;

export const resolveCardHeight = (cardHeight: number | undefined): number =>
  cardHeight !== undefined && Number.isFinite(cardHeight) ? Math.max(Math.round(cardHeight), MIN_CARD_HEIGHT) : DEFAULT_CARD_HEIGHT;

export type CardColumn<T extends object> = { column: GridColumn<T>; colIndex: number };

export type CardLayout<T extends object> = {
  title: CardColumn<T> | undefined;
  subtitle: readonly CardColumn<T>[];
  value: CardColumn<T> | undefined;
  details: readonly CardColumn<T>[];
  // 見えている(合成でない)列。
  byKey: ReadonlyMap<string, CardColumn<T>>;
};

// 何も書かなければ、先頭の列を題名、次の 2 列をその下に並べます。見えていない列のキーは飛ばします。
export const resolveCardLayout = <T extends object,>(
  visibleColumns: readonly GridColumn<T>[],
  options: Pick<GridCardViewOptions<T>, 'title' | 'subtitle' | 'value' | 'details'>,
): CardLayout<T> => {
  const all = visibleColumns.flatMap((column, colIndex) => (isSyntheticColumnKey(column.key) ? [] : [{ column, colIndex }]));
  const byKey = new Map(all.map((entry) => [entry.column.key, entry]));
  const pick = (keys: readonly string[]) => keys.flatMap((key) => byKey.get(key) ?? []);
  const value = options.value === undefined ? undefined : byKey.get(options.value);
  const title = (options.title === undefined ? undefined : byKey.get(options.title)) ?? all.find((entry) => entry !== value) ?? all[0];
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

// 保存していないセルの数(trackChanges。originals = 列のキー → 保存済みの値)。
export const countUnsavedCardCells = <T extends object,>(
  row: T,
  originals: ReadonlyMap<string, unknown> | undefined,
  byKey: CardLayout<T>['byKey'],
): number => {
  let count = 0;
  for (const [key, original] of originals ?? []) {
    const entry = byKey.get(key);
    if (entry !== undefined && !Object.is(original, getCellValue(row, entry.column))) {
      count += 1;
    }
  }
  return count;
};

// カードの間のキー: 'open' = アクティブなカードを開く / 'pass' = 表のキー操作へ(行の移動・元に戻す・検索)/ 'ignore' = 何もしない
//   (見えないセルへの打ち込み・Delete・貼り付け・左右の移動を起こさない。ブラウザの既定の動きは残す)。
export const resolveCardKey = (
  event: Pick<KeyboardEvent, 'key' | 'ctrlKey' | 'metaKey' | 'altKey' | 'shiftKey'>,
): 'open' | 'pass' | 'ignore' => {
  if (event.ctrlKey || event.metaKey) {
    return !event.altKey && /^(z|y|f|home|end|arrowup|arrowdown)$/i.test(event.key) && !(event.shiftKey && !/^z$/i.test(event.key))
      ? 'pass'
      : 'ignore';
  }
  if (event.altKey || event.shiftKey) {
    return 'ignore';
  }
  if (event.key === 'Enter' || event.key === 'F2' || event.key === ' ') {
    return 'open';
  }
  return ['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', 'Escape'].includes(event.key) ? 'pass' : 'ignore';
};