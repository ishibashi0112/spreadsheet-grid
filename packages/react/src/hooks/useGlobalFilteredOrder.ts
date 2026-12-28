// 変更(非依存化 ③-11): 本体は controllers/globalFilteredOrder.ts(React 非依存)へ移設しました。
//   入力テキストの遅延(useDeferredValue)は React 固有なので本 hook に残し、同期経路は純関数を
//   useMemo、非同期経路は useController でキーを渡して進め、useSyncExternalStore で進捗 / 完了を
//   購読します。返り値(order / status / progress)と「計算中は order 参照が安定」の契約は従来どおりです。
import { useDeferredValue, useMemo } from 'react';
import type { GridColumn } from '../model/gridTypes';
import type {
  createGlobalFilteredOrderRunner,
  resolveSyncGlobalFilteredOrder,
  selectGlobalFilteredOrderResult,
  GlobalFilteredOrderResult,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/globalFilteredOrder';
import type { RowOrder } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/filtering';
import { useLateController, useLateSnapshot } from './useController';

export {
  ASYNC_GLOBAL_FILTER_ROW_THRESHOLD,
  type GlobalFilteredOrderResult,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/globalFilteredOrder';

type UseGlobalFilteredOrderArgs<T extends object> = {
  rows: T[];
  baseOrder: RowOrder;
  columns: GridColumn<T>[];
  globalText: string;
  // 追加(dogfood DF-18): true のときは文字を遅らせずに評価します(applyState で入れた検索。並べ替えだけの画面を挟まない)。
  urgent?: boolean;
  enabled: boolean;
};

// 変更(/lazy の初回を軽くする 2026-12-28): 計算は引数で受けます(本 hook は core から型だけを読む)。/lazy で届くまでは baseOrder を
//   そのまま返します(絞り込みがすでに掛かっているときは、シェルが読み込み中として扱う)。
export type GlobalFilteredOrderParts = {
  createRunner: typeof createGlobalFilteredOrderRunner;
  resolveSync: typeof resolveSyncGlobalFilteredOrder;
  selectResult: typeof selectGlobalFilteredOrderResult;
};

const getIdle = () => null;

export const useGlobalFilteredOrder = <T extends object,>({
  rows,
  baseOrder,
  columns,
  globalText,
  urgent = false,
  enabled,
}: UseGlobalFilteredOrderArgs<T>, parts: GlobalFilteredOrderParts | undefined): GlobalFilteredOrderResult => {
  const laggingText = useDeferredValue(globalText);
  const deferredText = urgent ? globalText : laggingText;
  const needle = deferredText.trim().toLowerCase();
  const key = useMemo(
    () => ({ rows, baseOrder, columns, needle }),
    [rows, baseOrder, columns, needle],
  );
  const syncResult = useMemo(
    () => (parts === undefined ? null : parts.resolveSync(key, deferredText, enabled)),
    [parts, key, deferredText, enabled],
  );
  const runner = useLateController(parts, (part) => part.createRunner<T>(), {
    ...key,
    needsAsync: parts !== undefined && syncResult === null,
  });
  const snapshot = useLateSnapshot(runner, getIdle);
  return parts === undefined || snapshot === null
    ? { order: baseOrder, status: 'idle', progress: 1 }
    : parts.selectResult(syncResult, snapshot, key);
};

export default useGlobalFilteredOrder;