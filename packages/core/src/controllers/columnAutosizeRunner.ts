// 追加(非依存化 ③-9): 列幅の自動調整(autosize)を時間分割で実行するランナーです(React 非依存。
//   旧 hooks/useColumnAutosizeRunner の本体を移設)。
//   - runAutosize(columns): rowModel の全行を runChunked で走査して幅を集計し、完了時に
//     syncColumnWidths を dispatch します。実行中の再実行(世代切替)や rowModel の差し替えで中断します。
//   - isAutosizing(overlay 表示用): 開始から OVERLAY_DELAY_MS 経過しても続いていれば true。
//     レンダー中に読む値なので ValueStore(subscribe / getSnapshot)で公開します。
//   - args は update(毎レンダー)で受けた値を run 開始時にキャプチャし、yield 後は最新 args と比較して
//     rowModel の差し替えを検出します(変更(本体分解 E-6c): 旧 latest-ref 渡しを値渡しへ)。
//   prop autoSizeColumns による宣言的トリガーは controllers/autoSizeOnDataTrigger(/lazy の最初の JS に計測を入れないため別ファイル)。
import {
  canMeasureAutosize,
  createColumnWidthAccumulator,
  type AutosizeAggregateTextOf,
  type AutosizeCellLeadingWidth,
  type AutosizeChipOf,
  type AutosizeTotalRowTexts,
} from '../logic/columnAutosize';
import { runChunked } from '../logic/chunkedLoop';
import { createValueStore } from '../logic/valueStore';
import { gridActions } from '../model/gridActions';
import type { GridColumn, RowModel } from '../model/gridTypes.unbound';

// 計測が長引く場合にのみ overlay を出す遅延(ms)。短時間で終わる計測でちらつかせないため。
const OVERLAY_DELAY_MS = 180;

type ReadonlyRef<V> = { readonly current: V };

export type ColumnAutosizeRunnerArgs<T extends object> = {
  rowModel: RowModel<T>;
  gridRootRef: ReadonlyRef<HTMLElement | null>;
  // 現在の解決済み列幅(flex 解決済み)。
  columnWidths: Record<string, number>;
  dispatch: (action: ReturnType<typeof gridActions.syncColumnWidths>) => void;
  // 追加(見直し): 合計行の表示(列の key → 文字列と見出し)。幅に収めます。合計行が無ければ省略(従来どおり)。
  totalRowTexts?: AutosizeTotalRowTexts;
  // 追加(1.0.2 / 2026-11-09 実アプリの総点検 D-02): 状態チップのセルの中身(条件付き書式の機能があるときだけ)。
  chipOf?: AutosizeChipOf<T> | undefined;
  // 追加(1.1.0 / 固定行): 固定行(pinnedTopRows / pinnedBottomRows)。本体の行と同じく幅に収めます。
  pinnedRows?: readonly T[] | undefined;
  // 追加(1.9.0 / ツリーデータ): 文字の左に置く要素の幅(木の列の字下げと開閉の印)。
  cellLeadingWidth?: AutosizeCellLeadingWidth<T> | undefined;
  // 追加(1.9.0 / ツリーデータ): 子を持つ行の集計のセルの中身(集計の文字で測る)。
  aggregateTextOf?: AutosizeAggregateTextOf<T> | undefined;
};

export type ColumnAutosizeRunner<T extends object> = {
  update: (args: ColumnAutosizeRunnerArgs<T>) => void;
  runAutosize: (columns: GridColumn<T>[]) => Promise<void>;
  // isAutosizing の購読(useSyncExternalStore 互換)。
  subscribe: (listener: () => void) => () => void;
  getSnapshot: () => boolean;
  // 進行中の run を無効化し overlay タイマーを止めます(アンマウント時)。
  dispose: () => void;
};

export const createColumnAutosizeRunner = <T extends object,>(): ColumnAutosizeRunner<T> => {
  let args: ColumnAutosizeRunnerArgs<T> | null = null;
  const isAutosizing = createValueStore(false);
  let runGeneration = 0;
  let overlayTimer: ReturnType<typeof setTimeout> | null = null;

  const clearOverlayTimer = () => {
    if (overlayTimer !== null) {
      clearTimeout(overlayTimer);
      overlayTimer = null;
    }
  };

  const update = (next: ColumnAutosizeRunnerArgs<T>) => {
    args = next;
  };

  const runAutosize = async (columns: GridColumn<T>[]): Promise<void> => {
    if (args === null || columns.length === 0 || !canMeasureAutosize()) {
      return;
    }
    const {
      rowModel,
      gridRootRef,
      columnWidths: currentWidths,
      dispatch,
      totalRowTexts,
      chipOf,
      pinnedRows,
      cellLeadingWidth,
      aggregateTextOf,
    } = args;
    const myGeneration = (runGeneration += 1);
    clearOverlayTimer();

    const viewRowCount = rowModel.getRowCount();
    const gridRoot = gridRootRef.current;
    const accumulator = createColumnWidthAccumulator(columns, chipOf, aggregateTextOf);

    overlayTimer = setTimeout(() => {
      if (runGeneration === myGeneration) {
        isAutosizing.setSnapshot(true);
      }
    }, OVERLAY_DELAY_MS);

    try {
      const completed = await runChunked(
        viewRowCount,
        (viewIndex) => {
          const row = rowModel.getRow(viewIndex);
          if (row) {
            accumulator.collect(row, viewIndex);
          }
        },
        {
          // 世代が進んだ(再実行 / dispose)か rowModel が差し替わったら中断。
          isCancelled: () =>
            runGeneration !== myGeneration || args?.rowModel !== rowModel,
        },
      );
      if (!completed) {
        return;
      }
      pinnedRows?.forEach((row, index) => accumulator.collect(row, -1 - index));
      const nextWidths = accumulator.finalize({ gridRoot, currentWidths, totalRowTexts, chipOf, cellLeadingWidth });
      if (Object.keys(nextWidths).length > 0) {
        dispatch(gridActions.syncColumnWidths(nextWidths));
      }
    } finally {
      if (runGeneration === myGeneration) {
        clearOverlayTimer();
        isAutosizing.setSnapshot(false);
      }
    }
  };

  return {
    update,
    runAutosize,
    subscribe: isAutosizing.subscribe,
    getSnapshot: isAutosizing.getSnapshot,
    dispose: () => {
      runGeneration += 1;
      clearOverlayTimer();
    },
  };
};