// 追加(選択範囲の集計): 選択範囲の集計を求める薄いアダプタです(本体は core の controllers/selectionAggregatesRunner)。
//   同期経路は純関数を useMemo、大きな選択は useController でキーを渡して時間分割し、useSyncExternalStore で
//   進捗 / 完了を購読します。enabled=false(showSelectionAggregates=false / 下部バー非表示)では計算しません。
import { useMemo } from 'react';
import type { GridColumn, GridSelection, GridSelectionAggregates, RowModel } from '../model/gridTypes';
import type {
  createSelectionAggregatesRunner,
  resolveSyncSelectionAggregates,
  selectSelectionAggregatesResult,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/selectionAggregatesRunner';
import type {
  createSelectionAggregateTargetStabilizer,
  resolveSelectionAggregateTarget,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/selectionAggregates';
import type { MultiRangeSelectionCore } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/multiRangeSelection';
import { useLateController, useLateSnapshot, useLateValue } from './useController';

export type UseSelectionAggregatesArgs<T extends object> = {
  enabled: boolean;
  selection: GridSelection;
  viewRowCount: number;
  orderedColumns: GridColumn<T>[];
  rowModel: RowModel<T>;
  // 追加(1.19.0 / 複数の範囲): 前の範囲(最後の範囲は selection)と、和の帯を作る部品(機能が無い・効いていなければ省く)。
  extraSelections?: readonly NonNullable<GridSelection>[] | undefined;
  multiRange?: Pick<MultiRangeSelectionCore, 'toRangeRects' | 'splitRangesIntoBands' | 'toRangesAggregateTarget'> | undefined;
};

// 変更(/lazy の初回を軽くする 2026-12-28): 集計の計算は引数で受けます(本 hook は core から型だけを読む)。全部入りと /lite は機能の
//   部品(features/selectionAggregates)が渡し、/lazy は届くまで undefined = 集計なし(null)です。
export type SelectionAggregatesParts = {
  createRunner: typeof createSelectionAggregatesRunner;
  createTargetStabilizer: typeof createSelectionAggregateTargetStabilizer;
  resolveTarget: typeof resolveSelectionAggregateTarget;
  resolveSync: typeof resolveSyncSelectionAggregates;
  selectResult: typeof selectSelectionAggregatesResult;
};

const getIdle = () => null;

export const useSelectionAggregates = <T extends object,>(
  { enabled, selection, viewRowCount, orderedColumns, rowModel, extraSelections, multiRange }: UseSelectionAggregatesArgs<T>,
  parts: SelectionAggregatesParts | undefined,
): GridSelectionAggregates | null => {
  // columns をインラインで渡されても(毎レンダー新しい参照)、同じ範囲・同じ列なら対象の参照を保ちます
  //   (対象が変わると大きな選択の時間分割の計算が最初からやり直しになるため)。
  const stabilizeTarget = useLateValue(parts, (part) => part.createTargetStabilizer<T>());
  const target = useMemo(
    () =>
      parts === undefined || stabilizeTarget === null
        ? null
        : stabilizeTarget(
            !enabled
              ? null
              : multiRange !== undefined && extraSelections !== undefined && extraSelections.length > 0
                ? // 複数の範囲: すべての範囲の和(重なったセルは 1 回)を数えます。
                  multiRange.toRangesAggregateTarget(
                    multiRange.splitRangesIntoBands(
                      multiRange.toRangeRects(
                        selection ? [...extraSelections, selection] : extraSelections,
                        viewRowCount,
                        orderedColumns.length,
                      ),
                    ),
                    orderedColumns,
                  )
                : parts.resolveTarget(selection, viewRowCount, orderedColumns),
          ),
    [parts, stabilizeTarget, enabled, selection, viewRowCount, orderedColumns, extraSelections, multiRange],
  );
  const key = useMemo(() => ({ rowModel, target }), [rowModel, target]);
  const syncResult = useMemo(() => (parts === undefined ? null : parts.resolveSync(key)), [parts, key]);
  const runner = useLateController(parts, (part) => part.createRunner<T>(), {
    ...key,
    needsAsync: syncResult === undefined,
  });
  const snapshot = useLateSnapshot(runner, getIdle);
  // 計算中の値は呼ぶたびに新しいオブジェクトになるため memo して、slotContext の参照を無駄に変えないようにします。
  return useMemo(
    () => (parts === undefined || snapshot === null ? null : parts.selectResult(syncResult, snapshot, key)),
    [parts, syncResult, snapshot, key],
  );
};

export default useSelectionAggregates;