// 追加(1.21.0 の実アプリの点検 AF1-03 / AF2-08 / AF4-05): 詳細フィルターの開発時の警告(React 版・Solid 版・エンジンで共通の文)。
//   どれも本番では何もしません。呼ぶ側も process.env.NODE_ENV !== 'production' の中で呼ぶので、本番の束から文ごと消えます。
import type { GridAdvancedFilter } from '../model/gridTypes.unbound';
import { countAdvancedFilterConditions, forEachAdvancedFilterCondition } from './advancedFilterShape';
import { warnUnregisteredFeatureMethod } from './featureWarnings';

// 型だけの宣言です(利用側のバンドラが process.env.NODE_ENV を文字列へ置き換える)。
declare const process: { env: { NODE_ENV?: string } };

const warnedOnce = /* @__PURE__ */ new Set<string>();

// openAdvancedFilter() が開けない理由。advancedFilter / toolPanel は機能セットに無い機能(/lite)。
export type OpenAdvancedFilterBlocker = 'advancedFilter' | 'toolPanel' | 'enableAdvancedFilter' | 'enableColumnFilter';

// AF2-08: openAdvancedFilter() が何もしないとき(理由ごとに 1 回)。
export const warnOpenAdvancedFilterBlocked = (blocker: OpenAdvancedFilterBlocker): void => {
  if (process.env.NODE_ENV === 'production') {
    return;
  }
  if (blocker === 'advancedFilter' || blocker === 'toolPanel') {
    warnUnregisteredFeatureMethod('openAdvancedFilter', blocker);
    return;
  }
  if (warnedOnce.has(`open:${blocker}`)) {
    return;
  }
  warnedOnce.add(`open:${blocker}`);
  console.warn(
    blocker === 'enableAdvancedFilter'
      ? '[spreadsheet-grid] `openAdvancedFilter()` が呼ばれましたが、enableAdvancedFilter の無い表なので何もしません。\n' +
          '[spreadsheet-grid] `openAdvancedFilter()` does nothing because the grid does not have enableAdvancedFilter.'
      : '[spreadsheet-grid] `openAdvancedFilter()` が呼ばれましたが、列フィルターが効かない表(enableColumnFilter={false}、または filtering の機能が無い構成)なので何もしません(詳細フィルターは列フィルターの上で動きます)。\n' +
          '[spreadsheet-grid] `openAdvancedFilter()` does nothing because column filters are off (enableColumnFilter={false}, or no filtering feature). The advanced filter needs them.',
  );
};

// AF1-03: columns から列を外すと、その列の条件は詳細フィルターから外れます(状態の reducer)。「いずれか」のまとまりの中の
//   条件なら絞り込みの結果が変わるので、外した列の条件があれば知らせます。prevColumns に無かった列(初めから無い列)は
//   reducer も触らないので数えません。
export const warnAdvancedFilterRemovedColumns = (
  filter: GridAdvancedFilter | null | undefined,
  prevColumns: readonly { key: string }[] | null,
  nextColumns: readonly { key: string }[],
): void => {
  if (process.env.NODE_ENV === 'production' || !filter || prevColumns === null) {
    return;
  }
  const nextKeys = new Set(nextColumns.map((column) => column.key));
  const prevKeys = new Set(prevColumns.map((column) => column.key));
  const removed: string[] = [];
  forEachAdvancedFilterCondition(filter, (condition) => {
    const key = condition.columnKey;
    if (!nextKeys.has(key) && prevKeys.has(key) && !removed.includes(key)) {
      removed.push(key);
    }
  });
  if (removed.length === 0) {
    return;
  }
  const list = removed.map((key) => `\`${key}\``).join(', ');
  console.warn(
    `[spreadsheet-grid] columns から列 ${list} を外したので、その列の条件を詳細フィルターから外しました` +
      '(「いずれか」のまとまりの中の条件なら、絞り込みの結果が変わります)。条件を残すには、列を外さずに visible: false で隠してください。\n' +
      `[spreadsheet-grid] Removed the advanced filter conditions on ${list} because the column was removed from columns ` +
      '(if they were in an "any" group, the result changes). To keep the conditions, hide the column with visible: false instead.',
  );
};

// 外から来た値の条件の数(まとまりは数えず、まとまりでも条件でもない項目は 1 つと数える)。
const countInputConditions = (input: unknown, depth: number): number => {
  if (input === null || input === undefined) {
    return 0;
  }
  const items = typeof input === 'object' ? (input as { items?: unknown }).items : undefined;
  if (!Array.isArray(items) || depth > 16) {
    return 1;
  }
  let count = 0;
  for (const item of items) {
    const isGroup = item !== null && typeof item === 'object' && Array.isArray((item as { items?: unknown }).items);
    count += isGroup ? countInputConditions(item, depth + 1) : 1;
  }
  return count;
};

// AF4-05: applyState / initialState の filters.advancedFilter のうち、読めずに捨てた条件があれば知らせます
//   (read = 読んだ結果。今の列に無い列の条件は別の警告)。
export const warnUnreadableAdvancedFilter = (
  source: 'applyState' | 'initialState',
  input: unknown,
  read: GridAdvancedFilter | null | undefined,
): void => {
  if (process.env.NODE_ENV === 'production') {
    return;
  }
  const dropped = countInputConditions(input, 0) - countAdvancedFilterConditions(read);
  if (dropped <= 0) {
    return;
  }
  console.warn(
    `[spreadsheet-grid] ${source}: 詳細フィルター(filters.advancedFilter)の読めない条件 ${dropped} 件を捨てました` +
      '(形の合わない条件・値の無い条件)。形は getState() の filters.advancedFilter と同じです。\n' +
      `[spreadsheet-grid] ${source}: dropped ${dropped} condition(s) of filters.advancedFilter that could not be read ` +
      '(wrong shape or no value). Use the same shape as getState().filters.advancedFilter.',
  );
};

// テスト用: 1 回だけの記録を消します。
export const resetAdvancedFilterWarnings = (): void => {
  warnedOnce.clear();
};