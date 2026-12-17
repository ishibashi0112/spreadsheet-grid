// 追加(後から読む入口 2026-12-17 段 4): サーバーサイド行モデル(dataSource)の機能のうち、シェルが決まった位置で呼ぶ hook です
//   (features/serverSide.tsx から移した。中の hook の順番は前と同じ)。行モデルのコントローラは機能の中身(impl)から受けます。
//   全部入りと /lite は features/serverSide.tsx の部品が中身を渡して呼び、入口 /lazy は中身なしの部品(serverSideHostFeature。
//   件数 0 の行モデル・保存状態を表示しない)で始めて、dataSource の表になったら中身つきの部品へ差し替えます(同じ hook を同じ
//   順番で呼ぶので表を作り直さない)。このモジュールは中身(core の serverSideRowModel・saveStatusController・文言)を値として
//   import しません(/lazy の最初の JS に入れないため)。内蔵エラーバーの描画は小さいのでここに置きます。
import { useState, type ReactNode } from 'react';
import { createInertSaveStatusController } from '@ishibashi0112/spreadsheet-grid-core/internal/engine/features';
import { cx } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/cx';
import { formatLocaleText, type ResolvedGridLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import type { DEFAULT_SERVER_SIDE_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import type { FeatureLocaleText } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeText';
import {
  useServerSideRowModel,
  type CreateServerSideRowModel,
  type ServerSideLoadErrorState,
  type ServerSideWriteErrorState,
} from '../hooks/useServerSideRowModel';
import type { GridResolvedSlots } from '../model/gridTypes';
import type { GridShellFeatures, ServerSideFeatureArgs, ServerSideFeatureResult } from './types';

type ServerSideTexts = FeatureLocaleText<typeof DEFAULT_SERVER_SIDE_LOCALE_TEXT>;

// 機能の中身(features/serverSide.tsx の serverSideImpl)。
export type ServerSideImpl = {
  createServerSideRowModel: CreateServerSideRowModel;
};

export const useServerSideHost = <T extends object,>(
  args: ServerSideFeatureArgs<T>,
  impl: ServerSideImpl | undefined,
): ServerSideFeatureResult<T> => {
  const result = useServerSideRowModel<T>(args, impl?.createServerSideRowModel);
  // 追加(batch 9): 内蔵エラーバーの「閉じる」状態です。閉じた時点の loadError 参照を記録し、
  //   同一参照の間だけ非表示にします(失敗集合が変わる = 新しい失敗イベントで新参照になり
  //   再表示。クエリ変化 / retry / 全回復で loadError が null に戻れば記録は自然に無効化)。
  const [dismissedLoadError, setDismissedLoadError] =
    useState<ServerSideLoadErrorState | null>(null);
  // 追加(SSRM 書き戻し): 保存失敗バーの「閉じる」状態です(loadError と同じ参照比較の契約。
  //   新しい書き戻し失敗のたびに writeError が新参照になり再表示されます)。
  const [dismissedWriteError, setDismissedWriteError] =
    useState<ServerSideWriteErrorState | null>(null);

  // 追加(batch 9): SSRM エラーバー(getRows 失敗の再試行 UI)です。autosize / filter overlay と
  //   同じくシェルへの絶対配置ですが、下部中央に浮かべ、ボタン操作のため pointer-events は
  //   生かします(バー自身のみ。行操作は遮りません)。「閉じる」は同一 loadError 参照の間だけ
  //   有効で、新しい失敗(参照変化)で再表示されます。
  // 変更(SSRM 書き戻し): 保存失敗バー(writeError)と同時表示できるよう、絶対配置を
  //   縦積みコンテナ(.ssg-ssrm-error-bars)へ移しました(単独表示の見た目は従来と同一)。
  // 変更(差し込み式 段階 5): シェルの JSX から移しました(シェルが isServerSide のときだけ呼ぶ)。
  // 変更(英語対応): 文言はシェルから受けます。
  const renderErrorBars = (errorBarSlot: GridResolvedSlots['errorBar'], texts: ResolvedGridLocaleText): ReactNode =>
    ((result.loadError !== null &&
      result.loadError !== dismissedLoadError) ||
      (result.writeError !== null &&
        result.writeError !== dismissedWriteError)) && (
      <div className="ssg-ssrm-error-bars">
        {result.loadError !== null &&
          result.loadError !== dismissedLoadError && (
            <div
              className={cx('ssg-ssrm-error-bar', errorBarSlot?.className)}
              style={errorBarSlot?.style}
              role="alert"
            >
              <span className="ssg-ssrm-error-bar-dot" aria-hidden="true" />
              <span className="ssg-ssrm-error-bar-msg">
                {formatLocaleText((texts as ServerSideTexts).loadFailed, { count: result.loadError.failedBlockCount })}
              </span>
              <button
                type="button"
                className="ssg-ssrm-error-bar-retry"
                onClick={result.retryFailedBlocks}
              >
                {texts.retry}
              </button>
              <button
                type="button"
                className="ssg-ssrm-error-bar-close"
                aria-label={(texts as ServerSideTexts).dismissLoadError}
                onClick={() => setDismissedLoadError(result.loadError)}
              >
                ×
              </button>
            </div>
          )}
        {/* 追加(SSRM 書き戻し): 保存失敗バーです。フック側でロールバック済みのため再試行は
            提供しません(値は既に元へ戻っている)。「閉じる」は同一 writeError 参照の間だけ
            有効で、新しい書き戻し失敗(参照変化)で再表示されます。 */}
        {result.writeError !== null &&
          result.writeError !== dismissedWriteError && (
            <div
              className={cx('ssg-ssrm-error-bar', errorBarSlot?.className)}
              style={errorBarSlot?.style}
              role="alert"
            >
              <span className="ssg-ssrm-error-bar-dot" aria-hidden="true" />
              <span className="ssg-ssrm-error-bar-msg">
                {formatLocaleText((texts as ServerSideTexts).saveFailed, { count: result.writeError.failedRowCount })}
              </span>
              <button
                type="button"
                className="ssg-ssrm-error-bar-close"
                aria-label={(texts as ServerSideTexts).dismissSaveError}
                onClick={() => setDismissedWriteError(result.writeError)}
              >
                ×
              </button>
            </div>
          )}
      </div>
    );

  return { ...result, renderErrorBars };
};

// 入口 /lazy の最初の部品(中身なし)。dataSource の表になったら features/serverSide の部品へ差し替えます(エンジンの保存状態の
//   表示も機能セットが替わったときに作り直す)。
export const serverSideHostFeature: GridShellFeatures['serverSide'] = {
  createSaveStatusController: createInertSaveStatusController,
  useServerSide: <T extends object,>(args: ServerSideFeatureArgs<T>) => useServerSideHost(args, undefined),
};