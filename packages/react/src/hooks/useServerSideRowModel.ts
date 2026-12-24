// serverSide(SSRM)の RowModel を供給するフックです(DS-4 ②)。
// 変更(非依存化 ③-12): 本体は controllers/serverSideRowModel.ts(React 非依存)へ移設し、本 hook は
//   useController で最新 params を渡し、useSyncExternalStore でスナップショット(rowModel / rowCount /
//   loadError / writeError)を購読する薄いアダプタです。返り値の形は従来どおり。
// 変更(後から読む入口 2026-12-17 段 4): コントローラを作る関数は引数で受けます(入口 /lazy では機能のチャンクが届くまで
//   undefined = 件数 0 の行モデル・取得しない。届いたら作る。useLateController)。このモジュールはコントローラの本体を
//   import しません(/lazy の最初の JS に入れないため)。
import { useSyncExternalStore } from 'react';
import type { RowModel } from '../model/gridTypes';
import type {
  ServerSideLoadErrorState,
  ServerSideRowModelArgs,
  ServerSideRowModelController,
  ServerSideRowModelSnapshot,
  ServerSideWriteErrorState,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/serverSideRowModel';
import type { ServerSideCellEditInput } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/serverSideEdits';
import { useLateController } from './useController';

export type {
  ServerSideLoadErrorState,
  ServerSideWriteErrorState,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/serverSideRowModel';

export type UseServerSideRowModelParams<T extends object> = ServerSideRowModelArgs<T>;

export type UseServerSideRowModelResult<T extends object> = {
  rowModel: RowModel<T>;
  rowCount: number;
  isRowLoaded: (viewIndex: number) => boolean;
  requestRange: (startIndex: number, endIndex: number) => void;
  refresh: () => void;
  loadError: ServerSideLoadErrorState | null;
  retryFailedBlocks: () => void;
  // 追加(1.14.0): サーバーから読んでいる間か(getRowCounts の loading)。
  isLoading: ServerSideRowModelController<T>['isLoading'];
  canUpdateRows: boolean;
  applyCellEdits: (edits: ServerSideCellEditInput<T>[], onSettled?: (saved: boolean) => void) => number;
  writeError: ServerSideWriteErrorState | null;
  // 追加(1.5.0 / serverSideRefetch="keep"): 取り直しの間、前の行を見せているか。
  refetching: boolean;
};

export type CreateServerSideRowModel = <T extends object>(params: ServerSideRowModelArgs<T>) => ServerSideRowModelController<T>;

// 追加(後から読む入口 2026-12-17 段 4): コントローラが無い間(機能の中身が届く前)の値です。件数 0 の行モデル・取得しない。
const EMPTY_SNAPSHOT: ServerSideRowModelSnapshot<object> = {
  rowModel: {
    getRowCount: () => 0,
    getRow: () => undefined as unknown as object,
    getSourceIndex: () => -1,
    getRowKey: () => -1,
  },
  rowCount: 0,
  loadError: null,
  writeError: null,
  refetching: false,
};
const getEmptySnapshot = () => EMPTY_SNAPSHOT;
const subscribeNothing = (): (() => void) => () => {};
const noop = (): void => {};
const isRowNotLoaded = (): boolean => false;
const writeNothing = (): number => 0;
const isLoadingTrue = (): boolean => true;
const isLoadingFalse = (): boolean => false;

export function useServerSideRowModel<T extends object>(
  params: UseServerSideRowModelParams<T>,
  create: CreateServerSideRowModel | undefined,
): UseServerSideRowModelResult<T> {
  const controller = useLateController(create, (factory) => factory<T>(params), params);
  const snapshot = useSyncExternalStore(
    controller?.subscribe ?? subscribeNothing,
    controller?.getSnapshot ?? (getEmptySnapshot as unknown as () => ServerSideRowModelSnapshot<T>),
    controller?.getSnapshot ?? (getEmptySnapshot as unknown as () => ServerSideRowModelSnapshot<T>),
  );
  if (controller === null) {
    // 中身が届くまで: dataSource があれば読み込み中とみなします(getRowCounts().loading。届いたら取りに行くため)。
    const waiting = params.dataSource != null;
    return {
      rowModel: snapshot.rowModel,
      rowCount: snapshot.rowCount,
      isRowLoaded: isRowNotLoaded,
      requestRange: noop,
      refresh: noop,
      loadError: null,
      retryFailedBlocks: noop,
      isLoading: waiting ? isLoadingTrue : isLoadingFalse,
      canUpdateRows: false,
      applyCellEdits: writeNothing,
      writeError: null,
      refetching: false,
    };
  }
  return {
    rowModel: snapshot.rowModel,
    rowCount: snapshot.rowCount,
    isRowLoaded: controller.isRowLoaded,
    requestRange: controller.requestRange,
    refresh: controller.refresh,
    loadError: snapshot.loadError,
    retryFailedBlocks: controller.retryFailedBlocks,
    isLoading: controller.isLoading,
    canUpdateRows: params.dataSource?.updateRows !== undefined,
    applyCellEdits: controller.applyCellEdits,
    writeError: snapshot.writeError,
    refetching: snapshot.refetching,
  };
}