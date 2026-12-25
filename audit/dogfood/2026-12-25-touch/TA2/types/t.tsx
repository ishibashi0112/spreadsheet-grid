import { contextMenuFeature, createSpreadsheetGrid, standardContextMenuFeature, touchFeature, type SpreadsheetGridProps, type GridFeatures } from '@ishibashi0112/spreadsheet-grid/lite';
import type { GridFeature } from '@ishibashi0112/spreadsheet-grid/lite';
type Row = { id: string; name: string };
const Grid = createSpreadsheetGrid({ features: { touch: touchFeature, contextMenu: contextMenuFeature, standardContextMenu: standardContextMenuFeature } });
export const f: GridFeature<'touch'> = touchFeature;
export const feats: GridFeatures = { touch: touchFeature };
const base = { rows: [] as Row[], columns: [], rowKeyGetter: (r: Row) => r.id };
export const ok1 = <Grid<Row> {...base} touch />;
export const ok2 = <Grid<Row> {...base} touch={false} />;
export const ok3 = <Grid<Row> {...base} touch={undefined} />;
export const p: SpreadsheetGridProps<Row>['touch'] = true;
// @ts-expect-error 文字は渡せない
export const ng1 = <Grid<Row> {...base} touch="yes" />;
// @ts-expect-error 数は渡せない
export const ng2 = <Grid<Row> {...base} touch={1} />;
// @ts-expect-error オブジェクトは渡せない
export const ng3 = <Grid<Row> {...base} touch={{ handles: true }} />;
// @ts-expect-error 別の部品
export const G2 = createSpreadsheetGrid({ features: { touch: contextMenuFeature } });
// @ts-expect-error 名前の間違い
export const G3 = createSpreadsheetGrid({ features: { touchs: touchFeature } });
// @ts-expect-error 文言の値の間違い
export const ng4 = <Grid<Row> {...base} touch localeText={{ touchClear: 3 }} />;
export const ok4 = <Grid<Row> {...base} touch localeText={{ touchClear: '消去', touchMore: 'もっと', touchUndo: '戻す' }} />;
