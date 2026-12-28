// 変更(非依存化 ③-9): 本体は controllers/columnAutosizeRunner.ts(React 非依存)へ移設し、本 hook は
//   useController で最新 args を渡し、isAutosizing(overlay 表示)を useSyncExternalStore で購読する
//   薄いアダプタです。runAutosize の参照は安定します。
import { useCallback } from 'react';
import type { GridColumn } from '../model/gridTypes';
import type {
  ColumnAutosizeRunnerArgs,
  createColumnAutosizeRunner,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnAutosizeRunner';
import { useLateCommandQueue, useLateController, useLateSnapshot } from './useController';

// 変更(/lazy の初回を軽くする 2026-12-28): ランナーを作る関数を引数で受けます(hooks/useColumnMenuController の説明を参照)。届く前の
//   runAutosize(列の境界のダブルクリック)は控えて、届いたら測ります。autoSizeColumns を書いた表は届くまで骨組みで待つので、
//   ここには来ません(core logic/lazyFeatures の resolveLazyFeatureWait)。
export type CreateColumnAutosizeRunner = typeof createColumnAutosizeRunner;

const getIdle = () => false;

export const useColumnAutosizeRunner = <T extends object,>(
  args: ColumnAutosizeRunnerArgs<T>,
  create: CreateColumnAutosizeRunner | undefined,
) => {
  const runner = useLateController(create, (make) => make<T>(), args);
  const isAutosizing = useLateSnapshot(runner, getIdle);
  const queue = useLateCommandQueue(runner);
  const runLater = useCallback(
    (columns: GridColumn<T>[]): Promise<void> => {
      queue.push((late) => {
        void late.runAutosize(columns);
      });
      return Promise.resolve();
    },
    [queue],
  );
  return { isAutosizing, runAutosize: runner?.runAutosize ?? runLater };
};

export default useColumnAutosizeRunner;