// 追加(差し込み式 段階 2): 行ドラッグによる並べ替え(enableRowDrag / isRowDraggable / rowDragMotion)の機能です。中身は
//   シェル(GridShell.tsx)にあった節(ゴーストのラベル / controller の接続 / settle の layout effect)と、行ドラッグ
//   ハンドル列のセル・ドロップ位置のガイド線の描画をそのまま移したもので、シェルは元の位置で useRowDrag を呼びます
//   (中の hook の順番はシェルにあったときと同じ)。行の移動の確定(commitRowMove)と命令的 API の moveRow はシェルに
//   残します(ドラッグなしでも使える)。機能セットに無い構成では enableRowDrag を false として扱います
//   (createSpreadsheetGrid。ハンドル列もガイド線も出ない)。
// 変更(後から読む入口 2026-12-17 段 4): hook は features/rowDragHost.tsx へ移し、ここは機能の中身(コントローラ・判定と
//   ラベルの関数・文言)を hook へ渡す部品です。入口 /lazy は hook だけを最初から持ち、enableRowDrag の表になったらこの部品を
//   読み込んで差し替えます(同じ hook を同じ順番で呼ぶので表を作り直さない)。
import { createRowDragController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/rowDragController';
// 追加(英語対応): 行ドラッグの機能だけが使う文言(機能の localeText でシェルが埋める)。
import { DEFAULT_ROW_DRAG_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextOptionalFeatures';
import {
  createRowDropCheck,
  getDragRowToken,
  locateDragRowToken,
  resolveRowDragLabel,
} from '@ishibashi0112/spreadsheet-grid-core/internal/logic/rowDragTarget';
import { ROW_STEP_MOVES } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/rowStepMoves';
import { useRowDragHost, type RowDragImpl } from './rowDragHost';
import type { GridFeature, GridFeatureParts, RowDragFeatureArgs } from './types';

const rowDragImpl: RowDragImpl = {
  createRowDragController,
  createRowDropCheck,
  getDragRowToken,
  locateDragRowToken,
  resolveRowDragLabel,
  // 追加(2.12.0 / アクセシビリティ): 引かずに行を 1 つ動かす操作。
  rowStepMoves: ROW_STEP_MOVES,
};

const useRowDragFeature = <T extends object,>(args: RowDragFeatureArgs<T>) => useRowDragHost(args, rowDragImpl);

export const rowDragFeature = {
  useRowDrag: useRowDragFeature,
  // 追加(英語対応): この機能だけが使う文言の既定(シェルが本体の既定に重ねる)。
  localeText: DEFAULT_ROW_DRAG_LOCALE_TEXT,
} satisfies GridFeatureParts<'rowDrag'> as unknown as GridFeature<'rowDrag'>;