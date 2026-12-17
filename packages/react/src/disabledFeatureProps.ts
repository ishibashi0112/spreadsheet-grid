// 追加(後から読む入口 2026-12-17): 機能が無いときに置き換える prop の表です(createSpreadsheetGrid から移した。`/lite` と
//   後から読む入口 `/lazy` で共有する)。
import type { GridFeatureName } from './features/types';
import type { SpreadsheetGridProps } from './model/gridTypes';

// 機能が無いときに置き換える prop(シェルが機能の部品を呼ぶ前に、その prop で列や行の形を決めるもの)。
export const DISABLED_FEATURE_PROPS: { [K in GridFeatureName]?: Partial<SpreadsheetGridProps<object>> } = {
  rowDrag: { enableRowDrag: false },
  // 行の高さの実測が無ければ autoHeight を切る(行数の上限超えなどの開発時の注意も出さない)。
  autoHeight: { autoHeight: false },
  // フィルターが無ければグローバル / 列フィルターを切る(上部バーの入力欄・見出しのフィルターボタン・ツールパネルの
  //   フィルタータブを出さない。serverSide の query にも載せない)。上部バーの要約チップ(Filter: なし)は両方を
  //   false にした全部入りと同じく残る。
  // 変更(1.17.0): 見出しのフィルター欄も外す(列フィルターの記述子を読み書きするので、無ければ欄を出さない。
  //   「enableColumnFilter={false} の表では出さない」の開発時の注意も出さない)。
  filtering: { enableColumnFilter: false, enableGlobalFilter: false, headerFilters: undefined },
  // サーバーサイド行モデルが無ければ dataSource を外す(clientSide。rows を渡していなければ空の表)。
  serverSide: { dataSource: undefined },
  // ラベル行が無ければ labelRow を外す(述語に当たる行もデータ行として並ぶ。エクスポートの対象からも外さない)。
  labelRow: { labelRow: undefined },
  columnAutosize: { autoSizeColumns: false },
  contextMenu: { enableContextMenu: false },
  motionExtras: { highlightChanges: false, showCopyRange: false, hoverHighlight: 'row' },
};

// has(name) が false の機能の置き換えをまとめます(無ければ空のオブジェクト)。
export const resolveDisabledFeatureProps = (has: (name: GridFeatureName) => boolean): Partial<SpreadsheetGridProps<object>> => {
  const overrides: Partial<SpreadsheetGridProps<object>> = {};
  for (const name of Object.keys(DISABLED_FEATURE_PROPS) as GridFeatureName[]) {
    if (!has(name)) {
      Object.assign(overrides, DISABLED_FEATURE_PROPS[name]);
    }
  }
  return overrides;
};