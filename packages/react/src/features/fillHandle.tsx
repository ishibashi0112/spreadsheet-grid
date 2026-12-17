// 追加(差し込み式 段階 2): フィルハンドル(fillHandle prop)の機能です。中身はシェル(GridShell.tsx)にあった
//   フィルハンドルの節をそのまま移したもので、シェルは元の位置で useFillHandle を呼びます(中の hook の順番は
//   シェルにあったときと同じ)。機能セットに無い構成では代役(features/resolve.ts。何も描かない)が受けます。
// 変更(後から読む入口 2026-12-17 段 4): hook は features/fillHandleHost.tsx へ移し、ここは機能の中身(コントローラ・範囲の
//   計算・描画の部品・文言)を hook へ渡す部品です。入口 /lazy は hook だけを最初から持ち、fillHandle を使う表になったら
//   この部品を読み込んで差し替えます(同じ hook を同じ順番で呼ぶので表を作り直さない)。
import {
  FillHandle,
  FillOptionsChip,
  FillOptionsMenu,
  FillPreviewOverlay,
  FillTooltip,
} from '../view/FillHandleLayer';
import { createFillHandleController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/fillHandleController';
import {
  hasFillableSource,
  resolveFillCornerPlacement,
  resolveFillOptionsChipPosition,
  resolveFillSource,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/fillHandle';
import { DEFAULT_FILL_HANDLE_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import { useFillHandleHost, type FillHandleImpl } from './fillHandleHost';
import type { FillHandleFeatureArgs, GridFeature, GridFeatureParts } from './types';

const fillHandleImpl: FillHandleImpl = {
  createFillHandleController,
  resolveFillSource,
  hasFillableSource,
  resolveFillCornerPlacement,
  resolveFillOptionsChipPosition,
  FillHandle,
  FillOptionsChip,
  FillOptionsMenu,
  FillPreviewOverlay,
  FillTooltip,
};

const useFillHandleFeature = <T extends object,>(args: FillHandleFeatureArgs<T>) => useFillHandleHost(args, fillHandleImpl);

export const fillHandleFeature = {
  useFillHandle: useFillHandleFeature,
  // 追加(英語対応): この機能だけが使う文言の既定(シェルが本体の既定に重ねる)。
  localeText: DEFAULT_FILL_HANDLE_LOCALE_TEXT,
} satisfies GridFeatureParts<'fillHandle'> as unknown as GridFeature<'fillHandle'>;