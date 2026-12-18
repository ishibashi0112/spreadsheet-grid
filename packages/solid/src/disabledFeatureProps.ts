// 追加(後から読む入口 段 6): 機能が無いときに置き換える prop の表です(createSpreadsheetGrid から移した。createSpreadsheetGrid と
//   後から読む入口 `/lazy` で共有する。React 版の disabledFeatureProps.ts と同じ表を、Solid 版に入った機能の分だけ)。
import type { GridFeatureName } from './features/types';
import type { SpreadsheetGridProps } from './model/gridTypes';

// 機能が無いときに置き換える prop(シェルが機能の部品を呼ぶ前に、その prop で列や行の形を決めるもの)。
export const DISABLED_FEATURE_PROPS: { [K in GridFeatureName]?: Partial<SpreadsheetGridProps<object>> } = {
  // 行ドラッグが無ければ enableRowDrag を切る(ハンドル列もガイド線も出ない。React 版と同じ)。
  rowDrag: { enableRowDrag: false },
  // 行の高さの実測が無ければ autoHeight を切る。
  autoHeight: { autoHeight: false },
  // 動きの追加分が無ければ、変わったセルのフラッシュ / コピー範囲の点線 / クロスヘアを止める(React 版と同じ)。
  motionExtras: { highlightChanges: false, showCopyRange: false, hoverHighlight: 'row' },
  // 列幅の自動調整が無ければ autoSizeColumns を切る(React 版と同じ)。
  columnAutosize: { autoSizeColumns: false },
  // 右クリックメニューが無ければ enableContextMenu を切る(ブラウザの標準のメニューのまま。React 版と同じ)。
  contextMenu: { enableContextMenu: false },
  // フィルターが無ければグローバル / 列フィルターを切る(上部バーの検索欄を出さない。上部バーの要約チップは残る。React 版と同じ)。
  // 変更(1.17.0): 見出しのフィルター欄は列フィルターの記述子を読み書きするので、filtering が無ければ欄も外す(React 版と同じ)。
  filtering: { enableColumnFilter: false, enableGlobalFilter: false, headerFilters: undefined },
  // ラベル行が無ければ labelRow を外す(述語に当たる行もデータ行として並ぶ。エクスポートの対象からも外さない。React 版と同じ。
  //   Solid の merge は undefined でも上書きする)。
  labelRow: { labelRow: undefined },
  // サーバーサイドの行モデルが無ければ dataSource を外す(clientSide として rows を描く。React 版と同じ)。
  serverSide: { dataSource: undefined },
};