// 追加(差し込み式 段階 5): サーバーサイド行モデル(SSRM。dataSource)の機能です。
//   - エンジン側: 書き戻しのセル単位の保存状態の表示(core controllers/saveStatusController)。
//   - シェル側: useServerSide = 行モデルの controller(core controllers/serverSideRowModel)の接続
//     (hooks/useServerSideRowModel)と、内蔵エラーバー(取得失敗の再試行 / 保存失敗。「閉じる」状態込み)の描画。
//     シェルにあったときと同じ位置で呼びます(hook の順番は従来どおり)。
//   query の組み立て(rowPipeline.resolveServerSideQuery)と debounce(engine.serverSideQueryStore)は小さく、
//   clientSide の空 query も同じ経路なのでシェル側に残しています。
//   機能セットに無い構成では dataSource を外して clientSide として扱い(createSpreadsheetGrid)、代役は件数 0 の
//   行モデルを返します。
// 変更(後から読む入口 2026-12-17 段 4): hook は features/serverSideHost.tsx へ移し、ここは機能の中身(行モデルのコントローラ・
//   保存状態の表示・文言)を渡す部品です。入口 /lazy は hook だけを最初から持ち、dataSource の表になったらこの部品を読み込んで
//   差し替えます(同じ hook を同じ順番で呼ぶので表を作り直さない)。
import { createSaveStatusController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/saveStatusController';
import { createServerSideRowModel } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/serverSideRowModel';
// 追加(英語対応): サーバーの機能だけが使う文言(機能の localeText でシェルが埋める)。
import { DEFAULT_SERVER_SIDE_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { useServerSideHost, type ServerSideImpl } from './serverSideHost';
import type { GridFeature, GridFeatureParts, ServerSideFeatureArgs } from './types';

const serverSideImpl: ServerSideImpl = {
  createServerSideRowModel,
};

const useServerSide = <T extends object,>(args: ServerSideFeatureArgs<T>) => useServerSideHost(args, serverSideImpl);

export const serverSideFeature = {
  createSaveStatusController,
  useServerSide,
  // 追加(英語対応): この機能だけが使う文言の既定(シェルが本体の既定に重ねる)。
  localeText: DEFAULT_SERVER_SIDE_LOCALE_TEXT,
} satisfies GridFeatureParts<'serverSide'> as unknown as GridFeature<'serverSide'>;