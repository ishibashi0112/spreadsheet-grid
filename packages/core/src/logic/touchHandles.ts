// 追加(2.10.0 / タッチ操作 touch): 選んだ範囲の角に出す丸いつまみ 2 つと、フィルの四角いつまみの置き場所です(純ロジック)。
//   つまみの層は .ssg-inner-row(表の中身。横幅 = 列の幅の合計)いっぱいに重ね、行と一緒に縦へ流れます。中央の列のつまみは横にも
//   一緒に流れ、固定した列のつまみは横に留まります(controllers/touchController が DOM を書く)。
//   座標: 縦 y は表の中身の上端から(列見出しの高さを含む)。横 x は、中央の列は表の中身の左端から、固定した列は見えている所の左端から。
import type { GridSelection } from '../model/gridTypes.unbound';
import { computeSinglePaneColumnExtent, type ColumnPane, type GridPaneLayout } from './geometry';
import type { RangeRect } from './multiRangeSelection';
import type { TouchRect } from './touchMenu';
import type { RowMetrics } from './verticalGeometry';

export type TouchGeometry<T extends object> = {
  paneLayout: GridPaneLayout<T>;
  rowMetrics: Pick<RowMetrics, 'rowTop' | 'cellHeight'>;
  rowCount: number;
  // 描いている行(仮想化の窓)。窓の外の角にはつまみを出しません。
  windowFirstRow: number;
  windowLastRow: number;
  // 行の論理座標 → 表の中身の座標(engine/verticalLayout の描画窓の基準)。
  overlayBaseOffset: number;
  bodyLayerTranslateY: number;
  // 列見出しと上の固定行の高さ、合計行と下の固定行の高さ、表の中身の全高(見出しと合計行を含む。つまみの層の高さ)。
  headerHeight: number;
  footerHeight: number;
  contentHeight: number;
  leftLeadingWidth: number;
  centerLeadingWidth: number;
  rightLeadingWidth: number;
  leftPaneTotalWidth: number;
  rightPaneTotalWidth: number;
  totalScrollWidth: number;
  // 見えている所の大きさ(スクロールバーを除く)。
  viewportWidth: number;
  viewportHeight: number;
};

export type TouchHandleName = 'start' | 'end' | 'fill';
export type TouchHandlePoint = { pane: ColumnPane; x: number; y: number };

// 右の固定列のペインの左端(見えている所の左端から)。列が少なく表が見えている幅より狭いときは、中央の列のすぐ右。
const rightPaneLeft = <T extends object>(geometry: TouchGeometry<T>): number =>
  Math.min(geometry.viewportWidth, geometry.totalScrollWidth) - geometry.rightPaneTotalWidth;

const columnEdge = <T extends object>(
  geometry: TouchGeometry<T>,
  col: number,
  edge: 'start' | 'end',
): { pane: ColumnPane; x: number } | null => {
  const single = computeSinglePaneColumnExtent(geometry.paneLayout, col);
  if (single === null) {
    return null;
  }
  const local = single.extent[edge];
  if (single.pane === 'left') {
    return { pane: 'left', x: geometry.leftLeadingWidth + local };
  }
  if (single.pane === 'right') {
    return { pane: 'right', x: rightPaneLeft(geometry) + geometry.rightLeadingWidth + local };
  }
  return { pane: 'center', x: geometry.leftPaneTotalWidth + geometry.centerLeadingWidth + local };
};

// 行の上端 / 下端(展開行の帯は含まない)の、表の中身の座標。
const rowEdge = <T extends object>(geometry: TouchGeometry<T>, row: number, edge: 'start' | 'end'): number =>
  geometry.headerHeight +
  geometry.bodyLayerTranslateY -
  geometry.overlayBaseOffset +
  geometry.rowMetrics.rowTop(row) +
  (edge === 'end' ? geometry.rowMetrics.cellHeight(row) : 0);

// つまみが指す角: 始まり = 左上、終わり = 右下、フィル = 左下(右下は終わりのつまみがあるため)。
export const resolveTouchHandlePoint = <T extends object>(
  range: RangeRect,
  handle: TouchHandleName,
  geometry: TouchGeometry<T>,
): TouchHandlePoint | null => {
  const row = handle === 'start' ? range.r0 : range.r1;
  if (row < geometry.windowFirstRow || row > geometry.windowLastRow || row >= geometry.rowCount) {
    return null;
  }
  const column = columnEdge(geometry, handle === 'end' ? range.c1 : range.c0, handle === 'end' ? 'end' : 'start');
  return column === null ? null : { ...column, y: rowEdge(geometry, row, handle === 'start' ? 'start' : 'end') };
};

// つまみの押せる箱(44 × 44px)の、角からの位置。角のセルの中には 5px ぐらいしか入れません(セルを押せるように)。
export const TOUCH_HANDLE_SIZE = 44;
const HANDLE_INSET = 5;
const HANDLE_BOX_OFFSET: Record<TouchHandleName, { x: number; y: number }> = {
  start: { x: HANDLE_INSET - TOUCH_HANDLE_SIZE, y: HANDLE_INSET - TOUCH_HANDLE_SIZE },
  end: { x: -HANDLE_INSET, y: -HANDLE_INSET },
  fill: { x: -8, y: -3 },
};
// 表の端に近いとき: 箱はこれだけは見える所に入れ、丸は端で切れないように内側へ寄せます。
const HANDLE_MIN_VISIBLE = 32;
const HANDLE_DOT_MARGIN = 9;
// 角がちょうど端にあるときの計算の誤差。
const EDGE_TOLERANCE = 1;

export type TouchHandleLayout = {
  // 箱の左上と丸の中心(どちらも角からのずれ)。
  boxX: number;
  boxY: number;
  dotX: number;
  dotY: number;
};

const clamp = (value: number, min: number, max: number): number => Math.min(Math.max(value, min), Math.max(min, max));

// 今のスクロールの位置でのつまみの置き方。見出し・固定した列・合計行の下に隠れた角なら null(出さない)。
export const resolveTouchHandleLayout = <T extends object>(
  handle: TouchHandleName,
  point: TouchHandlePoint,
  geometry: TouchGeometry<T>,
  scroll: { left: number; top: number },
): TouchHandleLayout | null => {
  const x = point.pane === 'center' ? point.x - scroll.left : point.x;
  const y = point.y - scroll.top;
  if (y < geometry.headerHeight - EDGE_TOLERANCE || y > geometry.viewportHeight - geometry.footerHeight + EDGE_TOLERANCE) {
    return null;
  }
  if (
    point.pane === 'center' &&
    (x < geometry.leftPaneTotalWidth - EDGE_TOLERANCE || x > rightPaneLeft(geometry) + EDGE_TOLERANCE)
  ) {
    return null;
  }
  const offset = HANDLE_BOX_OFFSET[handle];
  const margin = TOUCH_HANDLE_SIZE - HANDLE_MIN_VISIBLE;
  return {
    boxX: clamp(x + offset.x, -margin, geometry.viewportWidth - HANDLE_MIN_VISIBLE) - x,
    boxY: clamp(y + offset.y, -margin, geometry.viewportHeight - HANDLE_MIN_VISIBLE) - y,
    dotX: clamp(x, HANDLE_DOT_MARGIN, geometry.viewportWidth - HANDLE_DOT_MARGIN) - x,
    dotY: clamp(y, HANDLE_DOT_MARGIN, geometry.viewportHeight - HANDLE_DOT_MARGIN) - y,
  };
};

// つまみのドラッグの当たり判定の基準: 角そのものだと隣のセルとの境なので、角のセルの少し内側の点を使います。
const HANDLE_AIM_INSET = 16;
export const resolveTouchHandleAim = <T extends object>(
  handle: TouchHandleName,
  cell: { row: number; col: number },
  geometry: TouchGeometry<T>,
): { x: number; y: number } => {
  const width = computeSinglePaneColumnExtent(geometry.paneLayout, cell.col)?.extent.width ?? 0;
  const height = geometry.rowMetrics.cellHeight(cell.row);
  const insetX = Math.min(width / 2, HANDLE_AIM_INSET);
  const insetY = Math.min(height / 2, HANDLE_AIM_INSET);
  return { x: handle === 'end' ? -insetX : insetX, y: handle === 'start' ? insetY : -insetY };
};

// 範囲のうち本体の見えている所(見えている所の左上からの座標)。すっかり隠れているときは、いちばん近い端の幅 / 高さ 0 の矩形。
export const resolveVisibleRangeRect = <T extends object>(
  range: RangeRect,
  geometry: TouchGeometry<T>,
  scroll: { left: number; top: number },
): TouchRect | null => {
  const start = columnEdge(geometry, range.c0, 'start');
  const end = columnEdge(geometry, range.c1, 'end');
  if (start === null || end === null) {
    return null;
  }
  const paneRight = rightPaneLeft(geometry);
  const toView = (edge: { pane: ColumnPane; x: number }) =>
    edge.pane === 'center' ? clamp(edge.x - scroll.left, geometry.leftPaneTotalWidth, paneRight) : edge.x;
  const toViewY = (row: number, edge: 'start' | 'end') =>
    clamp(rowEdge(geometry, row, edge) - scroll.top, geometry.headerHeight, geometry.viewportHeight - geometry.footerHeight);
  const left = toView(start);
  const top = toViewY(range.r0, 'start');
  return { left, top, right: Math.max(left, toView(end)), bottom: Math.max(top, toViewY(range.r1, 'end')) };
};

// つまみを出す範囲(セルの範囲だけ。行番号・列見出しからの選択には出さない)。表の外へ出ている分は詰めます。
export const resolveTouchHandleRange = (selection: GridSelection, rowCount: number, colCount: number): RangeRect | null => {
  if (selection === null || selection.type !== 'cell') {
    return null;
  }
  const { start, end } = selection.range;
  const rect = {
    r0: Math.min(start.row, end.row),
    r1: Math.min(Math.max(start.row, end.row), rowCount - 1),
    c0: Math.min(start.col, end.col),
    c1: Math.min(Math.max(start.col, end.col), colCount - 1),
  };
  return rect.r0 < 0 || rect.c0 < 0 || rect.r0 > rect.r1 || rect.c0 > rect.c1 ? null : rect;
};