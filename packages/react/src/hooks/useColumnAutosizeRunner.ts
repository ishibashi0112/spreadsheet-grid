// 変更(非依存化 ③-9): 本体は controllers/columnAutosizeRunner.ts(React 非依存)へ移設し、本 hook は
//   useController で最新 args を渡し、isAutosizing(overlay 表示)を useSyncExternalStore で購読する
//   薄いアダプタです。runAutosize の参照は安定します。
import { useSyncExternalStore } from 'react';
import type {
  ColumnAutosizeRunnerArgs,
  createColumnAutosizeRunner,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnAutosizeRunner';
import { useLateController } from './useController';

// 変更(/lazy の初回を軽くする 2026-12-28): ランナーを作る関数を引数で受けます(hooks/useColumnMenuController の説明を参照)。届く前の
//   runAutosize(列の境界のダブルクリック)は控えて、届いたら測ります。autoSizeColumns を書いた表は届くまで骨組みで待つので、
//   ここには来ません(core logic/lazyFeatures の resolveLazyFeatureWait)。
export type CreateColumnAutosizeRunner = typeof createColumnAutosizeRunner;

export const useColumnAutosizeRunner = <T extends object,>(
  args: ColumnAutosizeRunnerArgs<T>,
  create: CreateColumnAutosizeRunner,
) => {
  const runner = useLateController(create, (make) => make<T>(), args);
  const isAutosizing = useSyncExternalStore(runner.subscribe, runner.getSnapshot, runner.getSnapshot);
  return { isAutosizing, runAutosize: runner.runAutosize };
};

export default useColumnAutosizeRunner;