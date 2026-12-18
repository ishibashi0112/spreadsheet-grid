// 追加(フィルハンドル 1A): フィルハンドルのコントローラ(controllers/fillHandleController.ts。React 非依存)を
//   useController で接続し、状態(ドラッグ中の範囲 / 埋めたあとのボタン)を useSyncExternalStore で購読する
//   薄いアダプタです。ポインタ位置(ツールチップ用)は FillTooltip が直接購読し、シェルは再描画しません。
// 変更(後から読む入口 2026-12-17 段 4): コントローラを作る関数は引数で受けます(入口 /lazy では機能のチャンクが届くまで
//   undefined = コントローラなし・状態は idle。届いたら作る。useLateController)。このモジュールはコントローラの本体を import
//   しません(/lazy の最初の JS に入れないため)。
import { useSyncExternalStore } from 'react';
import type {
  FillHandleController,
  FillHandleControllerArgs,
  FillHandleSnapshot,
} from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/fillHandleController';
import { useLateController } from './useController';

export type CreateFillHandleController = <T extends object>() => FillHandleController<T>;

const IDLE: FillHandleSnapshot = { status: 'idle' };
const getIdle = (): FillHandleSnapshot => IDLE;
const subscribeNothing = (): (() => void) => () => {};

export const useFillHandleController = <T extends object,>(
  args: FillHandleControllerArgs<T>,
  create: CreateFillHandleController | undefined,
) => {
  const controller = useLateController(create, (factory) => factory<T>(), args);
  const snapshot = useSyncExternalStore(
    controller?.subscribe ?? subscribeNothing,
    controller?.getSnapshot ?? getIdle,
    controller?.getSnapshot ?? getIdle,
  );
  return {
    fillController: controller,
    fillSnapshot: snapshot,
  };
};

export default useFillHandleController;