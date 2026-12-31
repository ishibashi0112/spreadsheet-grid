// 追加(差し込み式 段階 2): 列ヘッダーのドラッグによる列の並べ替え(onColumnsChange があるときの grip / ドロップの縦線 /
//   live 方式の columnDragMotion)の機能です。中身はシェル(GridShell.tsx)にあった節をそのまま移したもので、シェルは
//   元の位置で useColumnReorder を呼びます(中の hook の順番はシェルにあったときと同じ)。機能セットに無い構成では
//   代役(grip を出さない = onColumnsChange が無いときと同じ見出し、縦線も描かない)が受けます。
//   変更(/lazy の初回を軽くする 2026-12-28): hook の本体は features/columnReorderHost へ(/lazy の器と共有)。ここは中身を渡すだけです。
import { createColumnHeaderDragController } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnHeaderDragController';
import { COLUMN_STEP_MOVES } from '@ishibashi0112/spreadsheet-grid-core/internal/controllers/columnStepMoves';
import { DEFAULT_COLUMN_REORDER_LOCALE_TEXT } from '@ishibashi0112/spreadsheet-grid-core/internal/logic/localeTextFeatures';
import { useColumnReorderHost } from './columnReorderHost';
import type { ColumnReorderFeatureArgs, GridFeature, GridFeatureParts } from './types';

const useColumnReorderFeature = <T extends object,>(args: ColumnReorderFeatureArgs<T>) =>
  useColumnReorderHost<T>(args, createColumnHeaderDragController, COLUMN_STEP_MOVES);

export const columnReorderFeature = {
  useColumnReorder: useColumnReorderFeature,
  localeText: DEFAULT_COLUMN_REORDER_LOCALE_TEXT,
} satisfies GridFeatureParts<'columnReorder'> as unknown as GridFeature<'columnReorder'>;